/* Stone Ye — personal site scripts. No dependencies.
   1. theme + sound toggles   2. plucked-string synth   3. playable strings (canvas)
   4. timeline score          5. pitch-class wheel */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const PC_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']; // flat spelling for the wheel (F minor)
  const noteName = (midi) => NOTE_NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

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
      document.dispatchEvent(new CustomEvent('sy:theme'));
    });
  }
  paintTheme();

  /* ---------- 2. Plucked-string synth (Karplus-Strong) ---------- */
  const Synth = {
    ctx: null, out: null, cache: new Map(),
    enabled: store.get('sy-sound') === '1',
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        const tone = this.ctx.createBiquadFilter();
        tone.type = 'lowpass'; tone.frequency.value = 5200; tone.Q.value = 0.4;
        const comp = this.ctx.createDynamicsCompressor();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.5;
        this.out.connect(tone); tone.connect(comp); comp.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    buffer(midi) {
      if (this.cache.has(midi)) return this.cache.get(midi);
      const sr = this.ctx.sampleRate;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const n = Math.max(2, Math.round(sr / freq));
      const dur = midi < 52 ? 3.6 : midi < 64 ? 3.0 : 2.4;
      const len = Math.floor(sr * dur);
      const buf = this.ctx.createBuffer(1, len, sr);
      const out = buf.getChannelData(0);
      const ring = new Float32Array(n);
      let prev = 0, mean = 0;
      for (let i = 0; i < n; i++) { prev += 0.5 * ((Math.random() * 2 - 1) - prev); ring[i] = prev; mean += prev; }
      mean /= n;
      for (let i = 0; i < n; i++) ring[i] -= mean;
      const decay = midi < 52 ? 0.9962 : midi < 64 ? 0.9972 : 0.9982;
      let idx = 0, peak = 0;
      for (let i = 0; i < len; i++) {
        const nxt = idx + 1 === n ? 0 : idx + 1;
        const v = ring[idx];
        out[i] = v;
        if (Math.abs(v) > peak) peak = Math.abs(v);
        ring[idx] = decay * 0.5 * (v + ring[nxt]);
        idx = nxt;
      }
      const fade = Math.floor(sr * 0.08);
      const norm = peak > 0 ? 0.9 / peak : 1;
      for (let i = 0; i < len; i++) {
        let g = norm;
        if (i > len - fade) g *= (len - i) / fade;
        out[i] *= g;
      }
      this.cache.set(midi, buf);
      return buf;
    },
    pluck(midi, vel = 1) {
      if (!this.enabled) return;
      const ctx = this.ensure();
      if (!ctx) return;
      if (ctx.state !== 'running') {
        // resume() is asynchronous: play once it lands, but only if that is right away.
        // Without a user gesture the promise stays pending and nothing sounds.
        const asked = performance.now();
        ctx.resume().then(() => { if (performance.now() - asked < 200) this.play(midi, vel); }).catch(() => {});
        return;
      }
      this.play(midi, vel);
    },
    play(midi, vel) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.buffer(midi);
      const g = ctx.createGain();
      g.gain.value = 0.25 + 0.55 * Math.min(1, vel);
      src.connect(g); g.connect(this.out);
      src.start();
    },
  };

  const soundBtn = $('#sound-toggle');
  const paintSound = () => {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(Synth.enabled));
    const t = $('.ctl-text', soundBtn);
    if (t) t.textContent = Synth.enabled ? 'Sound on' : 'Sound off';
  };
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      Synth.enabled = !Synth.enabled;
      store.set('sy-sound', Synth.enabled ? '1' : '0');
      paintSound();
      if (Synth.enabled) { Synth.ensure(); boards.forEach((b) => b.strum()); }
    });
  }
  paintSound();
  // A stored "sound on" needs one gesture on the new page before the browser lets audio start.
  const unlock = () => { if (Synth.enabled) Synth.ensure(); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  /* ---------- 3. Playable strings ---------- */
  // Strings are indexed low E (0) to high e (5); drawn with high e on top, as in tablature.
  const OPEN = [40, 45, 50, 55, 59, 64];
  const STRING_LABEL = ['E', 'A', 'D', 'G', 'B', 'e'];
  const GAUGE = [3.3, 2.7, 2.1, 1.5, 1.25, 1.0];
  const CHORDS = {
    Open: [0, 0, 0, 0, 0, 0],
    G: [3, 2, 0, 0, 0, 3],
    D: [-1, -1, 0, 2, 3, 2],
    Em: [0, 2, 2, 0, 0, 0],
    C: [-1, 3, 2, 0, 1, 0],
    Am: [-1, 0, 2, 2, 1, 0],
  };
  let chordName = store.get('sy-chord');
  if (!CHORDS[chordName]) chordName = 'G';
  const boards = [];

  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();

  class Strings {
    constructor(el) {
      this.el = el;
      this.neck = el.classList.contains('strings--neck');
      this.canvas = $('canvas', el);
      this.g = this.canvas.getContext('2d');
      this.readout = el.dataset.readout ? document.getElementById(el.dataset.readout) : null;
      this.st = OPEN.map(() => ({ amp: 0, t0: 0, fret: 0, press: 0 }));
      this.last = null;
      this.raf = 0;
      this.W = 0; this.H = 0;
      this.frame = this.frame.bind(this);
      new ResizeObserver(() => this.resize()).observe(el);
      this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
      this.canvas.addEventListener('pointerleave', () => { this.last = null; });
      // Touch: play on a tap, not on the touch that starts a page scroll.
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') { this.tap = { x: e.clientX, y: e.clientY }; return; }
        this.onDown(e);
      });
      this.canvas.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'touch' && this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 10) this.onDown(e);
        this.tap = null;
      });
      this.canvas.addEventListener('pointercancel', () => { this.tap = null; });
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect(); // the canvas, not the bordered wrapper
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
      this.canvas.width = Math.round(this.W * dpr);
      this.canvas.height = Math.round(this.H * dpr);
      this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const padY = this.neck ? this.H * 0.12 : 9;
      this.ys = OPEN.map((_, s) => padY + (5 - s) * (this.H - 2 * padY) / 5);
      if (this.neck) {
        this.nutX = Math.max(30, Math.min(64, this.W * 0.05));
        this.frets = this.W >= 1000 ? 12 : this.W >= 720 ? 9 : this.W >= 500 ? 7 : 5;
        this.scale = (this.W - this.nutX - 10) / (1 - Math.pow(2, -this.frets / 12));
      } else {
        this.nutX = 0; this.frets = 0; this.scale = this.W;
      }
      this.bridgeX = this.nutX + this.scale;
      this.draw(performance.now());
    }

    fretX(n) { return this.nutX + this.scale * (1 - Math.pow(2, -n / 12)); }
    fretMid(n) { return (this.fretX(n - 1) + this.fretX(n)) / 2; }
    chord() { return CHORDS[chordName] || CHORDS.G; }

    pluck(s, fret, vel = 1, silent = false) {
      const st = this.st[s];
      if (fret < 0) { st.amp = 0.12; st.t0 = performance.now(); st.fret = 0; this.run(); return; } // muted string
      st.amp = Math.max(0.35, Math.min(1, vel));
      st.t0 = performance.now();
      st.fret = this.neck ? Math.min(fret, this.frets) : 0;
      if (!silent) Synth.pluck(OPEN[s] + fret, vel);
      this.run();
    }

    strum(silent = false) {
      const c = this.chord();
      OPEN.forEach((_, s) => setTimeout(() => this.pluck(s, c[s], 0.8, silent), s * 34));
    }

    onMove(e) {
      const r = this.canvas.getBoundingClientRect();
      const y = e.clientY - r.top, x = e.clientX - r.left, t = e.timeStamp;
      if (this.last && e.pointerType !== 'touch') {
        const dy = y - this.last.y, dt = Math.max(1, t - this.last.t);
        const vel = Math.min(1, 0.35 + Math.abs(dy) / dt * 0.5);
        const c = this.chord();
        this.ys.forEach((sy, s) => {
          if ((this.last.y - sy) * (y - sy) < 0) this.pluck(s, c[s], vel);
        });
      }
      this.last = { x, y, t };
    }

    onDown(e) {
      const r = this.canvas.getBoundingClientRect();
      const y = e.clientY - r.top, x = e.clientX - r.left;
      let s = 0, best = Infinity;
      this.ys.forEach((sy, i) => { const d = Math.abs(sy - y); if (d < best) { best = d; s = i; } });
      let fret = this.chord()[s];
      if (this.neck) {
        fret = 0;
        if (x > this.nutX) { fret = this.frets; for (let n = 1; n <= this.frets; n++) { if (x < this.fretX(n)) { fret = n; break; } } }
        this.st[s].press = fret;
        this.st[s].pressT = performance.now();
      }
      if (fret < 0) fret = 0;
      this.pluck(s, fret, 1);
      if (this.readout) {
        this.readout.textContent = `${noteName(OPEN[s] + fret)} · string ${6 - s}` + (fret ? ` · fret ${fret}` : ' · open');
      }
    }

    run() { if (!this.raf) this.raf = requestAnimationFrame(this.frame); }
    frame(now) {
      this.raf = 0;
      const live = this.draw(now);
      if (live) this.run();
    }

    draw(now) {
      const g = this.g, W = this.W, H = this.H;
      g.clearRect(0, 0, W, H);
      const steel = css('--nickel'), bronze = css('--bronze'), red = css('--red');
      if (this.neck) this.drawNeck(g, W, H);
      const c = this.chord();
      let live = false;

      for (let s = 0; s < 6; s++) {
        const st = this.st[s], y0 = this.ys[s];
        const dt = (now - st.t0) / 1000;
        const tau = this.neck ? 1.25 - s * 0.1 : 1.0 - s * 0.07;
        let env = st.amp * Math.exp(-dt / tau);
        if (env < 0.012 || reduceMotion.matches) env = 0;
        if (env > 0) live = true;
        const xs = this.neck && st.fret > 0 ? this.fretX(st.fret) : this.nutX;
        const span = this.bridgeX - xs;
        const maxPx = this.neck ? Math.min(9, H * 0.045) : 7;
        const hz = 7.5 + s * 1.3;
        const ph = Math.cos(2 * Math.PI * hz * dt), ph2 = Math.cos(4 * Math.PI * hz * dt + 1.1);
        const wound = s < 3;
        const w = GAUGE[s] * (this.neck ? 1 : 0.8);
        const colour = this.neck ? (wound ? '#c9a977' : '#e6e8ea') : (wound ? bronze : steel);
        const disp = (x) => {
          if (x <= xs || env === 0) return 0;
          const u = (x - xs) / span;
          return env * maxPx * (Math.sin(Math.PI * u) * ph + 0.28 * Math.sin(2 * Math.PI * u) * ph2);
        };
        const step = 6;

        if (env > 0) { // the blur a moving string leaves
          g.beginPath();
          for (let x = xs; x <= W; x += step) { const u = (x - xs) / span; g.lineTo(x, y0 - env * maxPx * Math.sin(Math.PI * u)); }
          for (let x = W; x >= xs; x -= step) { const u = (x - xs) / span; g.lineTo(x, y0 + env * maxPx * Math.sin(Math.PI * u)); }
          g.closePath();
          g.globalAlpha = 0.16; g.fillStyle = colour; g.fill(); g.globalAlpha = 1;
        }
        if (this.neck) { // soft shadow on the wood
          g.beginPath(); g.moveTo(0, y0 + w + 1.5);
          for (let x = 0; x <= W; x += step) g.lineTo(x, y0 + disp(x) + w + 1.5);
          g.lineTo(W, y0 + disp(W) + w + 1.5);
          g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = w; g.stroke();
        }
        g.beginPath(); g.moveTo(0, y0);
        for (let x = 0; x <= W; x += step) g.lineTo(x, y0 + disp(x));
        g.lineTo(W, y0 + disp(W));
        g.strokeStyle = env > 0.25 && !this.neck ? red : colour;
        g.lineWidth = w; g.lineCap = 'butt'; g.stroke();
        if (wound && this.neck) { // winding texture on the three low strings
          g.save(); g.setLineDash([1, 2.2]); g.strokeStyle = 'rgba(60,38,14,.5)'; g.lineWidth = w; g.stroke(); g.restore();
        }

        // a note the visitor fretted by clicking
        if (this.neck && st.press > 0 && now - st.pressT < 1400) {
          live = true;
          const a = 1 - (now - st.pressT) / 1400;
          const x = this.fretMid(st.press);
          g.beginPath(); g.arc(x, y0, 9, 0, Math.PI * 2);
          g.fillStyle = `rgba(244,241,234,${0.9 * a})`; g.fill();
        }
      }

      // finger positions of the current chord, drawn on the neck like a chord chart
      if (this.neck) {
        c.forEach((f, s) => {
          if (f > 0 && f <= this.frets) {
            const x = this.fretMid(f), y = this.ys[s];
            const rad = Math.max(7, Math.min(12, (this.fretX(f) - this.fretX(f - 1)) * 0.24));
            g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2);
            g.fillStyle = '#e2492d'; g.fill();
            g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
            g.fillStyle = '#fff'; g.font = `500 ${Math.round(rad * 1.05)}px "DM Mono", monospace`;
            g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillText(NOTE_NAMES[(OPEN[s] + f) % 12], x, y + 0.5);
          }
        });
      }

      if (this.neck) { // string names and open / muted marks on the headstock side of the nut
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '500 12px "DM Mono", monospace';
        for (let s = 0; s < 6; s++) {
          const muted = c[s] < 0;
          g.fillStyle = muted ? 'rgba(233,226,207,.65)' : 'rgba(233,226,207,.92)';
          g.fillText(muted ? '×' : STRING_LABEL[s], (this.nutX - 7) / 2, this.ys[s] - 9);
        }
      }
      return live;
    }

    drawNeck(g, W, H) {
      const wood = g.createLinearGradient(0, 0, 0, H);
      wood.addColorStop(0, '#3a2620'); wood.addColorStop(0.5, '#2e1e18'); wood.addColorStop(1, '#231611');
      g.fillStyle = wood; g.fillRect(0, 0, W, H);
      // grain: fixed pseudo-random streaks so the wood does not shimmer on redraw
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 46; i++) {
        const y = rnd() * H, x = rnd() * W, len = 80 + rnd() * 360;
        g.strokeStyle = `rgba(${rnd() > 0.5 ? '255,214,170' : '0,0,0'},${0.03 + rnd() * 0.05})`;
        g.lineWidth = 0.6 + rnd();
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + rnd() * 3 - 1.5, x + len * 0.7, y + rnd() * 3 - 1.5, x + len, y); g.stroke();
      }
      // headstock side
      g.fillStyle = '#17100d'; g.fillRect(0, 0, this.nutX - 7, H);
      // inlays
      const dot = (n, y) => {
        const x = this.fretMid(n), r = Math.max(5, Math.min(9, H * 0.04));
        const p = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
        p.addColorStop(0, '#fbf8f0'); p.addColorStop(1, '#bfc8c6');
        g.fillStyle = p; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      };
      [3, 5, 7, 9].forEach((n) => { if (n <= this.frets) dot(n, H / 2); });
      if (this.frets >= 12) { dot(12, (this.ys[4] + this.ys[3]) / 2); dot(12, (this.ys[2] + this.ys[1]) / 2); }
      // frets
      for (let n = 1; n <= this.frets; n++) {
        const x = this.fretX(n);
        const m = g.createLinearGradient(x - 2, 0, x + 2, 0);
        m.addColorStop(0, '#6f757c'); m.addColorStop(0.45, '#eef0f2'); m.addColorStop(1, '#7d838a');
        g.fillStyle = m; g.fillRect(x - 1.75, 0, 3.5, H);
      }
      // nut
      g.fillStyle = '#ebe4d1'; g.fillRect(this.nutX - 7, 0, 7, H);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(this.nutX, 0, 2, H);
    }
  }

  $$('.strings').forEach((el) => boards.push(new Strings(el)));
  document.addEventListener('sy:theme', () => boards.forEach((b) => b.draw(performance.now())));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => boards.forEach((b) => b.draw(performance.now())));

  const chordBtns = $$('.chord[data-chord]');
  const paintChords = () => chordBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chord === chordName)));
  chordBtns.forEach((b) => b.addEventListener('click', () => {
    chordName = b.dataset.chord; store.set('sy-chord', chordName);
    paintChords();
    boards.forEach((bd) => bd.strum());
    const ro = $('#readout');
    if (ro) ro.textContent = chordName === 'Open' ? 'Open strings · E A D G B e' : `${chordName} chord`;
  }));
  paintChords();
  $$('[data-strum]').forEach((b) => b.addEventListener('click', () => boards.forEach((bd) => bd.strum())));

  // One quiet strum when the page opens (visual only).
  if (!reduceMotion.matches && boards.length) setTimeout(() => boards.forEach((b) => b.strum(true)), 450);

  /* ---------- 4. Timeline score ---------- */
  const scoreEl = $('#score');
  const scoreData = $('#score-data');
  if (scoreEl && scoreData) {
    const data = JSON.parse(scoreData.textContent);
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}, text) => {
      const n = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (text != null) n.textContent = text;
      return n;
    };
    const ym = (s) => { const [y, m] = s.split('-').map(Number); return y + (m - 1) / 12; };
    const today = new Date();
    const now = today.getFullYear() + (today.getMonth() + 1) / 12;
    const y0 = data.from, y1 = Math.max(data.to || 0, Math.ceil(now));
    const LEFT = 62, TOP = 40, GAP = 40, RIGHT = 28, MIN_PX = 70;
    const wrap = scoreEl.parentElement;
    scoreEl.setAttribute('role', 'group');
    scoreEl.setAttribute('aria-label', data.label);
    let drawnPX = 0, first = true;
    // Drawn at 1:1 so the lettering keeps its size; a measure widens to fill a wide page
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
    for (let i = 0; i < 6; i++) scoreEl.append(el('line', { class: 'staff', 'aria-hidden': 'true', x1: 14, x2: width - 8, y1: TOP + i * GAP, y2: TOP + i * GAP }));
    ['T', 'A', 'B'].forEach((ch, i) => scoreEl.append(el('text', { class: 'tabclef', 'aria-hidden': 'true', x: 30, y: TOP + GAP * (1.2 + i * 1.3) + 10, 'text-anchor': 'middle' }, ch)));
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
      const label = el('text', { x: X(a) + 1, y: y - 14 }, n.label);
      link.append(label);
      link.addEventListener('click', () => Synth.pluck(OPEN[6 - n.string], 0.9));
      scoreEl.append(link);
    });
    // keep "now" in view on small screens
    if (first && wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = wrap.scrollWidth;
    first = false;
    };
    render();
    new ResizeObserver(render).observe(wrap);
  }

  /* ---------- 5. Pitch-class wheel ---------- */
  const wheel = $('#pc-wheel');
  if (wheel) {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}, text) => {
      const n = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (text != null) n.textContent = text;
      return n;
    };
    const on = new Set((wheel.dataset.on || '0,2,4,5,7,9,11').split(',').map(Number));
    const R = 96, C = 130;
    wheel.setAttribute('viewBox', '0 0 260 260');
    wheel.append(el('circle', { class: 'ring', cx: C, cy: C, r: R }));
    const poly = el('polygon', { class: 'poly' });
    wheel.append(poly);
    const pt = (i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; return [C + R * Math.cos(a), C + R * Math.sin(a)]; };
    const out = $('#pc-out');
    const paint = () => {
      poly.setAttribute('points', [...on].sort((a, b) => a - b).map((i) => pt(i).join(',')).join(' '));
      if (out) out.textContent = on.size ? [...on].sort((a, b) => a - b).map((i) => PC_NAMES[i]).join(' ') : 'no notes selected';
    };
    PC_NAMES.forEach((name, i) => {
      const [x, y] = pt(i);
      const node = el('g', { class: 'pc', role: 'button', tabindex: '0', 'aria-pressed': String(on.has(i)), 'aria-label': `Pitch class ${name}` });
      node.append(el('circle', { cx: x, cy: y, r: 17 }));
      node.append(el('text', { x, y: y + 4, 'text-anchor': 'middle' }, name));
      const toggle = () => {
        if (on.has(i)) on.delete(i); else on.add(i);
        node.setAttribute('aria-pressed', String(on.has(i)));
        Synth.pluck(60 + i, 0.9);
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
