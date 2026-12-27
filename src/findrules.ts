// Matching for Help → Find a feature: plain words in, commands out. No DOM, so it is unit-tested.

/** Everyday words people use for each command, beyond what its label says. Keyed by label. */
const PHRASES: Record<string, string> = {
  'Open…': 'open a file pdf image picture photo browse load',
  'Open sample PDF': 'try example demo practice sample',
  'Print…': 'print paper printer hard copy',
  'Split into several files…': 'split divide cut separate extract pages break up smaller parts range chunks',
  'Extract pages…': 'save selected pages save this page',
  'Remove password…': 'save without the password unlock decrypted',
  'Copy to document…': 'send pages another tab',
  'Insert files here…': 'insert pages from a pdf append photos images',
  'Merge PDFs and images…': 'merge combine join add append pdfs together second file',
  'Find…': 'search look for word text locate in document',
  'Recognise text in scans (OCR)': 'ocr scan scanned photo image text searchable copy recognise read selectable',
  'Redact': 'redact name names black out blackout hide remove censor cover private sensitive confidential blank permanently',
  'Highlight': 'highlight marker colour mark text yellow',
  'Underline': 'underline line under text',
  'Strikethrough': 'strike cross out delete text line through',
  'Text box': 'add text type write annotate label comment words',
  'Type on page': 'fill form fields type in form complete fill in blanks',
  'Draw': 'draw pen freehand sketch scribble handwriting ink',
  'Rectangle': 'box rectangle square frame outline shape',
  'Ellipse': 'circle oval ellipse shape round',
  'Line': 'line straight shape',
  'Arrow': 'arrow point pointer shape',
  'Sticky note': 'note comment sticky annotation remark balloon',
  'Stamp': 'stamp approved draft rejected confidential date seal',
  'Sign…': 'sign signature sign document autograph',
  'Undo': 'undo revert mistake go back',
  'Redo': 'redo again',
  'Delete selected mark': 'delete remove erase mark annotation',
  'Delete selected pages': 'delete remove pages drop discard',
  'Select all pages': 'select all pages every',
  'Zoom in': 'zoom bigger larger magnify enlarge',
  'Zoom out': 'zoom smaller reduce shrink',
  'Fit width': 'fit width zoom page window',
  'Actual size': 'actual size 100 percent reset zoom',
  'Continuous scroll': 'scroll continuous view pages',
  'One page at a time': 'single page view one',
  'Theme': 'theme dark light mode colour appearance night',
  'Manage themes…': 'themes custom appearance',
  'New window': 'new window another second',
  'Move tab to new window': 'move tab window separate',
  'Close tab': 'close tab file',
  'Show sidebar': 'sidebar thumbnails panel pages',
  'Contents': 'contents outline bookmarks table headings navigate',
  'Marks': 'marks list annotations all comments',
  'Pages': 'thumbnails pages reorder rotate move',
  'Keyboard shortcuts': 'keyboard shortcuts keys hotkeys',
  'Help and FAQ': 'help faq guide how manual questions',
  'Rotate': 'rotate turn sideways landscape upside',
  'Export': 'save export copy download share send smaller flatten',
  'Create a signature…': 'sign signature draw handwritten',
  'Type your name…': 'sign signature typed name keyboard font',
  'Use a photo of your signature…': 'sign signature photo picture camera scan paper',
  'Create initials…': 'initials draw sign short',
  'Type your initials…': 'initials typed sign short',
  'Add today’s date': 'date today signed dated time',
};

const STOP = new Set('a an the to of for in on my me i how do can you want need would like with and or is it this that from be some make get put into at by'.split(' '));
/** Lower-case word stems: "signing", "signed" and "signs" all become "sign". */
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, (m, _x, i: number) => (i >= 3 ? '' : m));
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);

export interface Found {
  label: string;
  path: string;
  icon?: string;
  kbd?: string;
  disabled?: boolean;
  run: () => void;
}

/** Score each command against the query: label words count most, everyday phrases next, the menu it lives in last. Best matches first. */
export function search(q: string, all: Found[]): Found[] {
  const qs = words(q);
  if (!qs.length) return [];
  const scored: [number, Found][] = [];
  for (const f of all) {
    const lab = new Set(words(f.label));
    const phr = new Set(words(PHRASES[f.label] ?? ''));
    const path = new Set(words(f.path));
    let score = 0;
    for (const w of qs) {
      const near = (s: Set<string>) => [...s].some((x) => x === w || (w.length > 2 && x.startsWith(w)) || (x.length > 3 && w.startsWith(x)));
      if (near(lab)) score += 3;
      else if (near(phr)) score += 2;
      else if (near(path)) score += 1;
      }
    if (score > 0) scored.push([score, f]);
  }
  const seen = new Set<string>();
  return scored
    .sort((a, b) => b[0] - a[0] || Number(!!a[1].disabled) - Number(!!b[1].disabled))
    .map((s) => s[1])
    .filter((f) => !seen.has(f.label) && !!seen.add(f.label))
    .slice(0, 6);
}

