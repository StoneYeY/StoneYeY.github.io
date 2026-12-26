/* Stone Ye: personal site scripts. No dependencies.
   1. theme toggle   2. timeline chart   3. pitch-class wheel */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    if (text != null) n.textContent = text;
    return n;
  };

  /* ---------- 1. Theme ---------- */
  const root = document.documentElement;
  const isDark = () => {
    const t = root.getAttribute('data-theme');
    return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  };
  const themeBtn = $('#theme-toggle');
  const paintTheme = () => {
    if (!themeBtn) return;
    const dark = isDark();
    themeBtn.setAttribute('aria-pressed', String(dark));
    const t = $('.ctl-text', themeBtn);
    if (t) t.textContent = dark ? 'Dark' : 'Light';
  };
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = isDark() ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      store.set('sy-theme', next);
      paintTheme();
    });
  }
  paintTheme();

  /* ---------- 2. Timeline chart ---------- */
  const scoreEl = $('#score');
  const scoreData = $('#score-data');
  if (scoreEl && scoreData) {
    const data = JSON.parse(scoreData.textContent);
    const ym = (s) => { const [y, m] = s.split('-').map(Number); return y + (m - 1) / 12; };
    const today = new Date();
    const now = today.getFullYear() + (today.getMonth() + 1) / 12;
    const y0 = data.from, y1 = Math.max(data.to || 0, Math.ceil(now));
    const LEFT = 24, TOP = 40, GAP = 40, RIGHT = 28, MIN_PX = 70;
    const wrap = scoreEl.parentElement;
    scoreEl.setAttribute('role', 'group');
    scoreEl.setAttribute('aria-label', data.label);
    let drawnPX = 0, first = true;
    // Drawn at 1:1 so the lettering keeps its size; a year widens to fill a wide page
    // and the chart scrolls sideways on a narrow one.
    const render = () => {
      const PX = Math.max(MIN_PX, Math.floor((wrap.clientWidth - LEFT - RIGHT) / (y1 - y0)));
      if (PX === drawnPX) return;
      drawnPX = PX;
      scoreEl.replaceChildren();
      const width = LEFT + (y1 - y0) * PX + RIGHT, height = TOP + GAP * 5 + 46;
      const X = (t) => LEFT + (t - y0) * PX;
      scoreEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
      scoreEl.setAttribute('width', width);
      scoreEl.setAttribute('height', height);
      for (let i = 0; i < 6; i++) scoreEl.append(el('line', { class: 'staff', 'aria-hidden': 'true', x1: 8, x2: width - 8, y1: TOP + i * GAP, y2: TOP + i * GAP }));
      for (let y = y0; y <= y1; y++) {
        scoreEl.append(el('line', { class: 'barline', 'aria-hidden': 'true', x1: X(y), x2: X(y), y1: TOP, y2: TOP + GAP * 5 }));
        if (y < y1) scoreEl.append(el('text', { 'aria-hidden': 'true', x: X(y) + 6, y: TOP + GAP * 5 + 28 }, String(y)));
      }
      data.notes.forEach((n) => {
        const a = ym(n.start), open = n.end === 'present', b = open ? now : ym(n.end) + 1 / 12;
        const y = TOP + (n.string - 1) * GAP;
        const link = el('a', { href: `#${n.id}`, class: `note ${n.kind}${open ? ' now' : ''}`, 'aria-label': `${n.label}, ${n.span}` });
        link.append(el('rect', { x: X(a), y: y - 9, width: Math.max(6, X(b) - X(a)), height: 18, rx: 4 }));
        if (open) link.append(el('path', { d: `M${X(b) + 4} ${y - 6} l8 6 l-8 6 z`, fill: 'var(--red)' }));
        link.append(el('text', { x: X(a) + 1, y: y - 14 }, n.label));
        scoreEl.append(link);
      });
      // keep "now" in view on small screens
      if (first && wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = wrap.scrollWidth;
      first = false;
    };
    render();
    new ResizeObserver(render).observe(wrap);
  }

  /* ---------- 3. Pitch-class wheel ---------- */
  const wheel = $('#pc-wheel');
  if (wheel) {
    const PC_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
    const on = new Set((wheel.dataset.on || '0,2,4,5,7,9,11').split(',').map(Number));
    const R = 96, C = 130;
    wheel.setAttribute('viewBox', '0 0 260 260');
    wheel.append(el('circle', { class: 'ring', cx: C, cy: C, r: R }));
    const poly = el('polygon', { class: 'poly' });
    wheel.append(poly);
    const pt = (i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; return [C + R * Math.cos(a), C + R * Math.sin(a)]; };
    const out = $('#pc-out');
    const paint = () => {
      const sel = [...on].sort((a, b) => a - b);
      poly.setAttribute('points', sel.map((i) => pt(i).join(',')).join(' '));
      if (out) out.textContent = sel.length ? sel.map((i) => PC_NAMES[i]).join(' ') : 'no notes selected';
    };
    PC_NAMES.forEach((name, i) => {
      const [x, y] = pt(i);
      const node = el('g', { class: 'pc', role: 'button', tabindex: '0', 'aria-pressed': String(on.has(i)), 'aria-label': `Pitch class ${name}` });
      node.append(el('circle', { cx: x, cy: y, r: 17 }));
      node.append(el('text', { x, y: y + 4, 'text-anchor': 'middle' }, name));
      const toggle = () => {
        if (on.has(i)) on.delete(i); else on.add(i);
        node.setAttribute('aria-pressed', String(on.has(i)));
        paint();
      };
      node.addEventListener('click', toggle);
      node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      wheel.append(node);
    });
    paint();
  }

  const yr = $('#year');
  if (yr) yr.textContent = String(new Date().getFullYear());
})();
