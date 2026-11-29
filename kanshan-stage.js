// 顶部 Agent 框：代码条字符重绘二维刘看山（滑过局部散开） + 四向 3D 由近到远高速代码条飞入（无引导线）
(function () {
  'use strict';

  const CODE_SNIPPETS = [
    { tone: 'tone-dark',  html: '<em>const</em> exp = extract(post_01)' },
    { tone: 'tone-blue',  html: 'camp.group(stance) =&gt; role' },
    { tone: 'tone-plain', html: 'rank.sort(upvotes, rel_score)' },
    { tone: 'tone-dark',  html: '<em>audit</em>.verify(quote_p1) == OK' },
    { tone: 'tone-blue',  html: 'role.spawn(camp_id, ctx_v1)' },
    { tone: 'tone-plain', html: '0x7A :: retrieve_zhihu(top20)' },
    { tone: 'tone-dark',  html: '<em>host</em>.dispatch(round_1, gap)' },
    { tone: 'tone-blue',  html: 'evidence.bind(post_id, ref)' }
  ];

  // 将 54x42 字符矩阵切分为紧凑的微代码条（每段 2~3 个字符），静态拼合完整刘看山，滑过时按代码小段局部散开
  function buildAsciiTokens() {
    const rows = window.KANSHAN_ASCII || [];
    const tokens = [];
    const h = rows.length || 42;
    const w = rows[0]?.length || 54;
    for (let y = 0; y < h; y++) {
      const line = rows[y];
      let x = 0;
      while (x < w) {
        if (line[x] === ' ') { x += 1; continue; }
        let span = 1;
        while (span < 2 && x + span < w && line[x + span] !== ' ') span += 1;
        const text = line.slice(x, x + span);
        const lead = text[0];
        const tier = '@MNDH'.includes(lead) ? 0 : 'YSO+/'.includes(lead) ? 1 : 2;
        tokens.push({
          gx: (x + span * 0.5) / w - 0.5,
          gy: (y + 0.5) / h - 0.5,
          colX: x / w - 0.5,
          text,
          tier,
          ox: 0, oy: 0, vx: 0, vy: 0
        });
        x += span;
      }
    }
    return { tokens, cols: w, rows: h };
  }

  function createKanshanStage(stripEl) {
    let rafId = 0;
    let activeRunId = 0;
    let pendingStartResolve = null;

    function stopLoop() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }

    function cancel() {
      activeRunId += 1;
      stopLoop();
      if (pendingStartResolve) {
        const res = pendingStartResolve;
        pendingStartResolve = null;
        res(false);
      }
      stripEl.classList.remove('is-stage-expanded');
      stripEl.style.height = '';
      stripEl.style.minHeight = '';
    }

    function mountStageDOM() {
      stripEl.hidden = false;
      stripEl.classList.add('is-stage-expanded');
      stripEl.innerHTML = `
        <div class="kanshan-summon-stage" id="kanshanSummonStage">
          <div class="kanshan-code-scene" aria-hidden="true">
            <div class="kanshan-code-room" id="kanshanCodeRoom"></div>
          </div>
          <div class="kanshan-code-fog" aria-hidden="true"></div>
          <canvas class="kanshan-ascii-canvas" id="kanshanAsciiCanvas"></canvas>
          <div class="kanshan-lineup-layer" id="kanshanLineupLayer"></div>
          <div class="kanshan-center-status" id="kanshanCenterStatus">
            <span id="kanshanStageText">正在搜索平台经验</span>
            <span class="kanshan-inline-spinner" id="kanshanSpinner" aria-hidden="true"></span>
          </div>
          <button type="button" class="kanshan-start-btn" id="kanshanStartDebateBtn">开始讨论</button>
        </div>
      `;
      return {
        stage: stripEl.querySelector('#kanshanSummonStage'),
        codeRoom: stripEl.querySelector('#kanshanCodeRoom'),
        asciiCanvas: stripEl.querySelector('#kanshanAsciiCanvas'),
        lineup: stripEl.querySelector('#kanshanLineupLayer'),
        statusBox: stripEl.querySelector('#kanshanCenterStatus'),
        statusText: stripEl.querySelector('#kanshanStageText'),
        startBtn: stripEl.querySelector('#kanshanStartDebateBtn')
      };
    }

    function startCodeStage(stageEl, codeRoom, asciiCanvas) {
      const ctx = asciiCanvas.getContext('2d');
      const { tokens, cols, rows } = buildAsciiTokens();
      const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, lastTs: 0 };

      asciiCanvas.addEventListener('pointermove', (e) => {
        const rect = asciiCanvas.getBoundingClientRect();
        const nx = e.clientX - rect.left;
        const ny = e.clientY - rect.top;
        if (pointer.active) {
          pointer.vx = nx - pointer.x;
          pointer.vy = ny - pointer.y;
        }
        pointer.x = nx;
        pointer.y = ny;
        pointer.active = true;
        pointer.lastTs = performance.now();
      });
      asciiCanvas.addEventListener('pointerleave', () => { pointer.active = false; });

      // 左右两侧平行水平飞入轨道（无透视变形，分层错峰从左→中、从右→中快速飞入并渐隐）
      const tracks = [
        { side: 'left',  yRatio: 0.22, item: null, wait: 0.00 },
        { side: 'right', yRatio: 0.34, item: null, wait: 0.22 },
        { side: 'left',  yRatio: 0.66, item: null, wait: 0.44 },
        { side: 'right', yRatio: 0.78, item: null, wait: 0.66 },
        { side: 'left',  yRatio: 0.44, item: null, wait: 0.88 },
        { side: 'right', yRatio: 0.56, item: null, wait: 1.10 }
      ];
      let snippetIdx = 0;
      let globalGap = 0;

      function spawnStrip(track, w, h) {
        const snip = CODE_SNIPPETS[snippetIdx % CODE_SNIPPETS.length];
        snippetIdx += 1;
        const el = document.createElement('div');
        el.className = 'kanshan-code-strip';
        el.innerHTML = snip.html;
        codeRoom.appendChild(el);
        track.item = { el, progress: 0 };
        renderStrip(track, w, h);
      }

      function renderStrip(track, w, h) {
        const it = track.item;
        if (!it) return;
        const p = it.progress;
        const y = h * track.yRatio;
        const halfW = w * 0.5;
        // 从左右边缘外侧平行高速飞向中心刘看山轮廓处渐隐
        const startOffset = halfW + 10;
        const endOffset = 72;
        const curOffset = startOffset + (endOffset - startOffset) * p;
        const x = track.side === 'left' ? halfW - curOffset : halfW + curOffset;
        const shiftX = track.side === 'left' ? '-100%' : '0%';
        const fadeIn = Math.min(1, p / 0.14);
        const fadeOut = p < 0.56 ? 1 : Math.pow(Math.max(0, 1 - (p - 0.56) / 0.44), 1.6);
        it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${shiftX}, -50%)`;
        it.el.style.opacity = (fadeIn * fadeOut * 0.88).toFixed(3);
      }

      let prevNow = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.04, Math.max(0.004, (now - prevNow) / 1000));
        prevNow = now;
        const w = asciiCanvas.clientWidth;
        const h = asciiCanvas.clientHeight;
        if (w > 0 && h > 0) {
          const dpr = window.devicePixelRatio || 1;
          if (asciiCanvas.width !== w * dpr || asciiCanvas.height !== h * dpr) {
            asciiCanvas.width = w * dpr;
            asciiCanvas.height = h * dpr;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const halfW = w / 2;
          const halfH = h / 2;

          // 1. 左右两侧平行水平高速飞入推进
          globalGap -= dt;
          const fastRate = 0.76;
          let activeCount = 0;
          tracks.forEach((tr) => { if (tr.item) activeCount += 1; });
          tracks.forEach((tr) => {
            if (tr.item) {
              tr.item.progress += fastRate * dt;
              if (tr.item.progress >= 1) {
                tr.item.el.remove();
                tr.item = null;
                tr.wait = 0.35 + Math.random() * 0.45;
              } else {
                renderStrip(tr, w, h);
              }
            } else {
              tr.wait -= dt;
              if (activeCount < 4 && tr.wait <= 0 && globalGap <= 0) {
                spawnStrip(tr, w, h);
                activeCount += 1;
                globalGap = 0.24;
              }
            }
          });

          // 2. 绘制代码字符二维刘看山（轻微上下呼吸，鼠标滑过处代码局部散开并弹性归位）
          const t = now * 0.001;
          const cx = halfW;
          const cy = halfH + Math.sin(t * 1.8) * 3.5;
          const figH = Math.min(284, h * 0.80);
          const charH = figH / rows;
          const charW = charH * 0.58;
          const figW = charW * cols;
          const fontSize = Math.max(7.5, charH * 0.96);

          ctx.font = `700 ${fontSize.toFixed(1)}px "JetBrains Mono", Consolas, "Courier New", monospace`;
          ctx.textBaseline = 'middle';

          const pointerFresh = pointer.active && (now - pointer.lastTs < 130);
          const scatterR = 38;

          for (let i = 0; i < tokens.length; i++) {
            const tk = tokens[i];
            const hx = cx + tk.colX * figW;
            const hy = cy + tk.gy * figH;
            const px = hx + tk.ox;
            const py = hy + tk.oy;

            if (pointerFresh) {
              const mdx = px - pointer.x;
              const mdy = py - pointer.y;
              const md = Math.hypot(mdx, mdy);
              if (md < scatterR && md > 0.1) {
                const falloff = Math.pow(1 - md / scatterR, 1.35);
                const push = 680 * falloff * dt;
                // 横向代码条散开幅度略大于纵向，强化“代码条被打散”的机械灵动感
                tk.vx += ((mdx / md) * push * 1.35) + pointer.vx * 2.8 * falloff;
                tk.vy += ((mdy / md) * push * 0.85) + pointer.vy * 2.2 * falloff;
              }
            }

            tk.vx += (-tk.ox * 15.0) * dt;
            tk.vy += (-tk.oy * 15.0) * dt;
            tk.vx *= Math.pow(0.035, dt);
            tk.vy *= Math.pow(0.035, dt);
            tk.ox += tk.vx * dt * 8.2;
            tk.oy += tk.vy * dt * 8.2;

            const disp = Math.min(1, Math.hypot(tk.ox, tk.oy) / 34);
            if (tk.tier === 0) {
              ctx.fillStyle = disp > 0.25 ? `rgba(23, 114, 246, ${(0.92 - disp * 0.25).toFixed(2)})` : '#14181f';
            } else if (tk.tier === 1) {
              ctx.fillStyle = disp > 0.25 ? '#2878e8' : '#2d3948';
            } else {
              ctx.fillStyle = `rgba(76, 92, 112, ${(0.86 - disp * 0.35).toFixed(2)})`;
            }
            ctx.fillText(tk.text, px, py);
          }
          pointer.vx *= 0.5;
          pointer.vy *= 0.5;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    async function playSummonAndDock({ roles, renderFinalStrip, pause, reducedMotion, isCancelled, onAwaitingStart, onStartConfirmed }) {
      const runId = ++activeRunId;
      const aborted = () => runId !== activeRunId || isCancelled();
      if (reducedMotion || !roles.length) {
        stripEl.classList.remove('is-stage-expanded');
        renderFinalStrip();
        stripEl.hidden = !roles.length;
        return;
      }

      const ui = mountStageDOM();
      startCodeStage(ui.stage, ui.codeRoom, ui.asciiCanvas);

      // 阶段 1a + 1b：正中央纯文字 + 加载圈（共 5.6s >= 5s）
      ui.statusText.textContent = '正在搜索平台经验';
      await pause(2800);
      if (aborted()) return stopLoop();

      ui.statusText.textContent = '正在组建智囊团';
      await pause(2800);
      if (aborted()) return stopLoop();

      // 阶段 2a：代码刘看山消散，生成的二维刘看山角色从中心依次飞出（左→右就位）
      ui.asciiCanvas.classList.add('is-vanishing');
      ui.statusBox.style.opacity = '0';
      ui.codeRoom.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' });
      setTimeout(() => { if (runId === activeRunId) stopLoop(); }, 280);

      const count = roles.length;
      const stageRect = stripEl.getBoundingClientRect();
      const spanRatio = count === 1 ? 0 : count === 2 ? 0.36 : count === 3 ? 0.56 : 0.68;
      const actors = roles.map((role, idx) => {
        const ratio = count === 1 ? 0.5 : 0.5 - spanRatio / 2 + (spanRatio * idx) / (count - 1);
        const targetX = (ratio - 0.5) * stageRect.width;
        const actor = document.createElement('button');
        actor.type = 'button';
        actor.disabled = true;
        actor.className = 'kanshan-spawn-actor';
        actor.dataset.roleActor = role.id;
        actor.dataset.role = role.id;
        actor.dataset.motionState = 'idle';
        actor.setAttribute('aria-controls', 'agentRanking');
        actor.setAttribute('aria-expanded', 'false');
        actor.setAttribute('aria-label', `查看${role.name}的主张观点与经验榜单`);
        actor.addEventListener('pointerenter', () => { actor.dataset.motionState = 'hover'; });
        actor.addEventListener('pointerleave', () => { actor.dataset.motionState = 'idle'; });
        actor.innerHTML = `<img src="assets/kanshan-2d.png" alt="${role.name}" /><span class="kanshan-spawn-tag">${role.name}</span>`;
        ui.lineup.appendChild(actor);
        actor.dataset.tx = String(targetX);
        return actor;
      });

      for (let i = 0; i < actors.length; i++) {
        if (aborted()) return;
        const actor = actors[i];
        const tx = Number(actor.dataset.tx);
        actor.animate([
          { transform: 'translate(-50%, -50%) scale(0.18)', opacity: 0 },
          { transform: `translate(calc(-50% + ${tx.toFixed(1)}px), -54%) scale(1.06)`, opacity: 1, offset: 0.76 },
          { transform: `translate(calc(-50% + ${tx.toFixed(1)}px), -50%) scale(1)`, opacity: 1 }
        ], { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
        await pause(140);
      }
      await pause(240);
      if (aborted()) return;

      // 阶段 2b：就位后先显示“经验智囊团已生成”，随后渐显 <开始讨论> 按钮，点击后才触发缩框归位
      ui.statusBox.classList.add('is-generated');
      ui.statusText.textContent = '经验智囊团已生成';
      ui.statusBox.style.opacity = '1';
      await pause(800);
      if (aborted()) return;

      ui.startBtn.classList.add('is-visible');
      ui.statusText.textContent = '点击看山agent查看经验榜单';
      actors.forEach((actor) => { actor.disabled = false; });
      if (onAwaitingStart) onAwaitingStart();

      const confirmed = await new Promise((resolve) => {
        pendingStartResolve = resolve;
        ui.startBtn.addEventListener('click', () => {
          if (pendingStartResolve === resolve) pendingStartResolve = null;
          resolve(true);
        }, { once: true });
      });
      if (!confirmed || aborted()) return;
      if (onStartConfirmed) onStartConfirmed();
      actors.forEach((actor) => { actor.disabled = true; });

      ui.startBtn.classList.remove('is-visible');
      ui.statusBox.style.opacity = '0';

      // 阶段 2c：外框缩回当前高度，各刘看山形象同步缩小归入对应面板
      const fromRects = actors.map((el) => el.querySelector('img').getBoundingClientRect());
      const startHeight = stripEl.getBoundingClientRect().height;
      stripEl.classList.remove('is-stage-expanded');
      renderFinalStrip();
      const endHeight = stripEl.getBoundingClientRect().height;
      const avatarEls = roles.map((r) => stripEl.querySelector(`[data-role="${r.id}"] .role-avatar`));
      const toRects = avatarEls.map((el) => el?.getBoundingClientRect());

      const flyers = roles.map((role, i) => {
        const f = fromRects[i];
        const t = toRects[i];
        if (!f || !t) return null;
        if (avatarEls[i]) avatarEls[i].style.opacity = '0';
        const ghost = document.createElement('img');
        ghost.src = 'assets/kanshan-2d.png';
        ghost.style.cssText = `position:fixed;left:${f.left}px;top:${f.top}px;width:${f.width}px;height:${f.height}px;object-fit:contain;z-index:80;pointer-events:none;transform-origin:0 0;`;
        document.body.appendChild(ghost);
        ghost.animate([
          { transform: 'translate(0, 0) scale(1, 1)' },
          { transform: `translate(${(t.left - f.left).toFixed(1)}px, ${(t.top - f.top).toFixed(1)}px) scale(${(t.width / f.width).toFixed(3)}, ${(t.height / f.height).toFixed(3)})` }
        ], { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
        return { ghost, avatar: avatarEls[i] };
      });

      stripEl.animate([
        { height: `${startHeight}px`, minHeight: `${startHeight}px` },
        { height: `${endHeight}px`, minHeight: `${endHeight}px` }
      ], { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      stripEl.querySelectorAll('.role-chip').forEach((chip) => {
        chip.animate([{ opacity: 0.25, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 420, easing: 'ease-out' });
      });

      await pause(490);
      flyers.forEach((item) => {
        if (!item) return;
        if (item.avatar) item.avatar.style.opacity = '';
        item.ghost.remove();
      });
    }

    return { playSummonAndDock, cancel };
  }

  window.createKanshanStage = createKanshanStage;
})();
