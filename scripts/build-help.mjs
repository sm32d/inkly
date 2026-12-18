// Builds the website's "Help and FAQ" page (site/help/index.html) from docs/USER_GUIDE.md, so the guide in the
// repo and the guide on inkly.sume.uk are one source. Run `npm run site:help` after editing the guide; CI checks
// that the committed page is up to date.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'https://github.com/sm32d/inkly';
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const md = readFileSync(join(root, 'docs/USER_GUIDE.md'), 'utf8').replace(/\r\n/g, '\n');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Width and height of a PNG, so the browser can reserve space before the picture loads. */
function pngSize(file) {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const marked = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      const id = slug(html);
      return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section">#</a>${html}</h${depth}>\n`;
    },
    image({ href, text }) {
      const src = join(root, 'docs', href);
      const { w, h } = pngSize(src);
      const name = href.split('/').pop();
      mkdirSync(join(root, 'site/assets/help'), { recursive: true });
      copyFileSync(src, join(root, 'site/assets/help', name));
      return `<img src="/assets/help/${name}" alt="${esc(text)}" width="${w}" height="${h}" loading="lazy">`;
    },
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (href.startsWith('#')) return `<a href="${href}">${text}</a>`;
      if (!/^https?:/.test(href)) href = `${REPO}/blob/main/docs/${href}`; // other docs live in the repo
      return `<a href="${href}" rel="noopener">${text}</a>`;
    },
    table(token) {
      const head = token.header.map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`).join('');
      const body = token.rows.map((r) => `<tr>${r.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join('')}</tr>`).join('\n');
      return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>\n${body}\n</tbody></table></div>\n`;
    },
  },
});

