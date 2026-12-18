// Help page: highlights where you are in the contents, opens the FAQ entry a link points to, and filters the guide as you type.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Open the FAQ entry a link points to (and jump to it).
  const openHash = () => {
    const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && el.matches('details')) el.open = true;
  };
  addEventListener('hashchange', openHash);
  openHash();

  // Contents: mark the section being read.
  const links = $$('#toc a');
  const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const heads = $$('.doc h2[id], .doc h3[id]').filter((h) => byId.has(h.id));
  const spy = () => {
    let cur = heads[0];
    for (const h of heads) if (h.getBoundingClientRect().top <= 120) cur = h;
    links.forEach((a) => a.removeAttribute('aria-current'));
    if (cur) byId.get(cur.id).setAttribute('aria-current', 'true');
  };
  let raf = 0;
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(spy); }, { passive: true });
  spy();

  // Search: hide sections and FAQ entries that don't contain every word typed.
  const input = $('#q');
  const none = $('#none');
  const secs = $$('.doc-sec');
  const norm = (s) => s.toLowerCase();
  input.addEventListener('input', () => {
    const words = norm(input.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const sec of secs) {
      const faqs = $$('.faq', sec);
      let any;
      if (!words.length) {
        faqs.forEach((f) => (f.hidden = false));
        any = true;
      } else if (faqs.length) {
        faqs.forEach((f) => {
          const t = norm(f.textContent);
          f.hidden = !words.every((w) => t.includes(w));
          if (!f.hidden) f.open = true;
        });
        any = faqs.some((f) => !f.hidden);
      } else {
        const t = norm(sec.textContent);
        any = words.every((w) => t.includes(w));
      }
      sec.hidden = !any;
      if (any) shown++;
      const li = byId.get(sec.querySelector('h2').id)?.closest('li');
      if (li) li.hidden = !any;
    }
    none.hidden = shown > 0;
  });
})();
