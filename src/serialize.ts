// Turn an open document into a file's bytes, so it can travel (a new window, the recovery store) and open again with
// its marks still editable. PDFs keep their marks as real annotations; images are baked to a PNG.
import type { Doc } from './types';
import { baseName } from './util';
import { exportFlattened, exportPdf } from './pdfdoc';
import { exportImage } from './imgdoc';

export async function serializeDoc(d: Doc): Promise<{ bytes: Uint8Array; name: string }> {
  if (d.kind === 'image') return { bytes: new Uint8Array(await (await exportImage(d, 'png', 1)).arrayBuffer()), name: `${baseName(d.name)}.png` };
  try {
    return { bytes: await exportPdf(d, undefined, { keepRedactions: true }), name: d.name };
  } catch (e: any) {
    // A protected PDF can't be copied as it is, so fall back to a flattened copy.
    if (!/encrypt/i.test(String(e?.message))) throw e;
    return { bytes: await exportFlattened(d, 2, 0.8), name: d.name };
  }
}