// Split the guide into its sections. The title and the Contents list are replaced by the page's own header and sidebar.
const body = md.replace(/^# .*\n+/, '').replace(/## Contents\n[\s\S]*?\n(?=## )/, '');
const intro = body.split(/\n(?=## )/)[0].trim();
const sections = body
  .split(/\n(?=## )/)
  .slice(1)
  .map((s) => {
    const title = s.match(/^## (.*)/)[1];
    return { title, id: slug(title), src: s.replace(/^## .*\n+/, '') };
  });

function renderSection(s) {
  if (s.id === 'limits-and-faq') return renderFaq(s.src);
  const tokens = marked.lexer(s.src);
  // Sub-headings (###) become entries under their section in the sidebar.
  s.subs = tokens.filter((t) => t.type === 'heading' && t.depth === 3).map((t) => ({ title: plain(marked.parseInline(t.text)), id: slug(marked.parseInline(t.text)) }));
  return marked.parser(tokens);
}

/** Each bold lead-in question becomes a collapsible entry. */
function renderFaq(src) {
  const blocks = src.split(/\n{2,}/);
  const items = [];
  for (const b of blocks) {
    const m = /^\*\*(.+?)\*\*\s*([\s\S]*)$/.exec(b);
    if (m) items.push({ q: m[1], a: [m[2]] });
    else if (items.length) items.at(-1).a.push(b);
    else items.push({ lead: b });
  }
  const lead = items.filter((i) => i.lead).map((i) => marked.parse(i.lead)).join('');
  const qa = items.filter((i) => i.q).map((i) => `<details class="faq" id="${slug(i.q)}"><summary>${marked.parseInline(i.q)}</summary><div class="faq-a">${marked.parse(i.a.join('\n\n'))}</div></details>`).join('\n');
  return lead + qa;
}

const rendered = sections.map((s) => {
  const html = renderSection(s); // also collects the section's sub-headings into s.subs
  return { ...s, html };
});
const introHtml = marked.parse(intro);

const toc = rendered
  .map((s) => {
    const subs = (s.subs ?? []).map((x) => `<li><a href="#${x.id}">${esc(x.title)}</a></li>`).join('');
    return `<li><a href="#${s.id}">${esc(s.title)}</a>${subs ? `<ul>${subs}</ul>` : ''}</li>`;
  })
  .join('\n');

const main = rendered.map((s) => `<section id="sec-${s.id}" class="doc-sec" aria-labelledby="${s.id}">\n<h2 id="${s.id}"><a class="anchor" href="#${s.id}" aria-label="Link to this section">#</a>${esc(s.title)}</h2>\n${s.html}</section>`).join('\n');

const page = `<!doctype html>
<!-- Generated from docs/USER_GUIDE.md by scripts/build-help.mjs. Edit the guide, then run: npm run site:help -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Help and FAQ · Inkly</title>
<meta name="description" content="How to use Inkly: open files, mark up, redact, sign, edit pages, work with images, save and print. Plus answers to common questions.">
<meta name="theme-color" content="#dfe9e6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1815" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="https://inkly.sume.uk/help/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:title" content="Inkly help and FAQ">
<meta property="og:description" content="How to use Inkly, with answers to common questions.">
<meta property="og:url" content="https://inkly.sume.uk/help/">
<link rel="preload" href="/assets/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/help/help.css">
</head>
<body class="help">
<a class="skip" href="#doc">Skip to the guide</a>

<header class="top">
  <a class="brand" href="/" aria-label="Inkly home"><img src="/assets/img/icon.svg" alt="" width="28" height="28"><span>Inkly</span></a>
  <nav aria-label="Site">
    <a href="/#real">The app</a>
    <a href="/#privacy">Privacy</a>
    <a href="/help/" aria-current="page">Help &amp; FAQ</a>
    <a href="${REPO}">Source</a>
    <a class="btn btn-sm" href="/#download">Download</a>
  </nav>
</header>

<div class="doc-shell">
  <aside class="doc-side" aria-label="Guide contents">
    <label class="doc-search"><span class="sr">Search the guide</span><input id="q" type="search" placeholder="Search the guide" autocomplete="off"></label>
    <nav id="toc" aria-label="On this page">
      <ul>
${toc}
      </ul>
    </nav>
  </aside>

  <main id="doc" class="doc">
    <p class="doc-eyebrow mono">HELP AND FAQ · INKLY ${esc(version)}</p>
    <h1>How to use Inkly</h1>
    <div class="doc-intro">${introHtml}</div>
    <p id="none" class="doc-none" hidden>Nothing in the guide matches that. Try a shorter word, or <a href="${REPO}/issues">ask on GitHub</a>.</p>
${main}
    <p class="doc-foot">Found a mistake or something missing? <a href="${REPO}/issues" rel="noopener">Tell us on GitHub</a>. This page is the same guide as <a href="${REPO}/blob/main/docs/USER_GUIDE.md" rel="noopener">docs/USER_GUIDE.md</a> in the source.</p>
  </main>
</div>

<footer class="foot">
  <div class="wrap foot-in">
    <span>Made with
      <svg class="sg-heart" viewBox="0 0 40 34" role="img" aria-label="love"><path pathLength="1" d="M18.5 28C11 23 3.5 17.5 3.5 10.8C3.5 6.5 6.6 3.8 10.4 3.8C14 3.8 16.9 6.2 18 10.5C19.6 5.8 22.8 3.4 26.4 3.6C30.2 3.8 33 6.8 32.8 11C32.5 18.5 23 24.5 14 31.5"/><circle cx="33.5" cy="27.5" r="3.2"/></svg>
      in Singapore by <a href="https://sume.uk">SuMe</a> · GPL v3</span>
    <nav aria-label="Footer">
      <a href="${REPO}">Source</a>
      <a href="/help/">Help &amp; FAQ</a>
      <a href="/third-party/">Third-party software</a>
      <a href="${REPO}/issues">Report a bug</a>
      <a href="${REPO}/releases">All releases</a>
    </nav>
  </div>
</footer>
<script src="/help/help.js"></script>
</body>
</html>
`;

mkdirSync(join(root, 'site/help'), { recursive: true });
writeFileSync(join(root, 'site/help/index.html'), page);
console.log(`site/help/index.html written (${rendered.length} sections)`);
