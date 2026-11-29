// 01-经验与角色 + 02-讨论与主持规则 核心状态与多 Agent 引擎
(function () {
  'use strict';

  const store = window.ZHITU_AGENT_DATA || { posts: [], experiences: [] };
  const MAX_CAMPS = 4;
  const DEFAULT_CONFIG = {
    maxRounds: 4,
    defaultRounds: 3,
    maxSupplements: 2,
    maxAuditRetries: 2,
    maxBubbleChars: 40,
    maxTurnChars: 80,
    maxTurnBubbles: 3,
    typingSpeedMs: 38,
    readingGapMs: 1200,
    multiBubbleGapMs: 260,
    rules: {
      relevance: true, increment: true, campBasis: true, shiftReason: true,
      sourceAccuracy: true, noAssumption: true, boundary: true, dutyScope: true,
      expression: true, safety: true
    }
  };

  const CAMP_META = {
    support:  { order: 1, avatar: '基', badge: '基础派', initialRec: '先补最小基础再进阶' },
    practice: { order: 2, avatar: '实', badge: '实践派', initialRec: '优先动手做小项目' },
    parallel: { order: 3, avatar: '并', badge: '并行派', initialRec: '最小基础与项目并行' },
    onjob:    { order: 1, avatar: '稳', badge: '在职转岗派', initialRec: '保住现金流边干边转' },
    degree:   { order: 2, avatar: '研', badge: '深造读研派', initialRec: '视核心算法门槛定深造' }
  };

  function detectTopic(question) {
    if (/脱产读研|读研.*转岗|转岗.*读研/.test(question)) return 'career-grad';
    const isAi = /(?:AI|人工智能|大模型|机器学习|RAG|Python)/i.test(question);
    const isLearn = /学|入门|入行|转行|基础|项目|零基础|科班|时间|小时|路线|编程|瓶颈/.test(question);
    return isAi && isLearn ? 'ai-learning' : null;
  }

  function rankScore(post) {
    const up = post?.metrics?.upvotes ?? 0;
    const rel = post?.metrics?.relevance ?? 0;
    return up * 0.4 + rel * 60;
  }

  // 第一层：检索 → 提取 → 按最终建议归阵营（上限 4 个）→ 排榜 → 生成角色
  function buildCouncilFromQuestion(question) {
    const topic = detectTopic(question);
    const session = {
      session_id: `ses_${Date.now()}`,
      question,
      topic,
      user_context: { goal: null, constraints: [], uncertain: [] },
      context_version: 1,
      schema_version: store.schemaVersion || '1.0.0'
    };
    if (!topic) {
      return { matched: false, session, posts: [], experiences: [], camps: [], roles: [], sources: [] };
    }

    const exps = store.experiences.filter((e) => e.topic === topic);
    const postIds = new Set(exps.map((e) => e.post_id));
    const posts = store.posts.filter((p) => postIds.has(p.post_id));
    const postMap = new Map(posts.map((p) => [p.post_id, p]));

    const grouped = new Map();
    exps.forEach((exp) => {
      if (!exp.recommendation) return;
      if (!grouped.has(exp.recommendation)) grouped.set(exp.recommendation, []);
      grouped.get(exp.recommendation).push(exp);
    });

    const camps = [...grouped.entries()]
      .sort((a, b) => (CAMP_META[a[0]]?.order || 9) - (CAMP_META[b[0]]?.order || 9))
      .slice(0, MAX_CAMPS)
      .map(([recKey, list]) => {
        const sorted = [...list].sort((a, b) => rankScore(postMap.get(b.post_id)) - rankScore(postMap.get(a.post_id)));
        return {
          camp_id: `camp_${recKey}`,
          stance_key: recKey,
          label: sorted[0].camp_label,
          reason: sorted[0].camp_reason,
          experience_ids: list.map((item) => item.experience_id),
          ranking: sorted.map((item) => item.experience_id),
          ranking_rule_version: store.rankingRuleVersion || 'v1'
        };
      });

    const roles = camps.map((camp) => {
      const meta = CAMP_META[camp.stance_key] || { avatar: camp.label[0], initialRec: camp.label };
      return {
        id: camp.stance_key,
        role_id: `role_${camp.stance_key}`,
        camp_id: camp.camp_id,
        name: camp.label,
        avatar: meta.avatar,
        reason: camp.reason,
        initial_recommendation: meta.initialRec,
        current_recommendation: meta.initialRec,
        shift_note: null,
        basis_experience_ids: [...camp.ranking],
        context_version: 1
      };
    });

    const sources = exps.map((exp) => {
      const post = postMap.get(exp.post_id);
      return {
        id: post.post_id,
        experienceId: exp.experience_id,
        title: post.title,
        content: exp.evidence_refs?.[0]?.quote || post.content,
        author: post.author,
        sourceLabel: post.source_label,
        sourceUrl: post.url,
        contentScope: post.content_scope,
        likes: post.metrics.upvotes,
        relevance: post.metrics.relevance,
        stance: exp.recommendation,
        whyCited: exp.reasons.join('；'),
        background: exp.background,
        outcome: exp.outcome
      };
    });

    return { matched: true, session, posts, experiences: exps, camps, roles, sources };
  }

  // 02/04-审核 Agent：发布前 10 项后台检测 + 04 长度与分条双控（单条≤40字、总计≤80字、最多3条）
  function normalizeBubbles(draft) {
    if (Array.isArray(draft.bubbles) && draft.bubbles.length) return draft.bubbles.map((b) => String(b || '').trim()).filter(Boolean);
    return draft.text ? [String(draft.text).trim()] : [];
  }

  function auditCandidate(draft, ctx, config) {
    const issues = [];
    const rules = config.rules;
    const bubbles = normalizeBubbles(draft);
    const totalChars = bubbles.reduce((sum, item) => sum + [...item].length, 0);
    const maxSingle = bubbles.reduce((max, item) => Math.max(max, [...item].length), 0);
    const joined = bubbles.join(' ');
    if (rules.expression) {
      if (!bubbles.length) issues.push({ rule: '语言表达', detail: '候选内容为空', fix: '基于本阵营经验输出明确判断' });
      if (bubbles.length > (config.maxTurnBubbles || 3)) {
        issues.push({ rule: '分条上限', detail: `单次发言拆分为 ${bubbles.length} 条（上限 ${config.maxTurnBubbles || 3} 条）`, fix: '合并碎片短句，一条能讲清不拆条' });
      }
      if (maxSingle > config.maxBubbleChars) {
        issues.push({ rule: '单条字数', detail: `单条最长 ${maxSingle}/${config.maxBubbleChars} 字超限`, fix: `压缩至 ${config.maxBubbleChars} 字以内短句` });
      }
      if (totalChars > config.maxTurnChars) {
        issues.push({ rule: '发言总长', detail: `单次合计 ${totalChars}/${config.maxTurnChars} 字超限`, fix: `总字数控制在 ${config.maxTurnChars} 字以内` });
      }
      if (/很多人都说|众所周知|综合考虑吧/.test(joined)) {
        issues.push({ rule: '语言禁项', detail: '含无来源泛谈或无取舍套话', fix: '直接说明具体经验依据与取舍条件' });
      }
    }
    if (rules.boundary && /我当年亲身|我自己当时辞职/.test(joined)) {
      issues.push({ rule: '经验边界', detail: '角色把他人原帖经历冒充为亲身经历', fix: '明确引用归属（如“我引用的作者…”）' });
    }
    if (rules.noAssumption && draft.assumedCondition) {
      issues.push({ rule: '用户条件', detail: `把未提供信息「${draft.assumedCondition}」当既定事实`, fix: '删除主观假设，改为向主持人提交缺口提示' });
    }
    if (rules.dutyScope && (/[？?]$|你每周|你现在有吗/.test(joined) || draft.directAskUser)) {
      if (draft.directAskUser || /[？?]$/.test(joined)) {
        issues.push({ rule: '职责边界', detail: '角色直接盘问用户', fix: '撤回盘问句式，将信息缺口转交主持人提问' });
      }
    }
    if (rules.sourceAccuracy && (!draft.source || !draft.source.content)) {
      issues.push({ rule: '来源准确', detail: '缺少可核对的本阵营原文依据', fix: '绑定已保存的原文引用片段' });
    }
    if (rules.campBasis && draft.unexplainedFlip) {
      issues.push({ rule: '判断变化', detail: '未从本阵营材料说明立场变化依据', fix: '指明哪个用户条件改变了原经验适用度' });
    }
    if (rules.increment && bubbles.length === 1 && ctx.publishedTexts.includes(bubbles[0])) {
      issues.push({ rule: '信息增量', detail: '与已发布观点完全重复', fix: '补充本阵营另一条依据或直接回应冲突点' });
    }
    return { passed: issues.length === 0, issues, stats: { bubbleCount: bubbles.length, maxSingle, totalChars } };
  }

  // 主持 Agent 系统 Prompt 硬性控制规范（前置客观摸底 ≤2 问 + 开场口令 + 矛盾转译为个人客观事实）
  const HOST_SYSTEM_PROMPT = {
    version: 'v2.0-fact-driven',
    maxIntakeQuestions: 2,
    openingCommand: '请智囊团开始讨论',
    systemInstruction: [
      '你是知途辩场的「主持 Agent」，只负责客观信息采集、分歧调度与总结，严禁把路线选择题抛给用户自己决定。',
      '【规则 1 · 辩论前客观摸底】正式开辩前，围绕讨论前提仅询问用户客观个人基础情况（如现有技能基础、当前在职/在校状态、储蓄缓冲期等），绝不让用户做立场选择，且最多不超过 2 个问题；问完后必须明确宣布：“请智囊团开始讨论”。',
      '【规则 2 · 讨论中矛盾转译】讨论中若需补充信息，严禁问“你想先做项目还是先学基础”“你偏向算法岗还是工程岗”等逻辑方向选择题；必须将两派矛盾点转译为询问用户自身客观情况（如每周可用学习时长、所在公司是否有相关业务环境），再根据客观事实引导讨论走向。'
    ].join('\n'),
    forbiddenChoicePattern: /(偏向哪类|想先做.*还是先学|你选哪个方向|支持哪一派)/
  };

  function validateHostPrompt(promptObj) {
    const combined = `${promptObj.text} ${(promptObj.choices || []).join(' ')}`;
    const violated = HOST_SYSTEM_PROMPT.forbiddenChoicePattern.test(combined);
    return { valid: !violated, reason: violated ? '触发方向性选择禁令，需转译为客观个人情况提问' : '符合客观事实提问规范' };
  }

  // 角色候选生成（覆盖 R1 举证 · R2 直接交锋 · R3 全员基于本阵营经验独立最终复核）
  const ROLE_SCRIPTS = {
    support: {
      r1: [
        { text: '应用入门不必等数学全学完，但你现在每周能学几小时？', directAskUser: true, gapHint: '每周可投入的固定学习时长' },
        { text: '可以先补最小基础，不必等数学全部学完。', gapHint: '每周可投入的固定学习时长' }
      ],
      r2: [{ text: '完全跳过基础只调接口，遇到评估指标失真时会连排查方向都没有。' }],
      review_short_time: {
        text: '你每周不足6小时，本阵营经验支持延后推导，保留在评估节点补概率。',
        verdict: { stance: 'converged_micro', rec: '同意先做微型项目，评估节点补概率', basis: '应用入门不必等数学全学完，但原理与评估需概率概念', reservation: '进入模型调优与评估阶段必须补齐概率直觉' }
      },
      review_long_time: {
        text: '你整块时间充裕，按本阵营经验先把概率与评估节点立住，后续少返工。',
        verdict: { stance: 'converged_structured', rec: '分阶段立住概率与评估节点并配实验', basis: '原理阶段依赖概率、线代与优化基础', reservation: '每阶段以最小可运行实验检验，不纯背公式' }
      },
      review_default: {
        text: '时长未定我保留底线：一旦涉及模型调优，仍须补齐概率与线代概念。',
        verdict: { stance: 'diverged', rec: '视可用时间定前置基础厚度', basis: '模型原理阶段离不开数学基本概念', reservation: '未确认每周可用时长前不建议完全裸做项目' }
      },
      followup: '零散时间就只抓模型评估与概率直觉，其余遇到卡点再补。'
    },
    practice: {
      r1: [{ text: '但只学基础反馈太慢，小项目能暴露知识缺口。', gapHint: '手头是否有可练手的具体场景' }],
      r2: [{ text: '但把前置战线拉太长极易断流，先跑通小闭环才能定位真正缺哪块。' }],
      review_short_time: {
        text: '零散时间最忌拉长看课战线，我同意先跑通微型项目，遇数据卡点再补。',
        verdict: { stance: 'converged_micro', rec: '同意周末跑通微型项目，按卡点回补', basis: '小项目正反馈快，面试更看重项目设计解释力', reservation: '遇到数据清洗与评估失真时需停下来补基本功' }
      },
      review_long_time: {
        text: '时间充裕我同意纳入前置评估节点，但每学完一节都须配小实验验证。',
        verdict: { stance: 'converged_structured', rec: '同意基础节点与小实验同步推进', basis: '纯刷课程数量无效，需用实验解释设计取舍', reservation: '单次理论学习不宜超过两周无代码产出' }
      },
      review_default: {
        text: '时长未明前我坚持先做小原型拿反馈，遇到数据问题再针对性回补。',
        verdict: { stance: 'diverged', rec: '优先跑通最小项目暴露缺口', basis: '直接动手反馈最快，能避免盲目囤课', reservation: '数据与评估环节仍需留出回补时间' }
      },
      followup: '周末集中跑通最小流程，平时零散时间复盘缺口。'
    },
    parallel: {
      r1: [{ text: '两边可以并行：先搭小项目，再按问题补基础。' }],
      r2: [{ text: '不必二选一，两周最小认知配一个 RAG 原型就能兼顾反馈与底子。' }],
      review_short_time: {
        text: '各方在零散时间下可达成一致：两周最小认知启动微型 RAG，按问题补课。',
        verdict: { stance: 'converged_micro', rec: '两周最小Python与评估认知启动微型RAG', basis: '非科班时间有限时，最小基础配RAG可快速进闭环', reservation: '若后续转向底层训练需另补完整数学' }
      },
      review_long_time: {
        text: '整块时间下三方路径一致：同步推进核心评估概念与完整 RAG 项目迭代。',
        verdict: { stance: 'converged_structured', rec: '基础概念节点与完整RAG实验并行推进', basis: '第一周起基础与项目并行兼顾手感与理论', reservation: '按项目真实报错优先级动态调整补课顺序' }
      },
      review_default: {
        text: '时长未明时建议先拿两周试水最小基础配小原型，再调节理论比重。',
        verdict: { stance: 'diverged', rec: '两周最小基础试水后再定倾斜比例', basis: '基础与项目并行弹性最大', reservation: '需结合实际每周投入小时数校准深度' }
      },
      followup: '两周最小基础配一个微型项目，节奏最容易坚持。'
    },
    onjob: {
      r1: [
        { text: '二十七岁辞职脱产读研出来岗位门槛又涨一轮，在职转岗试错成本最低，绝对别辞职读研否则一定后悔莫及。', gapHint: '所在公司内部是否有 AI 业务环境' },
        { text: '脱产读研期间门槛仍在涨，边干边转代价更小。', gapHint: '所在公司内部是否有 AI 业务环境' }
      ],
      r2: [{ text: '脱产三年无正职收入，出来若遇HC收缩，应届身份也未必能兜底。' }],
      review_has_env: {
        text: '你公司已有相关业务，借内部边缘需求攒上线指标再活水，试错成本最低。',
        verdict: { stance: 'converged_onjob', rec: '保留现职，借公司内部AI边缘需求切入转岗', basis: '承接内部自动化与知识库需求攒指标活水最稳', reservation: '需在半年内拿到可量化的内部业务产出' }
      },
      review_no_env: {
        text: '内部虽无团队，若储蓄紧仍建议先在职做外部实战筹码，勿盲目裸辞。',
        verdict: { stance: 'conditional_split', rec: '现金流紧则坚持在职攒外部开源筹码', basis: '脱产期间招聘门槛持续上移，裸辞代价高', reservation: '仅当储蓄充裕且锁死核心算法岗时才考虑备考' }
      },
      review_default: {
        text: '内部窗口未明前，我坚持保住当前现金流，先用业余项目试探可行性。',
        verdict: { stance: 'diverged', rec: '优先保住现金流在职试水', basis: '边干边攒筹码试错成本最低', reservation: '待确认内部转岗空间与储蓄底线' }
      },
      followup: '先争取业务线里的自动化或数据小需求练手，积累真实产出。'
    },
    degree: {
      r1: [{ text: '核心算法岗仍看硕士硬门槛，要看你的客观条件能否支撑。' }],
      r2: [{ text: '但如果目标是核心算法组，没有硕士学历连初筛都难过，内部也难跨岗。' }],
      review_has_env: {
        bubbles: [
          '你公司内有业务窗口，我引用的面试官也认可工业界迭代胜过盲目脱产。',
          '在此条件下我与在职派达成一致：优先抓内部业务转岗，暂不脱产读研。'
        ],
        verdict: { stance: 'converged_onjob', rec: '一致支持优先利用内部业务窗口在职转岗', basis: '本阵营经验指出工程与业务落地岗更看重工业界真实迭代', reservation: '若未来明确转向底层核心算法组再重估深造' }
      },
      review_no_env: {
        bubbles: [
          '你内部缺转岗土壤，若储蓄够覆盖三年且理工底子稳，硕士确能补硬门槛。',
          '但若储蓄不足半年，我也同意在职派：别硬扛经济压力裸辞脱产。'
        ],
        verdict: { stance: 'conditional_split', rec: '按储蓄底线分流：够三年可冲硕士，否则在职攒筹码', basis: '核心算法卡硕士门槛，但脱产三年无收入需充足储蓄垫底', reservation: '储蓄低于一年开销时不建议脱产备考' }
      },
      review_default: {
        text: '条件未明前我保留分歧：冲核心算法仍卡硕士门槛，工程应用才适合在职转。',
        verdict: { stance: 'diverged', rec: '视内部转岗窗口与储蓄缓冲区分路径', basis: '核心算法组与工程落地岗对学历权重截然不同', reservation: '未确认公司内部机会与储蓄前暂不合并建议' }
      },
      followup: '若现金流紧张或偏工程应用，不必执着脱产学历，项目深度更关键。'
    }
  };

  const listeners = new Set();
  function emitEngineEvent(type, payload) {
    listeners.forEach((fn) => { try { fn(type, payload); } catch { /* ignore UI observer error */ } });
  }

  function createRuntime(customConfig = {}) {
    const config = { ...DEFAULT_CONFIG, ...customConfig, rules: { ...DEFAULT_CONFIG.rules, ...(customConfig.rules || {}) } };
    const state = {
      config,
      hostPromptSpec: HOST_SYSTEM_PROMPT,
      council: null,
      round: 0,
      activeAgent: 'idle',
      intakeQueue: [],
      intakeAskedCount: 0,
      intakeCompleted: false,
      supplementCount: 0,
      sharedDraft: null,
      factTranslations: [],
      userProvidedSources: [],
      publishedMessages: [],
      auditLogs: [],
      hostLogs: [],
      accessLogs: [],
      skippedRolesInRound: []
    };

    // 03-读取权限与最小上下文包构建（物理隔离未授权字段）
    function buildReadPacket(agentType, roleId = null, draftInfo = null) {
      const ses = state.council?.session;
      if (!ses) return { agentType, allowed: {}, blocked: ['尚未初始化会话'] };
      const publicCitations = [...new Set(state.publishedMessages.map((m) => m.source?.id).filter(Boolean))];
      const userInjected = state.userProvidedSources.map((s) => ({ id: s.id, title: s.title, scope: '用户主动指定纳入讨论' }));
      if (agentType === 'role') {
        const role = state.council.roles.find((r) => r.id === roleId) || state.council.roles[0];
        const ownExps = (state.council.experiences || []).filter((e) => e.recommendation === role?.id).map((e) => e.experience_id);
        const ownRetries = state.auditLogs.filter((l) => l.roleId === role?.id && !l.passed && l.round === state.round).map((l) => l.issues.map((i) => `${i.rule}:${i.fix}`).join(';'));
        return {
          agentType: 'role',
          actor: role ? `角色 · ${role.name}` : '角色 Agent',
          allowed: {
            questionAndCondition: { question: ses.question, contextVersion: `v${ses.context_version}`, goal: ses.user_context.goal || '未指定', uncertain: ses.user_context.uncertain },
            currentTask: `第 ${state.round} 轮 · 回应焦点分歧`,
            ownCampExperiences: ownExps,
            publicChatAndQuotes: { messageCount: state.publishedMessages.length, publicCitationIds: publicCitations },
            ownRetryFeedback: ownRetries,
            userInjectedMaterials: userInjected
          },
          blocked: [
            '其他角色尚未公开引用的完整经验库',
            '其他角色的待发布草稿、失败草稿与内部推演',
            '审核核验他方材料时的原文详情',
            '用户的本地收藏夹（saved）与原文浏览/滚动行为'
          ]
        };
      }
      if (agentType === 'host') {
        const digest = state.publishedMessages.map((m) => ({
          roleId: m.roleId, summary: m.text.slice(0, 22), sourceId: m.source?.id, condVer: `v${m.contextVersion}`
        }));
        return {
          agentType: 'host',
          actor: '主持 Agent',
          allowed: {
            sharedDraft: state.sharedDraft,
            roundAndStage: { round: state.round, maxRounds: config.maxRounds, supplements: `${state.supplementCount}/${config.maxSupplements}` },
            publishedDigest: digest,
            statusNotices: {
              gapHints: state.sharedDraft?.gapHintsFromRoles || [],
              skippedRoles: state.skippedRolesInRound
            },
            userInjectedMaterials: userInjected
          },
          blocked: [
            '各阵营完整经验材料库',
            '角色待发布候选消息与审核失败草稿原文',
            '角色与审核之间的逐次重生成日志',
            '用户的本地收藏夹与浏览行为'
          ]
        };
      }
      return {
        agentType: 'auditor',
        actor: '审核 Agent',
        allowed: {
          candidateDraft: draftInfo ? { roleName: draftInfo.roleName, attempt: draftInfo.attempt, bubbles: draftInfo.bubbles } : '按单条待审消息触发加载',
          activeRules: Object.entries(config.rules).filter(([, v]) => v).map(([k]) => k),
          targetCampAndEvidence: draftInfo?.sourceId ? `仅核验本条绑定来源 ${draftInfo.sourceId} 及角色阵营摘要` : '按需定向读取本条涉及经验',
          relevantConditions: { contextVersion: `v${ses.context_version}`, goal: ses.user_context.goal || '未指定' }
        },
        blocked: [
          '无关阵营的全部经验库（非核验需要不加载）',
          '向无权限角色泄露核验读取的他方材料',
          '其他角色未公开的内部推演',
          '用户的本地收藏夹与浏览行为'
        ]
      };
    }

    function recordAccess(agentType, roleId, summary, draftInfo = null) {
      const packet = buildReadPacket(agentType, roleId, draftInfo);
      state.accessLogs.push({
        ts: Date.now(),
        round: state.round,
        actor: packet.actor,
        agentType,
        summary,
        loadedKeys: Object.keys(packet.allowed),
        blockedCount: packet.blocked.length
      });
      return packet;
    }

    function buildIntakeQuestions(topic, question) {
      const list = [];
      const known = [];
      if (topic === 'career-grad') {
        list.push({
          id: 'bg_major',
          factLabel: '本科专业与日常工作属性',
          text: '开始前先了解下你的个人情况：你目前的专业背景与日常工作主要接触哪类内容？',
          choices: ['理工/计算机相关，常碰代码数据', '非理工背景，偏业务或运营', '跳过']
        });
        list.push({
          id: 'bg_savings',
          factLabel: '脱产储蓄缓冲期',
          text: '再确认一个客观情况：你目前的储蓄大约能覆盖多久无收入的脱产开销？',
          choices: ['不到半年，依赖当前工资现金流', '可覆盖 1—2 年基本开销', '储备充裕，无经济压力', '跳过']
        });
      } else {
        if (/零基础/.test(question)) known.push('自述零基础起步');
        if (/非计算机|非科班/.test(question)) known.push('非计算机科班背景');
        if (/(\d+)\s*小时/.test(question)) known.push(`每周可投入约 ${RegExp.$1} 小时`);
        list.push({
          id: 'bg_code',
          factLabel: '过往代码与工具使用经验',
          text: '开始前先补充了解下你的基本情况：你此前写过代码或接触过数据处理工具吗？',
          choices: ['完全没写过代码', '用过 Excel/SQL 或少量脚本', '有其他编程语言基础', '跳过']
        });
        if (!/在职|脱产|在校/.test(question)) {
          list.push({
            id: 'bg_status',
            factLabel: '当前所处日程状态',
            text: '再了解一个客观情况：你目前是在职抽空学、在校学习，还是全职备战阶段？',
            choices: ['在职利用业余时间', '在校生有课余时间', '目前全职集中学习', '跳过']
          });
        } else {
          known.push(/在职/.test(question) ? '当前在职状态' : '当前特定阶段');
        }
      }
      return { queue: list.slice(0, HOST_SYSTEM_PROMPT.maxIntakeQuestions), preKnown: known };
    }

    function initQuestion(question) {
      const council = buildCouncilFromQuestion(question);
      state.council = council;
      state.round = 0;
      state.activeAgent = council.matched ? 'host' : 'idle';
      const intake = council.matched ? buildIntakeQuestions(council.session.topic, question) : { queue: [], preKnown: [] };
      state.intakeQueue = intake.queue;
      state.intakeAskedCount = 0;
      state.intakeCompleted = false;
      state.supplementCount = 0;
      state.factTranslations = [];
      state.userProvidedSources = [];
      state.publishedMessages = [];
      state.auditLogs = [];
      state.hostLogs = [];
      state.accessLogs = [];
      state.skippedRolesInRound = [];
      state.sharedDraft = {
        question,
        options: council.roles.map((r) => r.name),
        knownConditions: [...intake.preKnown],
        unknownConditions: council.session.topic === 'career-grad'
          ? ['本科与工作技术基础', '脱产储蓄缓冲期', '所在公司内部是否有 AI 业务环境']
          : ['过往代码接触程度', '每周固定可投入时长'],
        priorities: [],
        gapHintsFromRoles: []
      };
      state.hostLogs.push({
        ts: Date.now(), round: 0,
        action: council.matched
          ? `识别 ${council.camps.length} 个经验阵营；开辩前先采集 ≤${HOST_SYSTEM_PROMPT.maxIntakeQuestions} 项个人客观背景（禁做方向选择）`
          : '未检索到匹配阵营经验'
      });
      if (council.matched) recordAccess('host', null, '初始化共享底稿，生成辩论前客观个人情况摸底问题');
      emitEngineEvent('init', state);
      return council;
    }

    function getNextIntakePrompt() {
      if (!state.council?.matched || state.intakeCompleted) return null;
      if (state.intakeAskedCount >= HOST_SYSTEM_PROMPT.maxIntakeQuestions || !state.intakeQueue.length) {
        state.intakeCompleted = true;
        state.round = 1;
        state.hostLogs.push({ ts: Date.now(), round: 1, action: `前置客观情况采集完成（共 ${state.intakeAskedCount} 问），发出指令：「${HOST_SYSTEM_PROMPT.openingCommand}」` });
        emitEngineEvent('intake_done', state);
        return null;
      }
      const item = state.intakeQueue[0];
      const guard = validateHostPrompt(item);
      state.intakeAskedCount += 1;
      state.hostLogs.push({ ts: Date.now(), round: 0, action: `前置客观摸底 (${state.intakeAskedCount}/${HOST_SYSTEM_PROMPT.maxIntakeQuestions})：询问「${item.factLabel}」[${guard.reason}]` });
      emitEngineEvent('intake_ask', state);
      return { ...item, step: state.intakeAskedCount, maxSteps: HOST_SYSTEM_PROMPT.maxIntakeQuestions };
    }

    function applyIntakeAnswer(input) {
      const answered = state.intakeQueue.shift();
      const ses = state.council.session;
      if (['跳过', '不确定'].includes(input)) {
        ses.user_context.uncertain.push(`${answered?.factLabel || '前置背景'}：未提供`);
      } else {
        ses.user_context.constraints.push(input);
        state.sharedDraft.knownConditions.push(input);
        state.sharedDraft.unknownConditions = state.sharedDraft.unknownConditions.slice(1);
      }
      ses.context_version += 1;
      const hasMore = state.intakeQueue.length > 0 && state.intakeAskedCount < HOST_SYSTEM_PROMPT.maxIntakeQuestions && input !== '跳过';
      if (!hasMore) {
        state.intakeQueue = [];
        state.intakeCompleted = true;
        state.round = 1;
        state.hostLogs.push({ ts: Date.now(), round: 1, action: `记录客观背景后宣布：「${HOST_SYSTEM_PROMPT.openingCommand}」，启动第 1 轮举证` });
      }
      recordAccess('host', null, `记录用户前置客观情况（v${ses.context_version}）`);
      emitEngineEvent('intake_answer', state);
      return { readyToStart: !hasMore, openingCommand: HOST_SYSTEM_PROMPT.openingCommand };
    }

    function pickSourceForRole(roleId, index = 0) {
      const list = (state.council?.sources || []).filter((s) => s.stance === roleId);
      return list[index % Math.max(1, list.length)] || list[0] || null;
    }

    function getClashPlan() {
      const roles = state.council?.roles || [];
      if (!roles.length) return null;
      state.round = 2;
      if (state.council.session.topic === 'career-grad') {
        const pair = roles.filter((r) => ['onjob', 'degree'].includes(r.id));
        state.hostLogs.push({ ts: Date.now(), round: 2, action: '启动第 2 轮直接交锋：指定「在职转岗派」与「深造读研派」围绕断薪成本与简历初筛正面回应' });
        emitEngineEvent('clash_plan', state);
        return {
          hostIntro: '两派在“断薪试错风险”与“简历初筛硬门槛”上直接冲突，请双方针对彼此痛点正面回应。',
          participants: pair
        };
      }
      const pair = roles.filter((r) => ['support', 'practice'].includes(r.id));
      state.hostLogs.push({ ts: Date.now(), round: 2, action: '启动第 2 轮直接交锋：指定「基础派」与「实践派」围绕前期断流风险与排查盲区正面回应' });
      emitEngineEvent('clash_plan', state);
      return {
        hostIntro: '基础派与实践派在“启动前补多少基本功”上存在核心冲突，请两派围绕试错代价直接交锋。',
        participants: pair
      };
    }

    function resolveCandidateEntry(role, mode, extraText = '') {
      const script = ROLE_SCRIPTS[role.id] || {};
      if (mode === 'r1') return script.r1 || [{ text: role.reason.slice(0, 36) }];
      if (mode === 'r2') return script.r2 || [{ text: role.reason.slice(0, 36) }];
      if (mode === 'followup') return [{ text: script.followup || script.review_default?.text || script.review_default }];
      const ses = state.council.session;
      const latestUncertain = ses.user_context.uncertain.length > 0 && ['跳过', '不确定'].includes(extraText.trim());
      const allFacts = [...(state.sharedDraft?.knownConditions || []), ses.user_context.goal || '', extraText].join(' ');
      let key = 'review_default';
      if (!latestUncertain) {
        if (ses.topic === 'career-grad') {
          key = /公司内有|有相关业务|内部有/.test(allFacts) ? 'review_has_env' : /无相关|传统业务|没有相关/.test(allFacts) ? 'review_no_env' : 'review_default';
        } else {
          key = /不到\s*6|6\s*小时|零散|较少|手头有现成|暂无具体/.test(allFacts) ? 'review_short_time' : /15\s*小时|12\s*小时|充裕|整块|全职/.test(allFacts) ? 'review_long_time' : 'review_default';
        }
      }
      const entry = script[key] || script.review_default;
      return [typeof entry === 'string' ? { text: entry } : entry];
    }

    function runRoleTurn(role, mode = 'r1', extraText = '', frozenPublishedTexts = null) {
      state.activeAgent = `role:${role.id}`;
      const isIndependentBatch = Array.isArray(frozenPublishedTexts);
      recordAccess(
        'role',
        role.id,
        isIndependentBatch
          ? `基于条件 v${state.council.session.context_version} 独立生成最终判断（屏蔽同轮他方未展示复核草稿，防附和）`
          : `加载本阵营经验与已公开引用（隔离他方未公开库）`
      );
      const sourceIdx = mode === 'r1' ? 0 : mode === 'r2' ? 1 : 1;
      const source = pickSourceForRole(role.id, sourceIdx);
      const candidates = resolveCandidateEntry(role, mode, extraText);
      const publishedTexts = isIndependentBatch
        ? frozenPublishedTexts
        : state.publishedMessages.flatMap((m) => m.bubbles || [m.text]);
      const maxAttempts = Math.min(candidates.length, config.maxAuditRetries + 1);
      let attemptsUsed = 0;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        attemptsUsed += 1;
        const raw = candidates[attempt];
        const draft = { ...raw, source: raw.source === undefined ? source : raw.source };
        const bubbles = normalizeBubbles(draft);
        state.activeAgent = 'auditor';
        recordAccess('auditor', role.id, `按需核验 ${role.name} 候选第 ${attempt + 1} 稿（共 ${bubbles.length} 条）`, { roleName: role.name, attempt: attempt + 1, bubbles, sourceId: draft.source?.id });
        const check = auditCandidate(draft, { publishedTexts }, config);
        state.auditLogs.push({
          ts: Date.now(), round: state.round, roleId: role.id, roleName: role.name,
          attempt: attempt + 1, draftText: bubbles.join(' / '), bubbles, stats: check.stats, passed: check.passed, issues: check.issues
        });
        if (draft.gapHint && !state.sharedDraft.gapHintsFromRoles.includes(draft.gapHint)) {
          state.sharedDraft.gapHintsFromRoles.push(draft.gapHint);
        }
        if (check.passed) {
          const condVer = state.council.session.context_version;
          if (draft.verdict) {
            role.current_recommendation = draft.verdict.rec;
            role.shift_note = `依据：${draft.verdict.basis}｜保留条件：${draft.verdict.reservation}`;
            role.final_verdict = { ...draft.verdict, contextVersion: condVer };
          }
          const msg = {
            roleId: role.id,
            text: bubbles[0],
            bubbles,
            verdict: draft.verdict || null,
            source,
            round: state.round,
            attemptsUsed,
            prepMs: attemptsUsed > 1 ? 520 : 260,
            contextVersion: condVer
          };
          state.publishedMessages.push(msg);
          state.activeAgent = 'host';
          emitEngineEvent('turn', state);
          return { status: 'published', message: msg };
        }
        recordAccess('role', role.id, `接收审核脱敏修改要求，触发第 ${attempt + 2} 次重生成`);
      }
      state.skippedRolesInRound.push({ roleId: role.id, roleName: role.name, round: state.round, reason: '审核重试耗尽' });
      state.hostLogs.push({ ts: Date.now(), round: state.round, action: `收到审核简报：${role.name} 达到重试上限，本轮跳过（不读失败原文）` });
      state.activeAgent = 'host';
      emitEngineEvent('skip', state);
      return { status: 'skipped', roleId: role.id };
    }

    // 02 §5：收尾前安排【所有角色】先各自独立形成最终判断并通过审核，再依次展示彼此意见（防顺势附和）
    function prepareAllFinalReviews(extraText = '') {
      const roles = state.council?.roles || [];
      const frozenPublished = state.publishedMessages.flatMap((m) => m.bubbles || [m.text]);
      state.skippedRolesInRound = [];
      state.hostLogs.push({
        ts: Date.now(),
        round: state.round,
        action: `收尾前全员复核：安排全部 ${roles.length} 个阵营角色基于 v${state.council.session.context_version} 独立提交「当前建议＋阵营依据＋保留条件」并过审`
      });
      return roles.map((role) => ({ role, result: runRoleTurn(role, 'review', extraText, frozenPublished) }));
    }

    function injectUserSource(source) {
      if (!source || !state.council?.matched) return false;
      if (!state.userProvidedSources.some((s) => s.id === source.id)) {
        state.userProvidedSources.push({ id: source.id, title: source.title, stance: source.stance });
      }
      state.council.session.context_version += 1;
      state.hostLogs.push({ ts: Date.now(), round: state.round, action: `用户主动指定结合「${source.title.slice(0, 14)}…」继续讨论（开放共享引用可见性，不开放他方剩余库）` });
      recordAccess('host', null, `纳入用户主动提供的补充材料 ${source.id}`);
      emitEngineEvent('inject', state);
      return true;
    }

    function simulateAuditProbe() {
      const role = state.council?.roles?.[0] || { id: 'support', name: '基础派' };
      const badDraft = {
        bubbles: [
          '我当年亲身辞职学了半年数学，很多人都说不背完公式根本入不了行，你每周到底有几小时？',
          '而且你肯定连 Python 都没装过吧，综合考虑吧还是听我的准没错！'
        ],
        assumedCondition: '用户未安装 Python',
        directAskUser: true,
        source: null
      };
      const check = auditCandidate(badDraft, { publishedTexts: [] }, config);
      state.auditLogs.push({
        ts: Date.now(), round: state.round || 1, roleId: role.id, roleName: `${role.name}（演练探针）`,
        attempt: 1, draftText: badDraft.bubbles.join(' / '), bubbles: badDraft.bubbles, stats: check.stats, passed: check.passed, issues: check.issues
      });
      emitEngineEvent('probe', state);
      return check;
    }

    // 规则 2：将辩论逻辑矛盾点转译为询问用户自身客观情况（严禁让用户直接选方向）
    function getHostGapPrompt() {
      if (state.supplementCount >= config.maxSupplements) return null;
      const ses = state.council?.session;
      const q = ses?.question || '';
      let translation;
      if (ses?.topic === 'career-grad') {
        translation = {
          conflictPoint: '在职积累业务筹码 vs 脱产两年补硕士硬门槛',
          forbiddenDirectChoice: '✕ 禁问：「你更偏向工程岗还是核心算法岗？」（直接让用户选方向导出结果）',
          text: '两派分歧在于试错成本与门槛回报。你目前所在公司内部有可接触的 AI 相关业务或转岗窗口吗？',
          choices: ['公司内有相关业务可接触', '传统业务，内部无相关团队', '不确定', '跳过']
        };
      } else if (/(\d+)\s*小时/.test(q)) {
        translation = {
          conflictPoint: '先搭知识节点 vs 先靠具体任务暴露缺口',
          forbiddenDirectChoice: '✕ 禁问：「你想先做项目还是先学原理？」（直接让用户做逻辑选择）',
          text: '两派分歧在于启动抓手。你手头目前有现成的工作数据或想自动化的具体小任务吗？',
          choices: ['手头有现成任务或数据', '暂无具体任务场景', '不确定', '跳过']
        };
      } else {
        translation = {
          conflictPoint: '先补系统基础 vs 先动手做小项目拿反馈',
          forbiddenDirectChoice: '✕ 禁问：「你最想先做项目还是先理解模型原理？」（直接让用户选路线）',
          text: '两派分歧在于前期投入战线长短。结合你的日常安排，每周大概能抽出多少固定学习时间？',
          choices: ['每周不到 6 小时（零散时间）', '每周 6—12 小时', '每周 15 小时以上（整块时间）', '不确定', '跳过']
        };
      }
      const guard = validateHostPrompt(translation);
      state.factTranslations.push({ round: state.round, ...translation, guardPassed: guard.valid });
      state.hostLogs.push({
        ts: Date.now(), round: state.round,
        action: `矛盾转译提问：将「${translation.conflictPoint}」转译为客观情况核实（${guard.reason}）`
      });
      emitEngineEvent('gap_translate', state);
      return { text: translation.text, choices: translation.choices };
    }

    function applyUserSupplement(input, isReevaluate = false) {
      const ses = state.council.session;
      state.supplementCount += 1;
      ses.context_version += 1;
      state.round = Math.min(config.maxRounds, state.round + 1);
      if (['跳过', '不确定'].includes(input)) {
        ses.user_context.uncertain.push(input);
        state.hostLogs.push({ ts: Date.now(), round: state.round, action: `用户选择「${input}」，不视为默认同意假设，按未知客观条件复核` });
      } else if (!isReevaluate) {
        ses.user_context.goal = input;
        state.sharedDraft.knownConditions.push(input);
        state.sharedDraft.unknownConditions = state.sharedDraft.unknownConditions.slice(1);
        state.hostLogs.push({ ts: Date.now(), round: state.round, action: `更新 context_version=${ses.context_version}，记录客观事实「${input}」引导走向` });
      }
      const allFacts = [...state.sharedDraft.knownConditions, input].join(' ');
      state.council.roles.forEach((role) => {
        role.context_version = ses.context_version;
        if (ses.topic === 'career-grad' && role.id === 'degree' && /公司内有|有相关业务/.test(allFacts)) {
          role.current_recommendation = '有内部业务窗口时暂不建议脱产读研';
          role.shift_note = '用户客观具备内部 AI 业务接触条件，本阵营材料指出真实工业迭代更有效';
        } else if (ses.topic === 'ai-learning' && /不到\s*6|6\s*小时|零散|现成任务/.test(allFacts) && role.id === 'support') {
          role.current_recommendation = '零散时间先抓最小评估直觉，推导后置';
          role.shift_note = '用户客观可用时长有限，拉长前置数学战线易中断';
        } else if (ses.topic === 'ai-learning' && /15\s*小时|整块/.test(allFacts) && role.id === 'practice') {
          role.current_recommendation = '整块时间可同步配齐概率与数据评估实验';
          role.shift_note = '用户客观具备充足整块学习时间，可夯实评估基本功';
        }
      });
      recordAccess('host', null, `同步用户客观事实 v${ses.context_version} 至共享底稿并指派复核角色`);
      emitEngineEvent('supplement', state);
    }

    // 02 §2 & §5：第 3 轮条件复核及收尾前，必须安排【所有阵营角色】独立复核，不能只由单一角色表态即结束
    function selectReviewParticipants() {
      return state.council?.roles || [];
    }

    function buildConclusion() {
      state.activeAgent = 'host';
      recordAccess('host', null, '核对全体阵营在最新条件版本下的合格复核意见，整理最终结论卡');
      const ses = state.council.session;
      const roles = state.council?.roles || [];
      const known = state.sharedDraft?.knownConditions || [];
      const allFacts = known.join('；');
      const latestVer = ses.context_version;
      const skippedNames = state.skippedRolesInRound.map((s) => s.roleName || s.roleId);
      const missingRoles = roles.filter((r) => !state.publishedMessages.some((m) => m.roleId === r.id && m.contextVersion === latestVer));
      const allRolesVerifiedOnLatest = missingRoles.length === 0 && skippedNames.length === 0;
      const stances = roles.map((r) => r.final_verdict?.stance).filter(Boolean);
      const allConvergedSame = allRolesVerifiedOnLatest && stances.length === roles.length && new Set(stances).size === 1 && !stances[0].includes('diverged') && !stances[0].includes('split');
      const campVerdicts = roles.map((r) => {
        const verified = !missingRoles.some((m) => m.id === r.id);
        const fv = r.final_verdict;
        return {
          roleName: r.name,
          verified,
          contextVersion: `v${verified ? latestVer : r.context_version}`,
          rec: fv?.rec || r.current_recommendation,
          basis: fv?.basis || r.reason,
          reservation: fv?.reservation || '需结合最新个人条件核对'
        };
      });

      let statusType = '仍有实质分歧';
      if (allConvergedSame) statusType = '一致建议';
      else if (allRolesVerifiedOnLatest && stances.some((s) => s.includes('conditional') || s.includes('converged'))) statusType = '有条件的一致';

      const missingNotice = !allRolesVerifiedOnLatest
        ? `注：${[...new Set([...skippedNames, ...missingRoles.map((r) => r.name)])].join('、')} 未完成当前条件版本（v${latestVer}）下的最终复核，不宣称全体达成无保留共识。`
        : '';

      let res;
      if (ses.topic === 'career-grad') {
        const hasEnv = /公司内有|有相关业务/.test(allFacts);
        const noEnv = /无相关|传统业务/.test(allFacts);
        const tightCash = /不到半年|现金流/.test(allFacts);
        res = {
          badge: `最终结论 · ${statusType}`,
          title: allConvergedSame && hasEnv
            ? '两派达成一致：优先利用公司内部相关业务切入，暂不辞职脱产读研'
            : noEnv && !tightCash
              ? '按储蓄与岗位分流：储蓄够三年且冲核心算法可备考，否则在职攒筹码'
              : '剩余核心取舍：保住现金流在职试水 vs 承担三年脱产门槛风险',
          summary: allConvergedSame && hasEnv
            ? '在职派（内部边缘需求攒指标活水）与深造派（工业界真实迭代优于盲目脱产）均基于各自阵营经验达成一致建议。'
            : '两派已各自提交边界：工程与业务应用优先在职积累，仅当锁死核心算法组且储蓄充裕时硕士硬门槛才具性价比。',
          conditions: `${known.length ? `适用条件（v${latestVer}）：${allFacts}。` : '关键客观条件尚未补齐。'}${missingNotice}`,
          campVerdicts
        };
      } else {
        const shortTime = /不到\s*6|6\s*小时|零散|手头有现成/.test(allFacts);
        const longTime = /15\s*小时|12\s*小时|整块|全职/.test(allFacts);
        res = {
          badge: `最终结论 · ${statusType}`,
          title: allConvergedSame && shortTime
            ? '三派达成一致：两周最小认知启动微型 RAG，在评估与数据卡点回补基础'
            : allConvergedSame && longTime
              ? '三派达成一致：分阶段立住概率与评估节点，每节点同步配小实验验证'
              : '剩余核心取舍：先拿两周试水最小原型，待明确每周固定时长后再定理论深度',
          summary: allConvergedSame
            ? '基础派（延后非核心推导、守住评估概率底线）、实践派（微型闭环保正反馈、遇数据卡点回补）与并行派均从各自阵营经验验证支持该路径。'
            : '三派均反对纯囤课不动手，但在前置基础厚度上保留各自条件，取决于你每周可支配的连续时长。',
          conditions: `${known.length ? `适用条件（v${latestVer}）：${allFacts}。` : '每周固定投入时长待确认。'}${missingNotice}`,
          campVerdicts
        };
      }
      state.activeAgent = 'idle';
      emitEngineEvent('conclude', state);
      return res;
    }

    return {
      state,
      initQuestion,
      getNextIntakePrompt,
      applyIntakeAnswer,
      getClashPlan,
      runRoleTurn,
      prepareAllFinalReviews,
      getHostGapPrompt,
      applyUserSupplement,
      selectReviewParticipants,
      buildConclusion,
      buildReadPacket,
      injectUserSource,
      simulateAuditProbe
    };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  window.zhituEngine = { createRuntime, buildCouncilFromQuestion, auditCandidate, validateHostPrompt, HOST_SYSTEM_PROMPT, DEFAULT_CONFIG, subscribe };
})();
