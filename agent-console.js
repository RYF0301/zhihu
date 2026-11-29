// 左下角多 Agent 可视化后台（协同拓扑 · 03 权限边界 · 02/04 审核重生成 · 实时调参）
(function () {
  'use strict';

  const trigger = document.getElementById('agentConsoleTrigger');
  const drawer = document.getElementById('agentConsoleDrawer');
  const scrim = document.getElementById('agentConsoleScrim');
  const liveDot = document.getElementById('acLiveDot');
  const triggerSub = document.getElementById('acTriggerSub');
  const triggerBadge = document.getElementById('acTriggerBadge');
  if (!trigger || !drawer) return;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let activeTab = 'topology';
  let inspectTarget = 'role';
  let isOpen = false;

  function getRuntime() {
    return typeof window.zhituActiveRuntime === 'function' ? window.zhituActiveRuntime() : null;
  }

  function updateTriggerSummary() {
    const rt = getRuntime();
    if (!rt || !rt.state.council?.matched) {
      liveDot?.classList.remove('is-busy');
      if (triggerSub) triggerSub.textContent = '待命 · 权限与审核监控';
      if (triggerBadge) triggerBadge.textContent = '0';
      return;
    }
    const st = rt.state;
    const rejected = st.auditLogs.filter((l) => !l.passed).length;
    const totalEvents = st.auditLogs.length + st.hostLogs.length;
    liveDot?.classList.toggle('is-busy', st.activeAgent !== 'idle');
    if (triggerSub) {
      triggerSub.textContent = `R${st.round} · 过审 ${st.publishedMessages.length} · 拦截 ${rejected}`;
    }
    if (triggerBadge) triggerBadge.textContent = String(totalEvents);
  }

  function renderTopologyTab(st) {
    const spec = st.hostPromptSpec || window.zhituEngine?.HOST_SYSTEM_PROMPT || {};
    const hostPromptCard = `
      <div class="ac-card">
        <h3><span>主持 Agent 系统 Prompt 控制约束 (${esc(spec.version || 'v2.0')})</span><span class="ac-tag ac-tag--pass">前置 ≤${spec.maxIntakeQuestions || 2} 问 · 禁抛方向选择</span></h3>
        <pre class="ac-code">${esc(spec.systemInstruction || '')}</pre>
        ${st.factTranslations?.length ? st.factTranslations.map((t) => `
          <div class="ac-log-item is-passed" style="margin-top:8px">
            <div><span class="ac-tag ac-tag--info">R${t.round} 矛盾转译已生效</span> <b>核心矛盾：</b>${esc(t.conflictPoint)}</div>
            <div class="ac-kv" style="color:#c53b27">${esc(t.forbiddenDirectChoice)}</div>
            <div class="ac-kv" style="color:#0f8a58"><b>✓ 转译客观提问：</b>“${esc(t.text)}”</div>
          </div>
        `).join('') : ''}
      </div>
    `;
    if (!st.council?.matched) {
      return `${hostPromptCard}<div class="ac-card"><h3>等待讨论启动</h3><p class="ac-kv">在主页发起讨论后，这里将实时追踪<b>辩论前客观摸底 (≤2问) → 「请智囊团开始讨论」 → 矛盾转译提问 → 阶段结论</b>的完整链路。</p></div>`;
    }
    const act = st.activeAgent || 'idle';
    const ses = st.council.session;
    const draft = st.sharedDraft || {};
    const rejectedCount = st.auditLogs.filter((l) => !l.passed).length;
    return `
      ${hostPromptCard}
      <div class="ac-card">
        <h3><span>多 Agent 实时调度链路</span><span class="ac-tag ac-tag--info">前置摸底 ${st.intakeAskedCount}/${spec.maxIntakeQuestions || 2} · 条件 v${ses.context_version} · 第 ${st.round}/${st.config.maxRounds} 轮</span></h3>
        <div class="ac-pipeline">
          <div class="ac-node ${act === 'host' ? 'is-active' : ''}"><strong>主持 Agent</strong>节奏 · 缺口提问 · 总结</div>
          <span class="ac-arrow">→</span>
          <div class="ac-node ${act.startsWith('role:') ? 'is-active' : ''}"><strong>角色 Agent (${st.council.roles.length})</strong>本阵营举证 · 独立复核</div>
          <span class="ac-arrow">→</span>
          <div class="ac-node ${act === 'auditor' ? 'is-active' : ''}"><strong>审核 Agent</strong>10项检测 · 拦截 ${rejectedCount} 次</div>
          <span class="ac-arrow">→</span>
          <div class="ac-node ${st.publishedMessages.length ? 'is-active' : ''}"><strong>前台群聊流</strong>已发 ${st.publishedMessages.length} 条合格消息</div>
        </div>
      </div>
      <div class="ac-grid-2">
        <div class="ac-card">
          <h3>主持人共享底稿 (Shared Draft)</h3>
          <p class="ac-kv"><b>原问题：</b>${esc(draft.question)}</p>
          <p class="ac-kv"><b>已知条件：</b>${draft.knownConditions?.length ? draft.knownConditions.map((c) => `<span class="ac-tag ac-tag--pass">${esc(c)}</span>`).join('') : '暂无补充'}</p>
          <p class="ac-kv"><b>待确认缺口：</b>${draft.unknownConditions?.length ? esc(draft.unknownConditions.join('；')) : '核心条件已齐备'}</p>
          <p class="ac-kv"><b>角色上报缺口提示：</b>${draft.gapHintsFromRoles?.length ? esc(draft.gapHintsFromRoles.join(' / ')) : '暂无'}</p>
          <p class="ac-kv"><b>用户主动纳入原文：</b>${st.userProvidedSources?.length ? st.userProvidedSources.map((s) => esc(s.title)).join('；') : '未主动指定（收藏不自动纳入）'}</p>
        </div>
        <div class="ac-card">
          <h3>阵营角色状态与立场演进</h3>
          ${st.council.roles.map((r) => `
            <div class="ac-log-item">
              <strong>${esc(r.name)}</strong> <span class="ac-tag ac-tag--info">v${r.context_version}</span>
              <div class="ac-kv">初始建议：${esc(r.initial_recommendation)} → <b>当前：${esc(r.current_recommendation)}</b></div>
              ${r.shift_note ? `<div class="ac-kv" style="color:#0f8a58">依据变化说明：${esc(r.shift_note)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
      <div class="ac-card">
        <h3>主持人调度日志 (${st.hostLogs.length})</h3>
        ${st.hostLogs.slice().reverse().map((h) => `<div class="ac-kv">· <b>[第 ${h.round} 轮]</b> ${esc(h.action)}</div>`).join('')}
      </div>
    `;
  }

  function renderPermissionsTab(rt, st) {
    const roles = st.council?.roles || [];
    const roleBtnList = roles.length
      ? roles.map((r) => `<button type="button" class="ac-actor-btn ${inspectTarget === `role:${r.id}` ? 'is-selected' : ''}" data-ac-actor="role:${esc(r.id)}">角色 · ${esc(r.name)}</button>`).join('')
      : `<button type="button" class="ac-actor-btn ${inspectTarget === 'role' ? 'is-selected' : ''}" data-ac-actor="role">角色 Agent</button>`;
    const targetType = inspectTarget.startsWith('role:') ? 'role' : inspectTarget;
    const targetRoleId = inspectTarget.startsWith('role:') ? inspectTarget.split(':')[1] : roles[0]?.id;
    const lastAudit = st.auditLogs[st.auditLogs.length - 1];
    const packet = rt.buildReadPacket(targetType, targetRoleId, lastAudit ? { roleName: lastAudit.roleName, attempt: lastAudit.attempt, bubbles: lastAudit.bubbles, sourceId: '按当前候选绑定' } : null);

    return `
      <div class="ac-card">
        <h3><span>03 最小读取包与上下文隔离检查器</span><span class="ac-tag ac-tag--lock">按需最小加载</span></h3>
        <div class="ac-actor-switch">
          ${roleBtnList}
          <button type="button" class="ac-actor-btn ${inspectTarget === 'host' ? 'is-selected' : ''}" data-ac-actor="host">主持 Agent</button>
          <button type="button" class="ac-actor-btn ${inspectTarget === 'auditor' ? 'is-selected' : ''}" data-ac-actor="auditor">审核 Agent</button>
        </div>
        <div class="ac-grid-2">
          <div>
            <div class="ac-kv"><span class="ac-tag ac-tag--pass">✓ 允许并按需加载</span> <b>${esc(packet.actor || targetType)}</b></div>
            <pre class="ac-code">${esc(JSON.stringify(packet.allowed, null, 2))}</pre>
          </div>
          <div>
            <div class="ac-kv"><span class="ac-tag ac-tag--fail">🔒 物理隔离禁止读取</span> <b>防串谋 / 防上下文污染</b></div>
            ${(packet.blocked || []).map((b) => `<div class="ac-log-item is-rejected">🔒 ${esc(b)}</div>`).join('')}
          </div>
        </div>
      </div>
      <div class="ac-card">
        <h3>实时上下文读取审计流 (${st.accessLogs.length})</h3>
        ${st.accessLogs.length ? st.accessLogs.slice().reverse().slice(0, 12).map((log) => `
          <div class="ac-kv">· <span class="ac-tag ac-tag--info">R${log.round}</span> <b>${esc(log.actor)}</b>：${esc(log.summary)} <small style="color:#8595a6">[加载字段: ${esc(log.loadedKeys.join(', '))} | 拦截隔离 ${log.blockedCount} 类]</small></div>
        `).join('') : '<p class="ac-kv">发起讨论后自动记录每次 Agent 读取边界校验。</p>'}
      </div>
    `;
  }

  function renderAuditTab(st) {
    const logs = st.auditLogs || [];
    const rejected = logs.filter((l) => !l.passed).length;
    const passed = logs.filter((l) => l.passed).length;
    return `
      <div class="ac-card">
        <h3>
          <span>02/04 发布前后台审核流水线（前台仅展示过审定稿）</span>
          <span><span class="ac-tag ac-tag--pass">放行 ${passed}</span><span class="ac-tag ac-tag--fail">退回重生成 ${rejected}</span></span>
        </h3>
        <p class="ac-kv">硬性指标：单气泡 ≤ <b>${st.config.maxBubbleChars}</b> 字 · 单次发言总计 ≤ <b>${st.config.maxTurnChars}</b> 字 · 最多 <b>${st.config.maxTurnBubbles || 3}</b> 条 · 禁止角色盘问用户 / 冒充经历 / 无依据倒戈。</p>
      </div>
      ${logs.length ? logs.slice().reverse().map((item) => `
        <div class="ac-log-item ${item.passed ? 'is-passed' : 'is-rejected'}">
          <div>
            <span class="ac-tag ${item.passed ? 'ac-tag--pass' : 'ac-tag--fail'}">${item.passed ? '✓ 审核通过并进入打字队列' : '✕ 拦截退回重生成'}</span>
            <b>${esc(item.roleName)}</b> · 第 ${item.round} 轮 · 候选第 ${item.attempt} 稿
            ${item.stats ? `<small style="color:#7c8da0">（${item.stats.bubbleCount} 条 | 单条最长 ${item.stats.maxSingle} 字 | 总计 ${item.stats.totalChars} 字）</small>` : ''}
          </div>
          <div class="ac-kv" style="margin-top:6px"><b>候选草稿：</b>“${esc(item.draftText)}”</div>
          ${!item.passed && item.issues?.length ? item.issues.map((iss) => `
            <div class="ac-kv" style="color:#c53b27">↳ <b>[${esc(iss.rule)}]</b> ${esc(iss.detail)} → <i>退回要求：${esc(iss.fix)}</i></div>
          `).join('') : ''}
        </div>
      `).join('') : '<div class="ac-card"><p class="ac-kv">暂无候选审核记录。可发起讨论，或点击右上角「演练违规草稿拦截」立即体验审核 Agent 拦截链路。</p></div>'}
    `;
  }

  function renderTuningTab(st) {
    const cfg = st.config;
    const ruleNames = {
      expression: '04 语言表达与字数双控（单条/总长/套话）',
      dutyScope: '02 职责边界（禁止角色直接盘问用户）',
      sourceAccuracy: '02 来源准确（必须绑定可核对原文片段）',
      boundary: '02/04 经验边界（禁止把他人经历冒充亲身经历）',
      noAssumption: '02 用户条件（禁止把未提供信息当既定事实）',
      increment: '02 信息增量（拦截重复观点）'
    };
    return `
      <div class="ac-grid-2">
        <div class="ac-card">
          <h3>04 发言长度与输出节奏参数</h3>
          <div class="ac-control-row">
            <span>单条气泡上限：<b><span id="valMaxBubble">${cfg.maxBubbleChars}</span> 字</b></span>
            <input type="range" min="28" max="60" step="2" value="${cfg.maxBubbleChars}" data-cfg-num="maxBubbleChars" />
          </div>
          <div class="ac-control-row">
            <span>单次发言总字数：<b><span id="valMaxTurn">${cfg.maxTurnChars}</span> 字</b></span>
            <input type="range" min="50" max="120" step="5" value="${cfg.maxTurnChars}" data-cfg-num="maxTurnChars" />
          </div>
          <div class="ac-control-row">
            <span>角色间目标阅读空隙：<b><span id="valReadGap">${cfg.readingGapMs}</span> ms</b></span>
            <input type="range" min="400" max="2200" step="100" value="${cfg.readingGapMs}" data-cfg-num="readingGapMs" />
          </div>
          <div class="ac-control-row">
            <span>打字输出速度（每2字）：<b><span id="valTypeSpeed">${cfg.typingSpeedMs}</span> ms</b></span>
            <input type="range" min="16" max="80" step="4" value="${cfg.typingSpeedMs}" data-cfg-num="typingSpeedMs" />
          </div>
          <p class="ac-kv" style="margin-top:8px;font-size:11px;color:#7b8b9e">注：下一角色后台生成与审核等待自动计入阅读空隙，准备就绪后撤下“思考ing”，仅补足剩余空隙。</p>
        </div>
        <div class="ac-card">
          <h3>02 审核 Agent 检测项开关</h3>
          ${Object.entries(ruleNames).map(([key, label]) => `
            <label class="ac-control-row" style="cursor:pointer">
              <span>${esc(label)}</span>
              <input type="checkbox" data-cfg-rule="${key}" ${cfg.rules[key] ? 'checked' : ''} />
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderDrawer() {
    updateTriggerSummary();
    if (!isOpen) return;
    const rt = getRuntime();
    if (!rt) return;
    const st = rt.state;
    const rejected = st.auditLogs.filter((l) => !l.passed).length;
    let bodyHtml = '';
    if (activeTab === 'topology') bodyHtml = renderTopologyTab(st);
    else if (activeTab === 'permissions') bodyHtml = renderPermissionsTab(rt, st);
    else if (activeTab === 'audit') bodyHtml = renderAuditTab(st);
    else bodyHtml = renderTuningTab(st);

    drawer.innerHTML = `
      <header class="ac-header">
        <div class="ac-title-wrap">
          <span>MULTI-AGENT BACKEND CONSOLE · 01-04 RULES</span>
          <h2 id="acDrawerTitle">多 Agent 协同、权限隔离与审核后台</h2>
        </div>
        <div class="ac-header-actions">
          <button type="button" class="ac-probe-btn" data-ac-action="probe">⚡ 演练违规草稿拦截</button>
          <button type="button" class="ac-close-btn" data-ac-action="close" aria-label="关闭多 Agent 后台">×</button>
        </div>
      </header>
      <nav class="ac-tabs" aria-label="后台监控视图">
        <button type="button" class="ac-tab ${activeTab === 'topology' ? 'is-active' : ''}" data-ac-tab="topology">协同拓扑与底稿</button>
        <button type="button" class="ac-tab ${activeTab === 'permissions' ? 'is-active' : ''}" data-ac-tab="permissions">03 读取权限隔离 (${st.accessLogs.length})</button>
        <button type="button" class="ac-tab ${activeTab === 'audit' ? 'is-active' : ''}" data-ac-tab="audit">02/04 审核重生成 (拦截 ${rejected})</button>
        <button type="button" class="ac-tab ${activeTab === 'tuning' ? 'is-active' : ''}" data-ac-tab="tuning">04 节奏与规则调参</button>
      </nav>
      <div class="ac-body">${bodyHtml}</div>
    `;
  }

  function setConsoleOpen(next) {
    isOpen = next;
    drawer.hidden = !next;
    if (scrim) scrim.hidden = !next;
    trigger.setAttribute('aria-expanded', String(next));
    if (next) renderDrawer();
  }

  trigger.addEventListener('click', () => setConsoleOpen(!isOpen));
  scrim?.addEventListener('click', () => setConsoleOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen) setConsoleOpen(false); });

  drawer.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.acAction === 'close') setConsoleOpen(false);
    if (btn.dataset.acAction === 'probe') {
      const rt = getRuntime();
      if (rt) { activeTab = 'audit'; rt.simulateAuditProbe(); renderDrawer(); }
    }
    if (btn.dataset.acTab) { activeTab = btn.dataset.acTab; renderDrawer(); }
    if (btn.dataset.acActor) { inspectTarget = btn.dataset.acActor; renderDrawer(); }
  });

  drawer.addEventListener('input', (e) => {
    const rt = getRuntime();
    if (!rt) return;
    const el = e.target;
    if (el.dataset.cfgNum) {
      rt.state.config[el.dataset.cfgNum] = Number(el.value);
      renderDrawer();
    }
    if (el.dataset.cfgRule) {
      rt.state.config.rules[el.dataset.cfgRule] = el.checked;
    }
  });

  if (window.zhituEngine?.subscribe) window.zhituEngine.subscribe(() => renderDrawer());
  window.addEventListener('zhitu:runtime-reset', () => renderDrawer());
  updateTriggerSummary();
})();
