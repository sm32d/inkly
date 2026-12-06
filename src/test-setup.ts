// Minimal DOM stand-in for Node. pdfannots.ts measures text on a scratch canvas; a fixed-width
// measureText is enough because the tests only need wrapping to be deterministic.
const ctx = {
  font: '',
  fillStyle: '#000',
  measureText: (s: string) => ({ width: s.length * 8 }),
};

(globalThis as any).document = {
  createElement: (tag: string) => {
    if (tag !== 'canvas') throw new Error(`test stub: no <${tag}>`);
    return { width: 0, height: 0, getContext: () => ctx };
  },
};
