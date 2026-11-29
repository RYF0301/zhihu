(function () {
  "use strict";

  const homeEl = document.getElementById("home");
  const canvas = document.getElementById("gridCanvas");
  const roomEl = document.getElementById("tunnelRoom");
  const trioEl = document.getElementById("kanshanTrio");
  const inputEl = document.getElementById("discussionInput");
  const feedbackEl = document.getElementById("liveFeedback");
  if (!homeEl || !canvas || !roomEl || !trioEl || !inputEl) return;

  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const FOCAL = 900;
  const SCALE_NEAR = 1.32;
  const SCALE_FAR = 0.24;
  const LANES = 4;
  const MAX_ACTIVE_ITEMS = 9;

  let cw = Math.max(640, homeEl.clientWidth || window.innerWidth);
  let ch = Math.max(480, homeEl.clientHeight || window.innerHeight);
  let halfW = cw / 2;
  let halfH = ch / 2;
  let hoveredItem = null;
  let hoverLeaveTimer = null;
  let feedbackTimer = null;
  let postCursor = 0;

  function showFeedback(text) {
    if (!feedbackEl) return;
    feedbackEl.textContent = text;
    feedbackEl.classList.add("is-shown");
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => feedbackEl.classList.remove("is-shown"), 4200);
  }

  function setHoveredItem(nextItem) {
    clearTimeout(hoverLeaveTimer);
    if (hoveredItem === nextItem) return;
    if (hoveredItem) hoveredItem.el.classList.remove("is-hovered");
    hoveredItem = nextItem;
    if (hoveredItem) hoveredItem.el.classList.add("is-hovered");
  }

  // 1. 挂载对话框右上方的三只二维刘看山
  const roles = ["经验智囊 · 实战派", "经验智囊 · 学院派", "经验智囊 · 过来人"];
  roles.forEach((role) => {
    const unit = document.createElement("div");
    unit.className = "kanshan-unit";
    unit.innerHTML = `
      <span class="kanshan-badge">${role}</span>
      <img class="kanshan-img" src="assets/kanshan-2d.png" alt="${role}" />
    `;
    unit.addEventListener("click", () => {
      showFeedback(`「${role}」已就位，输入你的难题即可召唤多角色当面辩论`);
      inputEl.focus();
    });
    trioEl.appendChild(unit);
  });

  // 2. 基于 #home 工作区实际容器尺寸绘制单点透视网格（随侧栏收放实时居中对齐）
  function project(x, y, z) {
    const scale = FOCAL / (FOCAL - z);
    return { x: halfW + x * scale, y: halfH + y * scale };
  }

  function drawPerspectiveGrid() {
    if (cw <= 0 || ch <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(17, 19, 23, 0.08)";

    const zStart = 280;
    const zEnd = -2850;
    for (let i = 0; i <= LANES; i++) {
      const t = -1 + (2 * i) / LANES;
      const anchors = [
        [t * halfW, -halfH],
        [t * halfW, halfH],
        [-halfW, t * halfH],
        [halfW, t * halfH]
      ];
      anchors.forEach(([ax, ay]) => {
        const p1 = project(ax, ay, zStart);
        const p2 = project(ax, ay, zEnd);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });
    }

    const zRings = [220, 0, -240, -520, -860, -1260, -1740, -2300];
    zRings.forEach((z, idx) => {
      const alpha = Math.max(0.016, 0.09 - idx * 0.01);
      ctx.strokeStyle = `rgba(17, 19, 23, ${alpha})`;
      const tl = project(-halfW, -halfH, z);
      const br = project(halfW, halfH, z);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    });
  }

  // 3. 四壁 3D 透视经验帖流动调度（1.25x 速度、单帖独立减速、悬停轨禁发新帖）
  const posts = window.PERSPECTIVE_POSTS || [];
  const trackDefs = [
    { wall: "left",   lane: 1, initial: [0.06] },
    { wall: "right",  lane: 2, initial: [0.17] },
    { wall: "bottom", lane: 1, initial: [0.28] },
    { wall: "top",    lane: 2, initial: [0.39] },
    { wall: "left",   lane: 2, initial: [0.50] },
    { wall: "right",  lane: 1, initial: [0.61] },
    { wall: "bottom", lane: 2, initial: [0.72] },
    { wall: "top",    lane: 1, initial: [0.83] },
    { wall: "left",   lane: 0, initial: [0.92] },
    { wall: "right",  lane: 3, initial: [] },
    { wall: "bottom", lane: 0, initial: [] },
    { wall: "top",    lane: 3, initial: [] }
  ];

  function computeTrackSize(wall) {
    if (wall === "left" || wall === "right") {
      return { w: 320, h: Math.max(122, (2 * halfH) / LANES - 16) };
    }
    return { w: Math.max(196, (2 * halfW) / LANES - 16), h: 224 };
  }

  function applyItemSize(item) {
    const { w, h } = computeTrackSize(item.track.wall);
    item.w = w;
    item.h = h;
    item.el.style.width = `${w}px`;
    item.el.style.height = `${h}px`;
  }

  function spawnOnTrack(track, startProgress = 0) {
    if (!posts.length) return;
    const data = posts[postCursor % posts.length];
    postCursor += 1;
    const el = document.createElement("article");
    el.className = `post-tile ${data.tone}`;
    el.innerHTML = `
      <div class="post-meta">
        <span class="post-tag">${data.tag}</span>
        <span class="post-votes">▲ ${data.votes}</span>
      </div>
      <p class="post-quote">“${data.quote}”</p>
      <div class="post-author">${data.author}</div>
    `;
    const item = { el, track, data, progress: startProgress, speedFactor: 1 };
    applyItemSize(item);

    el.addEventListener("pointerenter", () => setHoveredItem(item));
    el.addEventListener("pointermove", () => {
      if (hoveredItem !== item) setHoveredItem(item);
      else clearTimeout(hoverLeaveTimer);
    });
    el.addEventListener("pointerleave", () => {
      if (hoveredItem === item) {
        clearTimeout(hoverLeaveTimer);
        hoverLeaveTimer = setTimeout(() => {
          if (hoveredItem === item) setHoveredItem(null);
        }, 140);
      }
    });
    el.addEventListener("click", () => {
      inputEl.value = data.prompt;
      inputEl.focus();
      showFeedback(`已填入该经验帖议题：「${data.prompt}」`);
    });

    roomEl.appendChild(el);
    track.items.push(item);
    renderItemTransform(item);
  }

  const tracks = trackDefs.map((def, idx) => ({
    wall: def.wall,
    lane: def.lane,
    items: [],
    spawnWait: 1.2 + (idx % 4) * 0.9,
    initial: def.initial
  }));

  tracks.forEach((track) => {
    track.initial.forEach((p) => spawnOnTrack(track, p));
  });

  function renderItemTransform(item) {
    const easedP = Math.pow(item.progress, 0.68);
    const scale = SCALE_NEAR + (SCALE_FAR - SCALE_NEAR) * easedP;
    const z = FOCAL - FOCAL / scale;
    const { wall, lane } = item.track;
    let transform;

    if (wall === "left" || wall === "right") {
      const laneH = (2 * halfH) / LANES;
      const yTop = -halfH + lane * laneH + 8;
      const xWall = wall === "left" ? -halfW + 1 : halfW - 1;
      transform = wall === "left"
        ? `translate3d(${xWall.toFixed(1)}px, ${yTop.toFixed(1)}px, ${z.toFixed(2)}px) rotateY(90deg)`
        : `translate3d(${xWall.toFixed(1)}px, ${yTop.toFixed(1)}px, ${(z - item.w).toFixed(2)}px) rotateY(-90deg)`;
    } else {
      const laneW = (2 * halfW) / LANES;
      const xLeft = -halfW + lane * laneW + 8;
      const yWall = wall === "bottom" ? halfH - 1 : -halfH + 1;
      transform = wall === "bottom"
        ? `translate3d(${xLeft.toFixed(1)}px, ${yWall.toFixed(1)}px, ${(z - item.h).toFixed(2)}px) rotateX(90deg)`
        : `translate3d(${xLeft.toFixed(1)}px, ${yWall.toFixed(1)}px, ${z.toFixed(2)}px) rotateX(-90deg)`;
    }

    const fadeIn = Math.min(1, item.progress / 0.09);
    const fadeOut = Math.pow(Math.max(0, 1 - Math.max(0, item.progress - 0.34) / 0.60), 1.65);
    const alpha = item === hoveredItem ? Math.min(1, fadeOut + 0.34) : fadeIn * fadeOut;

    item.el.style.transform = transform;
    item.el.style.opacity = alpha.toFixed(3);
  }

  let lastTs = performance.now();
  let smoothDt = 1 / 60;
  let globalSpawnCooldown = 1.12;

  function tick(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    // 仅在主页可见且处于 idle 态时推进透视动画；进入群聊或切换其他导航页时自动静默
    const isActiveIdle = homeEl.classList.contains("is-visible") && homeEl.dataset.phase === "idle";
    if (isActiveIdle && !reducedMotion.matches && cw > 0 && ch > 0) {
      smoothDt += (rawDt - smoothDt) * 0.18;
      const baseRate = 0.060;
      globalSpawnCooldown -= smoothDt;

      let activeTotal = 0;
      tracks.forEach((track) => {
        for (let i = 0; i < track.items.length; i++) {
          const item = track.items[i];
          const targetFactor = item === hoveredItem ? 0.12 : 1.0;
          item.speedFactor += (targetFactor - item.speedFactor) * Math.min(1, smoothDt * 9);
          item.progress += baseRate * item.speedFactor * smoothDt;
          renderItemTransform(item);
        }

        while (track.items.length && track.items[0].progress >= 1) {
          const finished = track.items.shift();
          if (hoveredItem === finished) setHoveredItem(null);
          finished.el.remove();
          track.spawnWait = 1.76 + Math.random() * 2.08;
        }
        activeTotal += track.items.length;
      });

      if (activeTotal < MAX_ACTIVE_ITEMS && globalSpawnCooldown <= 0) {
        for (let k = 0; k < tracks.length; k++) {
          const track = tracks[k];
          const isTrackHovered = hoveredItem && hoveredItem.track === track;
          if (isTrackHovered || track.items.length > 0) continue;

          track.spawnWait -= smoothDt;
          if (track.spawnWait <= 0) {
            spawnOnTrack(track, 0);
            globalSpawnCooldown = 1.48;
            break;
          }
        }
      }
    }

    requestAnimationFrame(tick);
  }

  function syncBounds() {
    const nextW = homeEl.clientWidth;
    const nextH = homeEl.clientHeight;
    if (nextW <= 0 || nextH <= 0) return;
    cw = nextW;
    ch = nextH;
    halfW = cw / 2;
    halfH = ch / 2;
    drawPerspectiveGrid();
    tracks.forEach((t) => t.items.forEach((item) => {
      applyItemSize(item);
      renderItemTransform(item);
    }));
  }

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(syncBounds).observe(homeEl);
  } else {
    window.addEventListener("resize", syncBounds);
  }

  document.querySelectorAll("#starterQuestions [data-demo-question]").forEach((chip) => {
    chip.addEventListener("click", () => {
      showFeedback("已填入示例问题，点击「开启智囊团讨论」即可发起多角色推演");
    });
  });

  const formEl = document.getElementById("discussionForm");
  if (formEl) {
    formEl.addEventListener("submit", () => {
      if (homeEl.dataset.phase === "idle" && !inputEl.value.trim()) {
        inputEl.focus();
        showFeedback("请先输入你正在纠结的难题");
      }
    });
  }

  new MutationObserver(() => {
    const isIdle = homeEl.dataset.phase === "idle";
    inputEl.placeholder = isIdle ? "跟我们说说你正在纠结的难题" : "补充你的条件，或 @ 一个角色继续追问…";
    if (!isIdle && feedbackEl) {
      clearTimeout(feedbackTimer);
      feedbackEl.classList.remove("is-shown");
    }
  }).observe(homeEl, { attributes: true, attributeFilter: ["data-phase"] });

  syncBounds();
  requestAnimationFrame(tick);
})();
