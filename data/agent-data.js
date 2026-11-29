// 01-经验与角色：标准化 posts 与 experiences 存储模块（模拟数据，结构对齐真实知乎预留接口）
window.ZHITU_AGENT_DATA = {
  schemaVersion: '1.0.0',
  rankingRuleVersion: 'v1-upvotes-relevance',
  capabilities: { fullContent: false, comments: true, metrics: ['upvotes'], exposure: false, shares: false },
  posts: [
    {
      post_id: 'answer-001', provider: 'zhihu-demo', source_id: 'ans_001', content_type: 'answer', parent_post_id: null,
      url: 'https://www.zhihu.com/', title: '基础和项目不应该被排成先后', author: '一位 AI 应用工程师',
      source_label: '知乎回答 · 学习路线讨论', content_scope: 'snippet',
      content: '如果目标是做出东西，基础和项目不应该被排成先后，而应该从第一周就并行。',
      paragraphs: [{ id: 'p1', text: '如果目标是做出东西，基础和项目不应该被排成先后，而应该从第一周就并行。' }],
      metrics: { upvotes: 2400, exposure: null, shares: null, relevance: 92 }, published_at: '2026-09-12', fetched_at: '2026-11-29'
    },
    {
      post_id: 'comment-001', provider: 'zhihu-demo', source_id: 'cmt_001', content_type: 'comment', parent_post_id: 'answer-001',
      url: 'https://www.zhihu.com/', title: '先做一个小项目，才知道自己缺什么', author: '一位算法从业者',
      source_label: '知乎评论 · 转行经验', content_scope: 'snippet',
      content: '直接学大模型 API 的反馈很快，但遇到数据和评估问题时，还是会回到机器学习的基本功。',
      paragraphs: [{ id: 'p1', text: '直接学大模型 API 的反馈很快，但遇到数据和评估问题时，还是会回到机器学习的基本功。' }],
      metrics: { upvotes: 1800, exposure: null, shares: null, relevance: 89 }, published_at: '2026-09-14', fetched_at: '2026-11-29'
    },
    {
      post_id: 'answer-002', provider: 'zhihu-demo', source_id: 'ans_002', content_type: 'answer', parent_post_id: null,
      url: 'https://www.zhihu.com/', title: '把数学当作节点，而不是启动门槛', author: '一位机器学习研究者',
      source_label: '知乎回答 · 入门路线', content_scope: 'snippet',
      content: '应用型目标不必等数学全部学完再开始，但进入模型原理阶段后，需要补齐概率、线性代数和优化的基本概念。',
      paragraphs: [{ id: 'p1', text: '应用型目标不必等数学全部学完再开始，但进入模型原理阶段后，需要补齐概率、线性代数和优化的基本概念。' }],
      metrics: { upvotes: 1600, exposure: null, shares: null, relevance: 86 }, published_at: '2026-09-18', fetched_at: '2026-11-29'
    },
    {
      post_id: 'comment-002', provider: 'zhihu-demo', source_id: 'cmt_002', content_type: 'comment', parent_post_id: 'answer-002',
      url: 'https://www.zhihu.com/', title: '课程数量不如一个能解释清楚的项目', author: '一位产品负责人',
      source_label: '知乎评论 · AI 产品实践', content_scope: 'snippet',
      content: '现在更容易被看见的，不是学过多少课程，而是能否解释一个项目为什么这样设计。',
      paragraphs: [{ id: 'p1', text: '现在更容易被看见的，不是学过多少课程，而是能否解释一个项目为什么这样设计。' }],
      metrics: { upvotes: 1200, exposure: null, shares: null, relevance: 84 }, published_at: '2026-09-21', fetched_at: '2026-11-29'
    },
    {
      post_id: 'answer-003', provider: 'zhihu-demo', source_id: 'ans_003', content_type: 'answer', parent_post_id: null,
      url: 'https://www.zhihu.com/', title: '用最小基础快速进入真实反馈', author: '一位 AI 产品经理',
      source_label: '知乎回答 · 非科班转型', content_scope: 'snippet',
      content: '可以先用两周建立 Python、数据处理和模型评估的最小认知，然后用一个 RAG 项目验证理解，不必等完整学完再动手。',
      paragraphs: [{ id: 'p1', text: '可以先用两周建立 Python、数据处理和模型评估的最小认知，然后用一个 RAG 项目验证理解，不必等完整学完再动手。' }],
      metrics: { upvotes: 986, exposure: null, shares: null, relevance: 91 }, published_at: '2026-10-02', fetched_at: '2026-11-29'
    },
    {
      post_id: 'career-001', provider: 'zhihu-demo', source_id: 'ans_101', content_type: 'answer', parent_post_id: null,
      url: 'https://www.zhihu.com/', title: '边干边攒内部转岗筹码代价最小', author: '陈默 · 互联网产品经理',
      source_label: '知乎回答 · 职场抉择', content_scope: 'snippet',
      content: '27 岁辞职脱产读研出来发现岗位门槛又涨了一轮，如果只是为了转岗，边干边攒内部转岗筹码代价最小。',
      paragraphs: [{ id: 'p1', text: '27 岁辞职脱产读研出来发现岗位门槛又涨了一轮，如果只是为了转岗，边干边攒内部转岗筹码代价最小。' }],
      metrics: { upvotes: 3100, exposure: null, shares: null, relevance: 94 }, published_at: '2026-10-11', fetched_at: '2026-11-29'
    },
    {
      post_id: 'career-002', provider: 'zhihu-demo', source_id: 'ans_102', content_type: 'answer', parent_post_id: null,
      url: 'https://www.zhihu.com/', title: '核心算法岗仍把硕士学历当硬门槛', author: '言川 · 校招面试官',
      source_label: '知乎回答 · 深造复盘', content_scope: 'snippet',
      content: '如果你的目标是进核心算法组，硕士学历依然是硬敲门砖；如果是做工程落地，两年的工业界真实迭代更有说服力。',
      paragraphs: [{ id: 'p1', text: '如果你的目标是进核心算法组，硕士学历依然是硬敲门砖；如果是做工程落地，两年的工业界真实迭代更有说服力。' }],
      metrics: { upvotes: 1900, exposure: null, shares: null, relevance: 90 }, published_at: '2026-10-15', fetched_at: '2026-11-29'
    },
    {
      post_id: 'career-003', provider: 'zhihu-demo', source_id: 'cmt_103', content_type: 'comment', parent_post_id: 'career-001',
      url: 'https://www.zhihu.com/', title: '断薪两年的心理与HC收缩压力常被低估', author: '林野 · 在职转大模型工程',
      source_label: '知乎评论 · 转岗复盘', content_scope: 'snippet',
      content: '先接手现团队里没人愿意做的自动化与知识库小需求，攒够真实上线指标再内部活水，比裸辞稳得多。',
      paragraphs: [{ id: 'p1', text: '先接手现团队里没人愿意做的自动化与知识库小需求，攒够真实上线指标再内部活水，比裸辞稳得多。' }],
      metrics: { upvotes: 1420, exposure: null, shares: null, relevance: 88 }, published_at: '2026-10-19', fetched_at: '2026-11-29'
    },
    {
      post_id: 'career-004', provider: 'zhihu-demo', source_id: 'cmt_104', content_type: 'comment', parent_post_id: 'career-002',
      url: 'https://www.zhihu-demo.local/', title: '读研性价比取决于储蓄底线与研究方向', author: '苏航 · 脱产上岸研究生',
      source_label: '知乎评论 · 备考成本账', content_scope: 'snippet',
      content: '脱产备考加读研至少三年无正职收入，没有充足储蓄垫底很容易心态崩盘，不建议硬扛经济压力脱产。',
      paragraphs: [{ id: 'p1', text: '脱产备考加读研至少三年无正职收入，没有充足储蓄垫底很容易心态崩盘，不建议硬扛经济压力脱产。' }],
      metrics: { upvotes: 1150, exposure: null, shares: null, relevance: 87 }, published_at: '2026-10-22', fetched_at: '2026-11-29'
    }
  ],
  experiences: [
    {
      experience_id: 'exp_support_1', post_id: 'answer-002', topic: 'ai-learning',
      recommendation: 'support', camp_label: '基础派', camp_reason: '关注知识依赖，先补能支撑下一步的基础。',
      background: '面向应用型入门学习者，纠结数学与原理补齐时机', actual_choice: '先建立最小认知，到原理阶段集中补数学概念',
      outcome: '避免前期卡死在纯数学，但守住模型原理理解底线', reasons: ['模型原理依赖概率与线代', '不必把全部数学当启动门槛'],
      evidence_refs: [{ field: 'recommendation', paragraph_id: 'p1', quote: '应用型目标不必等数学全部学完再开始，但进入模型原理阶段后，需要补齐概率、线性代数和优化的基本概念。' }]
    },
    {
      experience_id: 'exp_practice_1', post_id: 'comment-001', topic: 'ai-learning',
      recommendation: 'practice', camp_label: '实践派', camp_reason: '关注项目反馈，也提醒实践遇到的知识缺口。',
      background: '转行初期直接调用大模型 API 做原型', actual_choice: '优先动手跑通应用，再按数据与评估卡点回补',
      outcome: '正反馈极快，后期在数据与评估环节暴露基本功缺口', reasons: ['小项目能快速暴露真实缺口', '纯看课反馈太慢'],
      evidence_refs: [{ field: 'outcome', paragraph_id: 'p1', quote: '直接学大模型 API 的反馈很快，但遇到数据和评估问题时，还是会回到机器学习的基本功。' }]
    },
    {
      experience_id: 'exp_practice_2', post_id: 'comment-002', topic: 'ai-learning',
      recommendation: 'practice', camp_label: '实践派', camp_reason: '关注项目反馈，也提醒实践遇到的知识缺口。',
      background: '求职与转行作品准备阶段', actual_choice: '聚焦打磨一个能讲清设计取舍的完整项目',
      outcome: '比堆砌网课数量更容易在面试中被认可', reasons: ['面试看重项目设计解释力'],
      evidence_refs: [{ field: 'reasons', paragraph_id: 'p1', quote: '现在更容易被看见的，不是学过多少课程，而是能否解释一个项目为什么这样设计。' }]
    },
    {
      experience_id: 'exp_parallel_1', post_id: 'answer-001', topic: 'ai-learning',
      recommendation: 'parallel', camp_label: '并行派', camp_reason: '用最小基础启动项目，再根据问题补课。',
      background: '希望尽快做出可用成果的学习者', actual_choice: '第一周起同步推进基础学习与项目实践',
      outcome: '兼顾理论手感与工程正反馈', reasons: ['基础和项目不应机械排先后'],
      evidence_refs: [{ field: 'recommendation', paragraph_id: 'p1', quote: '如果目标是做出东西，基础和项目不应该被排成先后，而应该从第一周就并行。' }]
    },
    {
      experience_id: 'exp_parallel_2', post_id: 'answer-003', topic: 'ai-learning',
      recommendation: 'parallel', camp_label: '并行派', camp_reason: '用最小基础启动项目，再根据问题补课。',
      background: '非科班转型，时间有限', actual_choice: '两周建立最小 Python 与评估认知后直接做 RAG',
      outcome: '快速进入真实反馈闭环', reasons: ['两周最小基础足够启动 RAG 验证'],
      evidence_refs: [{ field: 'actual_choice', paragraph_id: 'p1', quote: '可以先用两周建立 Python、数据处理和模型评估的最小认知，然后用一个 RAG 项目验证理解，不必等完整学完再动手。' }]
    },
    {
      experience_id: 'exp_onjob_1', post_id: 'career-001', topic: 'career-grad',
      recommendation: 'onjob', camp_label: '在职转岗派', camp_reason: '保留现金流与业务场景，降低脱产踏空风险。',
      background: '工作三年面临职业瓶颈，考虑辞职读研转岗', actual_choice: '看到脱产读研后招聘门槛继续上移，建议边干边转',
      outcome: '保住收入并用内部业务场景积累转岗筹码', reasons: ['脱产期间岗位门槛仍在涨', '内部转岗试错代价更低'],
      evidence_refs: [{ field: 'recommendation', paragraph_id: 'p1', quote: '27 岁辞职脱产读研出来发现岗位门槛又涨了一轮，如果只是为了转岗，边干边攒内部转岗筹码代价最小。' }]
    },
    {
      experience_id: 'exp_degree_1', post_id: 'career-002', topic: 'career-grad',
      recommendation: 'degree', camp_label: '深造读研派', camp_reason: '针对核心算法岗硬门槛，评估学历敲门砖价值。',
      background: '校招与社招技术面试筛选场景', actual_choice: '按目标岗位区分核心算法组与工程落地岗',
      outcome: '核心算法岗以硕士为硬门槛，工程落地岗看重工业界迭代', reasons: ['核心算法组卡硕士学历'],
      evidence_refs: [{ field: 'recommendation', paragraph_id: 'p1', quote: '如果你的目标是进核心算法组，硕士学历依然是硬敲门砖；如果是做工程落地，两年的工业界真实迭代更有说服力。' }]
    },
    {
      experience_id: 'exp_onjob_2', post_id: 'career-003', topic: 'career-grad',
      recommendation: 'onjob', camp_label: '在职转岗派', camp_reason: '保留现金流与业务场景，降低脱产踏空风险。',
      background: '在职工程师利用业务边缘需求切入 AI 应用', actual_choice: '承接内部自动化与知识库需求积累上线指标后活水转岗',
      outcome: '不断薪完成内部转岗过渡', reasons: ['边缘业务上线指标可作为内部活水筹码'],
      evidence_refs: [{ field: 'actual_choice', paragraph_id: 'p1', quote: '先接手现团队里没人愿意做的自动化与知识库小需求，攒够真实上线指标再内部活水，比裸辞稳得多。' }]
    },
    {
      experience_id: 'exp_degree_2', post_id: 'career-004', topic: 'career-grad',
      recommendation: 'degree', camp_label: '深造读研派', camp_reason: '针对核心算法岗硬门槛，评估学历敲门砖价值。',
      background: '工作后脱产备考读研的真实财务消耗复盘', actual_choice: '核算三年无收入储蓄底线后再决定是否脱产',
      outcome: '储蓄充裕可冲刺学历门槛，现金流紧则心态易崩', reasons: ['脱产三年需充足储蓄垫底'],
      evidence_refs: [{ field: 'outcome', paragraph_id: 'p1', quote: '脱产备考加读研至少三年无正职收入，没有充足储蓄垫底很容易心态崩盘，不建议硬扛经济压力脱产。' }]
    }
  ]
};
