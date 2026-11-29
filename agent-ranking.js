window.createAgentRanking = (panel, escape) => {
  let active = null;
  let animation = null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buttons = () => document.querySelectorAll('#roleStrip [data-role]');
  function sync() {
    buttons().forEach((button) => {
      button.setAttribute('aria-expanded', String(button.dataset.role === active));
      button.classList.toggle('is-expanded', button.dataset.role === active);
    });
  }
  function position() {
    const anchor = [...buttons()].find((button) => button.dataset.role === active);
    if (!anchor || panel.hidden) return;
    const parent = panel.parentElement.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(480, parent.width - 40);
    const left = Math.max(20, Math.min(rect.left - parent.left, parent.width - width - 20));
    const stage = anchor.closest('.is-stage-expanded');
    const top = (stage ? stage.getBoundingClientRect().bottom : rect.bottom) - parent.top + 12;
    panel.style.width = `${width}px`;
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.maxHeight = `${Math.max(160, parent.height - top - 20)}px`;
    panel.style.transformOrigin = `${Math.max(24, Math.min(width - 24, rect.left - parent.left + rect.width / 2 - left))}px top`;
  }
  function close(immediate = false) {
    if (!active && panel.hidden) return;
    const previous = active;
    active = null;
    sync();
    animation?.cancel();
    if (immediate || reduced) { panel.hidden = true; return; }
    animation = panel.animate([{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(-10px) scale(.96)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
    animation.onfinish = () => { panel.hidden = true; animation.cancel(); };
    if (panel.contains(document.activeElement)) [...buttons()].find((button) => button.dataset.role === previous)?.focus();
  }
  function toggle(role, sources) {
    if (active === role.id) { close(); return; }
    animation?.cancel();
    active = role.id;
    const rows = [...sources].sort((a, b) => (b.likes || 0) - (a.likes || 0));
    panel.innerHTML = `<header class="ranking-popover-header"><div><span>AGENT REFERENCES</span><h2 id="agentRankingTitle">${escape(role.name)}的参考榜单</h2></div><button type="button" data-close-ranking aria-label="收起参考榜单">×</button></header><p class="ranking-role-reason">${escape(role.reason)}</p><div class="ranking-order">${rows.length} 条经验 · 按演示赞同数排序</div><div class="ranking-popover-list">${rows.map((source, index) => `<article class="agent-reference"><span class="reference-rank">${String(index + 1).padStart(2, '0')}</span><div><h3>${escape(source.title)}</h3><p>${escape(source.content)}</p><footer><span>${escape(source.author)}</span><span>${escape(source.likes || 0)} 赞同 · 演示</span></footer></div></article>`).join('')}</div>`;
    const stance = document.createElement('section');
    stance.className = 'ranking-role-stance';
    const label = document.createElement('span');
    label.textContent = '主张观点';
    const claim = document.createElement('p');
    claim.textContent = role.current_recommendation || role.reason || '该角色暂未形成明确主张';
    stance.append(label, claim);
    panel.querySelector('.ranking-popover-header').after(stance);
    panel.hidden = false;
    sync();
    position();
    if (!reduced) animation = panel.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.96)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  panel.addEventListener('click', (event) => { if (event.target.closest('[data-close-ranking]')) close(); });
  document.addEventListener('click', (event) => { if (!panel.contains(event.target) && !event.target.closest('#roleStrip [data-role]')) close(); });
  new ResizeObserver(position).observe(panel.parentElement);
  const viewObserver = new MutationObserver(() => { if (!document.querySelector('#home').classList.contains('is-visible')) close(true); });
  viewObserver.observe(document.querySelector('#home'), { attributes: true, attributeFilter: ['class'] });
  return { toggle, close, get active() { return active; } };
};
