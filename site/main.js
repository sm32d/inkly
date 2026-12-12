// Inkly landing page: the ledger performs each job when its row opens.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  // headline marks draw themselves once fonts are in
  const h1 = document.getElementById('h1');
  const ready = () => requestAnimationFrame(() => { root.classList.add('is-ready'); h1.classList.add('go'); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ready); else ready();

  // ---- ledger ----
  // Each job: when the class t1, t2... lands on its stage, CSS plays the next beat.
  const JOBS = {
    sign:  { steps: [300, 900, 2600], end: 3300 },
    order: { steps: [500, 1100, 2200], end: 2800 },
    merge: { steps: [600, 1700], end: 2400 },
    mark:  { steps: [500, 1400, 2300], end: 3000 },
    crop:  { steps: [600, 1700], end: 2300 },
    pages: { steps: [500, 1100, 1700, 2400], end: 2900 },
  };
  const order = Object.keys(JOBS);
  const rows = {};
  order.forEach((k) => {
    const el = document.querySelector(`[data-job="${k}"]`);
    rows[k] = { el, btn: el.querySelector('button'), panel: el.querySelector('.job-p'), stage: el.querySelector('.stage'), t: el.querySelector('[data-t]') };
  });

  let timers = [];
  let raf = 0;
  let touched = false;
  let current = null;

  const fmt = (ms) => {
    const s = Math.min(ms, 59999) / 1000;
    return '0:' + String(Math.floor(s)).padStart(2, '0') + '.' + Math.floor((s % 1) * 10);
  };
  const clear = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); };
  const setClasses = (stage, n) => { for (let i = 1; i <= 4; i++) stage.classList.toggle('t' + i, i <= n); };

  function close(k) {
    const r = rows[k];
    r.el.classList.remove('open');
    r.btn.setAttribute('aria-expanded', 'false');
    r.panel.inert = true;
  }

  function open(k, { play = true } = {}) {
    clear();
    if (current && current !== k) close(current);
    current = k;
    const r = rows[k], job = JOBS[k];
    r.el.classList.add('open');
    r.btn.setAttribute('aria-expanded', 'true');
    r.panel.inert = false;
    setClasses(r.stage, 0);

    if (reduce || !play) {
      setClasses(r.stage, 4);
      r.t.textContent = fmt(job.end);
      return;
    }
    const start = performance.now();
    const tick = () => {
      const e = Math.min(performance.now() - start, job.end);
      r.t.textContent = fmt(e);
      if (e < job.end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // two frames so the reset state paints before the first beat
    job.steps.forEach((ms, i) => timers.push(setTimeout(() => setClasses(r.stage, i + 1), ms)));
    timers.push(setTimeout(() => {
      r.t.textContent = fmt(job.end);
      if (!touched) {
        const next = order[order.indexOf(k) + 1];
        if (next) timers.push(setTimeout(() => !touched && open(next), 1400));
      }
    }, job.end));
  }

  order.forEach((k) => {
    rows[k].btn.addEventListener('click', () => {
      touched = true;
      if (current === k && !rows[k].panel.inert) { clear(); close(k); current = null; return; }
      open(k);
    });
  });

  // start the show shortly after load; if the ledger is off-screen wait until it is seen
  const ledger = document.getElementById('ledger');
  const begin = () => !touched && open('sign');
  if (reduce) open('sign', { play: false });
  else {
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); setTimeout(begin, 900); }
    }, { threshold: 0.35 });
    io.observe(ledger);
  }

  // ---- page counter ----
  const pn = document.getElementById('pg-n');
  const secs = [...document.querySelectorAll('[data-page]')];
  const po = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) pn.textContent = e.target.dataset.page; });
  }, { rootMargin: '-45% 0px -50% 0px' });
  secs.forEach((s) => po.observe(s));

  // ---- draw marks on entries when seen ----
  const eo = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('go'); eo.unobserve(e.target); } }), { threshold: 0.35 });
  document.querySelectorAll('.entry').forEach((e) => eo.observe(e));

  // ---- footer heart draws once it is fully on screen ----
  const heart = document.querySelector('.sg-heart');
  const ho = new IntersectionObserver(([e]) => { if (e.isIntersecting) { heart.classList.add('go'); ho.disconnect(); } }, { threshold: 1 });
  ho.observe(heart);

  // ---- copy link ----
  document.querySelectorAll('[data-url]').forEach((copy) => copy.addEventListener('click', async () => {
    const label = copy.textContent;
    try { await navigator.clipboard.writeText(copy.dataset.url); copy.textContent = 'Link copied'; }
    catch { copy.textContent = copy.dataset.url; }
    setTimeout(() => { copy.textContent = label; }, 2200);
  }));
})();
