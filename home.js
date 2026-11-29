(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const home = $('#home');
  const chat = $('#chatScroll');
  const messages = $('#chatMessages');
  const input = $('#discussionInput');
  const board = $('#sourceBoard');
  const ranking = window.createAgentRanking($('#agentRanking'), escapeRanking);
  function escapeRanking(value) { return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : ms));
  const answerCard = window.createAnswerCard($('#discussionForm'), input);
  let engine = window.zhituEngine.createRuntime();
  window.zhituActiveRuntime = () => engine;
  const kanshanStage = window.createKanshanStage($('#roleStrip'));
  let generation = 0;
  let busy = false;
  let phase = 'idle';
  let roles = [];
  let sources = [];
  let currentSource = null;
  let latestSource = null;
  let following = true;
  let manuallyClosed = false;
  let panelIntroduced = false;
  let pending = 0;
  let sourceTab = 'current';
  let bottomLocked = true;
  let goal = '';
  let question = '';
  let sourceReturnFocus = null;
  const cited = new Set();
  let saved = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem('zhitu-discussion-saved') || '[]');
    if (Array.isArray(stored)) saved = new Set(stored.filter((id) => typeof id === 'string'));
  } catch { /* Storage is optional for a local demo. */ }

  function setPhase(next, label) {
    phase = next;
    home.dataset.phase = next;
    $('#discussionStatus').textContent = label;
  }
  function setBusy(value) {
    busy = value;
    $('#sendDiscussion').disabled = value;
    $('#composerHint').textContent = value ? '可以先写下补充，当前发言结束后发送' : roles.length ? '补充条件，或 @ 一个角色继续聊' : '从一个真实的问题开始';
  }
  function scrollToLatest(force = false) {
    if (bottomLocked || force) {
      chat.scrollTop = chat.scrollHeight;
      $('#jumpLatest').hidden = true;
      bottomLocked = true;
    } else $('#jumpLatest').hidden = false;
  }
  chat.addEventListener('scroll', () => {
    bottomLocked = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 60;
    if (bottomLocked) $('#jumpLatest').hidden = true;
  });
  $('#jumpLatest').addEventListener('click', () => scrollToLatest(true));
  function addMessage(who, text = '') {
    const node = document.createElement('article');
    node.dataset.speaker = who;
    node.className = `chat-message ${who === 'user' ? 'is-user' : who === 'host' ? 'is-host' : 'is-role'}`;
    const role = roles.find((item) => item.id === who);
    const avatarHtml = who === 'user'
      ? '<span class="message-avatar user-message-avatar" aria-label="我">我</span>'
      : role
        ? `<span class="message-avatar message-avatar--kanshan" data-tone="${role.id}"><img src="assets/kanshan-2d.png" alt="${escape(role.name)}" /></span>`
        : `<span class="message-avatar" data-tone="host">知</span>`;
    node.innerHTML = `${avatarHtml}<div class="message-content"><div class="message-name">${escape(who === 'user' ? '我' : role?.name || '主持人')}</div><div class="message-bubble-row"><div class="message-body"></div></div></div>`;
    node.querySelector('.message-body').textContent = text;
    messages.append(node);
    scrollToLatest();
    return node;
  }
  async function typeMessage(node, text, token, delay) {
    const body = node.querySelector('.message-body');
    node.dataset.typing = 'true';
    const characters = [...text];
    for (let i = 0; i < characters.length; i += 2) {
      if (token !== generation) throw new Error('Cancelled message');
      body.textContent += characters.slice(i, i + 2).join('');
      scrollToLatest();
      await pause(delay);
    }
    if (token !== generation) throw new Error('Cancelled message');
    node.dataset.typing = 'false';
    return node;
  }
  function typeHost(text, token = generation) {
    if (token !== generation) return Promise.reject(new Error('Cancelled message'));
    return typeMessage(addMessage('host'), text, token, engine.state.config.typingSpeedMs || 38);
  }
  function renderRoles(active = '', thinking = '') {
    $('#roleStrip').innerHTML = roles.map((role) => {
      const isSpeaking = active === role.id;
      const isThinking = !isSpeaking && thinking === role.id;
      const statusText = isSpeaking
        ? '正在发言 ···'
        : isThinking
          ? '思考ing · 后台审核准备中'
          : `当前建议：${escape(role.current_recommendation)} · ${sources.filter((source) => source.stance === role.id).length} 条经验 ⌄`;
      return `<button type="button" class="role-chip ${isSpeaking ? 'is-speaking' : ''} ${isThinking ? 'is-thinking' : ''}" data-role="${role.id}" aria-controls="agentRanking" aria-expanded="${ranking.active === role.id}" aria-label="查看${role.name}参考榜单"><span class="role-avatar role-avatar--kanshan" data-tone="${role.id}"><img src="assets/kanshan-2d.png" alt="${escape(role.name)}" />${isThinking ? '<i class="thinking-badge" aria-hidden="true">思考ing</i>' : ''}</span><span><strong>${role.name}</strong><span class="role-description">${escape(role.reason)}</span><small>${statusText}</small></span></button>`;
    }).join('');
    $('#mentionOptions').innerHTML = roles.map((role) => `<button type="button" data-mention="${role.id}">@${role.name}</button>`).join('');
  }
  function updateFollowUI() {
    $('#followStatus').textContent = following ? '● 跟随讨论' : '○ 已固定阅读';
    $('#togglePin').textContent = following ? '固定阅读' : '取消固定';
    $('#togglePin').setAttribute('aria-pressed', String(!following));
    $('#resumeFollow').hidden = following;
    $('#pendingCitations').hidden = pending === 0;
    $('#pendingCitations').textContent = `新增 ${pending} 条引用 · 跟随最新讨论`;
    $('#citationCount').textContent = pending ? `+${pending}` : String(cited.size);
  }
  function pin() { following = false; updateFollowUI(); }
  function openBoard(automatic = false) {
    if (automatic && manuallyClosed) return;
    if (board.hidden) sourceReturnFocus = document.activeElement;
    board.hidden = false;
    $('#sourceScrim').hidden = false;
    $('#discussionLayout').classList.add('has-sources');
    $('#showSources').setAttribute('aria-expanded', 'true');
    manuallyClosed = false;
  }
  function closeBoard() {
    board.hidden = true;
    $('#sourceScrim').hidden = true;
    $('#discussionLayout').classList.remove('has-sources');
    $('#showSources').setAttribute('aria-expanded', 'false');
    manuallyClosed = true;
    if (sourceReturnFocus?.isConnected) sourceReturnFocus.focus();
  }
  function sourceCard(source) {
    const role = roles.find((item) => item.id === source.stance);
    const injected = engine.state.userProvidedSources?.some((item) => item.id === source.id);
    // Demo records link only to the Zhihu homepage; never present that as an original post.
    const originalUrl = /^https:\/\/([\w-]+\.)?zhihu\.com\/(question\/\d+\/answer\/\d+|p\/\d+)([/?#]|$)/.test(source.sourceUrl || '') ? source.sourceUrl : null;
    return `<article class="source-card" data-source="${escape(source.id)}"><span class="source-kind">参考 ${sources.indexOf(source) + 1} / 原文片段</span><h3>${escape(source.title)}</h3><div class="source-author">${escape(source.author)}<br />${escape(source.sourceLabel)} · 演示数据</div><blockquote><mark>${escape(source.content)}</mark></blockquote><details class="source-context"><summary>查看上下文与提取信息</summary><p>当事人背景：${escape(source.background || '原文未详述')}<br />结果与代价：${escape(source.outcome || '原文未详述')}<br />注：当前为检索原文片段（snippet），不补写未记录的作者经历。</p></details><div class="source-reason"><strong>为什么引用 · 与原文分开保存</strong><p>${escape(source.whyCited || role?.reason || '用于核对当前讨论中的观点。')}</p></div><div class="source-card-footer">${originalUrl ? `<a href="${escape(originalUrl)}" target="_blank" rel="noopener noreferrer">查看原帖 ↗</a>` : '<span>未提供可核对的原帖链接</span>'}<div class="source-card-actions">${roles.length ? `<button type="button" class="inject-source" data-inject-source="${escape(source.id)}" ${injected ? 'disabled' : ''}>${injected ? '✓ 已纳入讨论' : '结合这条继续讨论'}</button>` : ''}<button type="button" class="save-source" data-save="${escape(source.id)}" aria-pressed="${saved.has(source.id)}">${saved.has(source.id) ? '★ 已收藏' : '☆ 收藏'}</button></div></div></article>`;
  }
  function renderSource(profile = null) {
    $('#savedSourceCount').textContent = saved.size;
    document.querySelectorAll('[data-source-tab]').forEach((el) => el.classList.toggle('is-active', el.dataset.sourceTab === sourceTab));
    const allKnownSources = [...sources, ...window.demoData.experiences.filter((e) => !sources.some((s) => s.id === e.id))];
    let list = sourceTab === 'saved' ? allKnownSources.filter((item) => saved.has(item.id)) : profile ? sources.filter((item) => item.stance === profile.id) : currentSource ? [currentSource] : [];
    $('#sourceContent').innerHTML = `${profile ? `<p class="source-profile"><strong>${profile.name}</strong><br />${profile.reason}<br />以下为该阵营的 ${list.length} 条参考经验。</p>` : ''}${list.length ? list.map(sourceCard).join('') : '<div class="source-empty">这里还没有收藏。点击原文卡的「收藏」，留住想回看的经验。</div>'}`;
    $('#sourceTotal').textContent = profile ? `${list.length} 条经验` : '经验片段';
    $('#sourceScroll').scrollTop = 0;
  }
  function showSource(id, manual = true) {
    const source = sources.find((item) => item.id === id);
    if (!source) return;
    currentSource = source;
    sourceTab = 'current';
    if (manual) pin();
    openBoard(!manual);
    renderSource();
  }
  function resumeFollow() {
    following = true;
    pending = 0;
    if (latestSource) showSource(latestSource.id, false);
    updateFollowUI();
  }
  async function publish(role, messageObj, token) {
    const bubbles = Array.isArray(messageObj.bubbles) && messageObj.bubbles.length ? messageObj.bubbles : [messageObj.text];
    const source = messageObj.source;
    const totalLen = bubbles.reduce((sum, item) => sum + [...item].length, 0);
    const maxBubble = engine.state.config.maxBubbleChars || 40;
    const maxTurn = engine.state.config.maxTurnChars || 80;
    if (bubbles.some((b) => [...b].length > maxBubble) || totalLen > maxTurn || bubbles.length > 3 || !source?.content) {
      throw new Error('演示发言或引用资料不完整。');
    }
    if (token !== generation) return;
    latestSource = source;
    cited.add(source.id);
    $('#showSources').hidden = false;
    if (following && !manuallyClosed) showSource(source.id, false);
    else pending += 1;
    updateFollowUI();
    if (!panelIntroduced) {
      panelIntroduced = true;
      // Finish the first layout change before typing so bubble width stays stable.
      await pause(320);
      if (token !== generation) return;
    }
    renderRoles(role.id);
    const stepDelay = (engine.state.config.typingSpeedMs || 38) * 2;
    const multiGap = engine.state.config.multiBubbleGapMs || 240;
    for (let bIdx = 0; bIdx < bubbles.length; bIdx++) {
      if (token !== generation) return;
      if (bIdx > 0) await pause(multiGap);
      if (token !== generation) return;
      const node = addMessage(role.id);
      const citation = document.createElement('button');
      citation.type = 'button';
      citation.className = 'citation-button';
      citation.dataset.citation = source.id;
      citation.textContent = `经验引用 ↗`;
      citation.setAttribute('aria-label', `查看经验 ${sources.indexOf(source) + 1} 的引用原文`);
      node.querySelector('.message-bubble-row').append(citation);
      await typeMessage(node, bubbles[bIdx], token, stepDelay);
    }
    renderRoles();
    scrollToLatest();
  }
  async function takeTurns(participants, token, mode = 'r1', extraText = '') {
    let emitted = 0;
    let lastTurnEndAt = 0;
    for (let i = 0; i < participants.length; i++) {
      if (token !== generation) return;
      const role = participants[i];
      // 04: 后台生成与审核期间显示“思考ing”（放在角色头像/位置，不作为聊天消息）
      renderRoles('', role.id);
      const result = engine.runRoleTurn(role, mode, extraText);
      if (result.status !== 'published') {
        renderRoles();
        continue;
      }
      const simulatedPrepMs = result.message.prepMs || 280;
      await pause(simulatedPrepMs);
      if (token !== generation) return;
      // 内容已通过审核就绪，立即撤下“思考ing”，剩余阅读空隙不伪装成思考
      renderRoles();
      if (emitted > 0 && lastTurnEndAt > 0) {
        const targetGap = engine.state.config.readingGapMs ?? 1100;
        const elapsed = performance.now() - lastTurnEndAt;
        const remainGap = Math.max(0, targetGap - elapsed);
        if (remainGap > 0) await pause(remainGap);
        if (token !== generation) return;
      }
      await publish(role, result.message, token);
      lastTurnEndAt = performance.now();
      emitted += 1;
    }
  }
  // 02 §5：先让所有阵营角色各自独立形成最终判断并通过审核，再依次展示彼此意见（防顺着前一位附和）
  async function presentAllFinalReviews(token, extraText = '') {
    const batch = engine.prepareAllFinalReviews(extraText);
    let emitted = 0;
    let lastTurnEndAt = 0;
    for (let i = 0; i < batch.length; i++) {
      if (token !== generation) return;
      const { role, result } = batch[i];
      renderRoles('', role.id);
      if (result.status !== 'published') {
        renderRoles();
        continue;
      }
      await pause(result.message.prepMs || 240);
      if (token !== generation) return;
      renderRoles();
      if (emitted > 0 && lastTurnEndAt > 0) {
        const targetGap = engine.state.config.readingGapMs ?? 1100;
        const remainGap = Math.max(0, targetGap - (performance.now() - lastTurnEndAt));
        if (remainGap > 0) await pause(remainGap);
        if (token !== generation) return;
      }
      await publish(role, result.message, token);
      lastTurnEndAt = performance.now();
      emitted += 1;
    }
  }
  async function launchFirstRound(token, announce = true) {
    if (announce) {
      await typeHost('已记录你的基本情况，请智囊团开始讨论。', token);
      await pause(360);
      if (token !== generation) return;
    }
    setPhase('discussing', '第 1 轮 · 提出依据');
    await takeTurns(roles, token, 'r1');
    if (token !== generation) return;
    const clash = engine.getClashPlan();
    if (clash && clash.participants.length >= 2) {
      await pause(420);
      if (token !== generation) return;
      setPhase('discussing', '第 2 轮 · 直接交锋');
      await typeHost(clash.hostIntro, token);
      await pause(320);
      if (token !== generation) return;
      await takeTurns(clash.participants, token, 'r2');
    }
    if (token === generation) await askGoal(token);
  }
  async function askIntakeOrLaunch(token) {
    const intake = engine.getNextIntakePrompt();
    if (!intake) {
      await launchFirstRound(token, true);
      return;
    }
    setPhase('intake', `了解基本情况 (${intake.step}/${intake.maxSteps})`);
    await typeHost(intake.text, token);
    answerCard.show(intake.text, intake.choices, 'intake', `了解基本情况 ${intake.step} / ${intake.maxSteps}`);
    scrollToLatest();
  }
  async function askGoal(token) {
    const prompt = engine.getHostGapPrompt();
    if (!prompt) { conclude(); return; }
    setPhase('waiting', '补充客观情况');
    await typeHost(prompt.text, token);
    answerCard.show(prompt.text, prompt.choices, 'goal', '补充一个关键条件');
    scrollToLatest();
  }
  function conclude() {
    setPhase('complete', '讨论结束，可继续追问');
    const summary = engine.buildConclusion();
    const verdictsHtml = Array.isArray(summary.campVerdicts) && summary.campVerdicts.length
      ? `<div class="conclusion-verdicts"><strong>各方基于本阵营经验的最终核对：</strong><ul>${summary.campVerdicts.map((v) => `<li><b>${escape(v.roleName)}（${escape(v.contextVersion)}${v.verified ? ' 已复核' : ' 缺失'}）：</b>${escape(v.rec)}；<em>保留条件：${escape(v.reservation)}</em></li>`).join('')}</ul></div>`
      : '';
    const card = document.createElement('article');
    card.className = 'conclusion-card';
    card.innerHTML = `<span>${escape(summary.badge)}</span><h3>${escape(summary.title)}</h3><p>${escape(summary.summary)}</p>${verdictsHtml}<p><strong>适用条件与分歧：</strong>${escape(summary.conditions)}</p><p>可以点击历史引用核对，也可以 @ 单个角色继续追问。</p>`;
    messages.append(card);
    scrollToLatest();
  }
  async function startDiscussion(text, token) {
    question = text;
    setPhase('preparing', '检索平台经验');
    const prep = document.createElement('div');
    prep.className = 'preparation-card';
    prep.innerHTML = '<strong>正在搜索平台经验并提取建议阵营</strong><p>按针对当前问题的最终建议归组，构建阵营参考榜单。</p>';
    messages.append(prep);
    scrollToLatest();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (token !== generation) return;
    const council = engine.initQuestion(text);
    sources = council.sources;
    roles = council.roles;
    if (!council.matched || !roles.length) {
      prep.innerHTML = '<strong>没有匹配的本地经验</strong><p>当前演示包含 AI 学习路线（3阵营）与职场深造转岗（2阵营）议题。你的问题已保留；可以补充相关问题，或新建讨论试用示例。</p>';
      setPhase('unmatched', '暂无匹配经验');
      return;
    }
    await kanshanStage.playSummonAndDock({
      roles,
      renderFinalStrip: () => renderRoles(),
      pause,
      reducedMotion,
      isCancelled: () => token !== generation,
      onAwaitingStart: () => setPhase('awaiting-start', '智囊团已就位 · 待开启'),
      onStartConfirmed: () => ranking.close(true)
    });
    if (token !== generation) return;
    prep.innerHTML = `<strong>这次形成 ${roles.length} 个建议阵营：${roles.map((role) => role.name).join('、')}</strong><p>已从 ${council.posts.length} 篇经验材料提取建议并完成排榜，智囊团就位，待主持人了解基本前提后开辩。</p>`;
    $('#roleStrip').hidden = false;
    $('#mentionRole').hidden = false;
    setPhase('ready', '角色已就绪');
    await pause(350);
    if (token !== generation) return;
    await askIntakeOrLaunch(token);
  }
  async function continueDiscussion(text, token, everyone = false) {
    document.querySelectorAll('[data-intake], [data-goal], [data-reevaluate]').forEach((button) => { button.disabled = true; });
    if (phase === 'intake') {
      const res = engine.applyIntakeAnswer(text);
      renderRoles();
      if (!res.readyToStart) {
        await askIntakeOrLaunch(token);
      } else {
        await launchFirstRound(token, true);
      }
      return;
    }
    if (phase === 'waiting') {
      goal = text;
      engine.applyUserSupplement(text, false);
      renderRoles();
      await typeHost(['跳过', '不确定'].includes(text) ? '保留该客观情况未知，不默认套用假设。下面请各阵营角色各自独立提交当前判断与保留条件。' : '已结合你的客观情况更新底稿。下面请全体阵营角色各自基于本阵营经验独立复核并提交最终判断。');
      setPhase('discussing', '第 3 轮 · 全员独立复核');
      await presentAllFinalReviews(token, goal);
      if (token === generation) conclude();
      return;
    }
    const mentioned = roles.filter((role) => text.includes(`@${role.name}`));
    if (!everyone && /[@＠]/.test(text) && mentioned.length !== 1) {
      await typeHost('请从「@ 追问角色」选择一个角色，或点击「让全体重新评估」。');
      return;
    }
    setPhase('discussing', everyone ? '全体独立重新评估' : '单角色追问');
    if (everyone) {
      engine.applyUserSupplement(goal || text, true);
      renderRoles();
      await typeHost('按最新条件版本，请全体阵营角色先各自独立形成最终判断并通过审核，再依次展示。');
      await presentAllFinalReviews(token, goal || text);
      if (token === generation) conclude();
      return;
    }
    if (!mentioned.length) {
      goal = text;
      engine.applyUserSupplement(text, false);
      renderRoles();
      await typeHost('已记录补充的客观信息。下面请全体阵营角色基于更新后的条件各自独立复核。');
      await presentAllFinalReviews(token, text);
      if (token === generation) conclude();
      return;
    }
    await typeHost(`已转交 @${mentioned[0].name} 结合本阵营经验单独回应。`);
    await takeTurns(mentioned, token, 'followup', text);
    if (token !== generation) return;
    setPhase('complete', '讨论结束，可继续追问');
    const node = await typeHost('这是单个角色的经验解释，不自动覆盖此前共同结论。若涉及新条件可让全体复核。');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reevaluate-button';
    button.dataset.reevaluate = 'true';
    button.textContent = '让全体重新评估';
    node.querySelector('.message-content').append(button);
    scrollToLatest();
  }
  async function submit(text, everyone = false) {
    if (busy || !text.trim()) return;
    text = text.trim();
    const token = generation;
    answerCard.clear();
    input.value = '';
    $('#welcomeScreen').hidden = true;
    $('#starterQuestions').hidden = true;
    $('#discussionActions').hidden = false;
    chat.hidden = false;
    $('#mentionOptions').hidden = true;
    $('#mentionRole').setAttribute('aria-expanded', 'false');
    addMessage('user', text);
    setBusy(true);
    try {
      if (!roles.length) await startDiscussion(text, token);
      else await continueDiscussion(text, token, everyone);
    } catch (error) {
      if (token === generation) {
        await typeHost('本轮展示未完成。可以重新发送，或开始新讨论。', token).catch(() => {});
        if (token !== generation) return;
        setPhase('error', '本轮未完成');
        console.error(error);
      }
    } finally { if (token === generation) setBusy(false); }
  }
  function reset() {
    answerCard.clear();
    kanshanStage.cancel();
    ranking.close(true);
    generation++;
    const prevConfig = engine?.state?.config || {};
    engine = window.zhituEngine.createRuntime(prevConfig);
    window.dispatchEvent(new CustomEvent('zhitu:runtime-reset'));
    roles = []; sources = []; currentSource = null; latestSource = null;
    goal = ''; question = ''; pending = 0; panelIntroduced = false; following = true; manuallyClosed = false; bottomLocked = true; sourceTab = 'current';
    cited.clear();
    messages.replaceChildren();
    $('#roleStrip').replaceChildren();
    $('#sourceContent').replaceChildren();
    ['#discussionActions', '#roleStrip', '#chatScroll', '#mentionRole', '#mentionOptions', '#showSources', '#jumpLatest', '#sourceBoard', '#sourceScrim'].forEach((id) => { $(id).hidden = true; });
    $('#welcomeScreen').hidden = false;
    $('#starterQuestions').hidden = false;
    $('#discussionLayout').classList.remove('has-sources');
    input.value = '';
    setPhase('idle', '尚未开始');
    setBusy(false);
    updateFollowUI();
    input.focus();
  }
  $('#discussionForm').addEventListener('submit', (event) => { event.preventDefault(); submit(answerCard.value()); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit(answerCard.value()); }
  });
  $('#newDiscussion').addEventListener('click', reset);
  $('#showSources').addEventListener('click', () => { openBoard(); if (!currentSource && latestSource) currentSource = latestSource; renderSource(); });
  $('#closeSources').addEventListener('click', closeBoard);
  $('#sourceScrim').addEventListener('click', closeBoard);
  $('#togglePin').addEventListener('click', () => following ? pin() : resumeFollow());
  $('#pendingCitations').addEventListener('click', resumeFollow);
  $('#resumeFollow').addEventListener('click', resumeFollow);
  $('#mentionRole').addEventListener('click', () => { $('#mentionOptions').hidden = !$('#mentionOptions').hidden; $('#mentionRole').setAttribute('aria-expanded', String(!$('#mentionOptions').hidden)); });
  ['wheel', 'touchmove', 'pointerdown'].forEach((type) => $('#sourceScroll').addEventListener(type, pin, { passive: true }));
  $('#sourceScroll').addEventListener('keydown', (event) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) pin(); });
  $('#sourceScroll').addEventListener('toggle', pin, true);
  home.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.demoQuestion) { input.value = button.dataset.demoQuestion; input.focus(); }
    if (button.dataset.citation) showSource(button.dataset.citation);
    if (button.dataset.reevaluate) submit('让全体重新评估', true);
    if (button.dataset.role) {
      const role = roles.find((item) => item.id === button.dataset.role);
      ranking.toggle(role, sources.filter((source) => source.stance === role.id));
    }
    if (button.dataset.mention) {
      const role = roles.find((item) => item.id === button.dataset.mention);
      input.value = `@${role.name} ${input.value.replace(/^@\S+\s*/, '')}`;
      $('#mentionOptions').hidden = true;
      $('#mentionRole').setAttribute('aria-expanded', 'false');
      input.focus();
    }
    if (button.dataset.sourceTab) { sourceTab = button.dataset.sourceTab; if (sourceTab === 'saved') pin(); renderSource(); }
    if (button.dataset.injectSource) {
      const src = sources.find((item) => item.id === button.dataset.injectSource);
      if (src && engine.injectUserSource(src)) {
        renderSource();
        if (!busy) submit(`请结合「${src.title}」这条经验继续讨论`);
      }
    }
    if (button.dataset.save) {
      const id = button.dataset.save;
      saved.has(id) ? saved.delete(id) : saved.add(id);
      try { localStorage.setItem('zhitu-discussion-saved', JSON.stringify([...saved])); } catch { /* Optional persistence. */ }
      button.textContent = saved.has(id) ? '★ 已收藏' : '☆ 收藏';
      button.setAttribute('aria-pressed', String(saved.has(id)));
      $('#savedSourceCount').textContent = saved.size;
      if (sourceTab === 'saved') renderSource();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && ranking.active) ranking.close();
    else if (event.key === 'Escape' && !board.hidden) closeBoard();

  });
  updateFollowUI();
})();
