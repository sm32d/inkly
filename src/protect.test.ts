import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';

// Inkly writes password-protected copies with pdf-lib's AES-256 encryption (the @cantoo fork, installed under the name pdf-lib).
async function sample(): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  doc.addPage([200, 100]).drawText('secret');
  return doc;
}

describe('password-protected save', () => {
  it('needs the password to read back, and opens with it', async () => {
    const doc = await sample();
    doc.encrypt({ userPassword: 'open sesame', ownerPassword: 'owner-only' });
    const bytes = await doc.save({ useObjectStreams: false });
    expect(new TextDecoder('latin1').decode(bytes)).toContain('/Encrypt');
    await expect(PDFDocument.load(bytes)).rejects.toThrow(/encrypt/i);
    await expect(PDFDocument.load(bytes, { password: 'wrong' })).rejects.toThrow();
    const back = await PDFDocument.load(bytes, { password: 'open sesame' });
    expect(back.getPageCount()).toBe(1);
  });

  it('copies pages out of a protected file when given its password', async () => {
    const doc = await sample();
    doc.encrypt({ userPassword: 'pw', ownerPassword: 'own' });
    const bytes = await doc.save({ useObjectStreams: false });
    const src = await PDFDocument.load(bytes, { password: 'pw' });
    const out = await PDFDocument.create();
    const [page] = await out.copyPages(src, [0]);
    out.addPage(page);
    const plain = await out.save();
    expect(new TextDecoder('latin1').decode(plain)).not.toContain('/Encrypt');
    expect((await PDFDocument.load(plain)).getPageCount()).toBe(1);
  });
});
