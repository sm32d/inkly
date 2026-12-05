import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

const SECTIONS: [string, string][] = [
  ['1. Parties and premises', 'This agreement is made between Mara Okafor ("Landlord") and Jonas Weber ("Tenant") for the residential unit at 14 Alder Street, Unit 3B, effective 1 March 2027. The premises include one assigned storage locker and shared laundry access on the ground floor.'],
  ['2. Term', 'The lease runs for twelve months from the effective date and renews month to month afterwards unless either party gives sixty days written notice. Early termination requires a written agreement signed by both parties.'],
  ['3. Rent and payment', 'Tenant shall pay $1,850.00 per month, due on the first day of each month, by bank transfer to the account named in Schedule A. A late fee of $45 applies after the fifth day of the month.'],
  ['4. Deposit', 'A security deposit of $1,850.00 is held for the term of the lease and returned within 21 days of move-out, less documented damages beyond ordinary wear.'],
  ['5. Utilities', 'Tenant pays electricity and internet. Landlord pays water, heating and waste collection. Meter readings are recorded on the move-in checklist.'],
  ['6. Use of premises', 'The unit is for residential use by Tenant and up to one additional occupant. Subletting needs prior written consent. Quiet hours are 22:00 to 07:00.'],
  ['7. Maintenance', 'Tenant reports defects promptly. Landlord repairs structural, plumbing and heating faults within a reasonable time. Tenant is responsible for minor upkeep such as light bulbs and smoke alarm batteries.'],
  ['8. Entry', 'Landlord may enter with 24 hours notice for repairs or inspection, or at any time in an emergency.'],
  ['9. Pets', 'One cat or one small dog under 12 kg is allowed with a pet deposit of $250. Tenant is responsible for any damage and must keep common areas clean.'],
  ['10. Parking and storage', 'Tenant may use one marked parking space in the rear lot. Bicycles are stored in the locker or the shared rack, never in stairwells or corridors. Vehicles must be insured and in working order.'],
  ['11. Insurance', 'Tenant is advised to carry renter’s insurance covering personal property and liability of at least $100,000. Landlord’s insurance does not cover Tenant’s belongings.'],
  ['12. Smoking', 'Smoking and vaping are not permitted inside the unit, in common areas or within five metres of any entrance.'],
  ['13. Moving out', 'Tenant returns all keys on the last day and leaves the unit broom clean. A joint inspection is arranged within three days of the end of the tenancy, and the deposit is settled afterwards.'],
  ['14. Notices', 'Notices are given in writing by email to the addresses in Schedule A or by hand delivery. A notice sent by email counts as received on the next business day.'],
  ['15. Governing law', 'This agreement is governed by the laws of the state where the premises are located, and any dispute is first raised in good faith between the parties before any formal step is taken.'],
  ['16. Entire agreement', 'This document and its schedules are the whole agreement between the parties. Changes must be made in writing and signed by both. If one clause is found unenforceable, the rest remains in effect.'],
  ['17. Signatures', 'By signing below, both parties accept the terms on pages 1 to 3. Each party keeps a signed copy.'],
];

function wrap(text: string, font: PDFFont, size: number, max: number) {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(t, size) > max) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

export async function samplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Residential Lease Agreement');
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.1);
  let page: PDFPage = doc.addPage([612, 792]);
  let y = 792 - 72;
  const header = (p: PDFPage, n: number) => {
    p.drawText('14 Alder Street, Unit 3B', { x: 58, y: 36, size: 9, font: reg, color: rgb(0.4, 0.4, 0.4) });
    p.drawText(`Page ${n}`, { x: 612 - 58 - 30, y: 36, size: 9, font: reg, color: rgb(0.4, 0.4, 0.4) });
  };
  page.drawText('Residential Lease Agreement', { x: 58, y, size: 24, font: bold, color: ink });
  y -= 34;
  let n = 1;
  header(page, n);
  for (const [title, body] of SECTIONS) {
    const lines = wrap(body, reg, 11, 496);
    const need = 30 + lines.length * 16;
    if (y - need < 70) {
      page = doc.addPage([612, 792]);
      n++;
      header(page, n);
      y = 792 - 72;
    }
    page.drawText(title, { x: 58, y, size: 13, font: bold, color: ink });
    y -= 20;
    for (const l of lines) {
      page.drawText(l, { x: 58, y, size: 11, font: reg, color: rgb(0.2, 0.2, 0.2) });
      y -= 16;
    }
    y -= 12;
  }
  return doc.save();
}

export async function sampleImage(): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1000;
  const x = c.getContext('2d')!;
  const sky = x.createLinearGradient(0, 0, 0, 640);
  sky.addColorStop(0, '#9cc9e8');
  sky.addColorStop(1, '#eaf3f0');
  x.fillStyle = sky;
  x.fillRect(0, 0, 1600, 1000);
  x.fillStyle = '#f6d36b';
  x.beginPath();
  x.arc(1240, 190, 80, 0, 7);
  x.fill();
  x.fillStyle = '#7fae95';
  x.beginPath();
  x.moveTo(0, 640);
  x.bezierCurveTo(300, 420, 560, 560, 820, 470);
  x.bezierCurveTo(1100, 380, 1360, 560, 1600, 450);
  x.lineTo(1600, 1000);
  x.lineTo(0, 1000);
  x.fill();
  x.fillStyle = '#4f8c73';
  x.fillRect(0, 700, 1600, 300);
  x.fillStyle = '#efe6d6';
  x.fillRect(560, 470, 480, 260);
  x.fillStyle = '#a84e3c';
  x.beginPath();
  x.moveTo(520, 480);
  x.lineTo(800, 330);
  x.lineTo(1080, 480);
  x.fill();
  x.fillStyle = '#5b7a9a';
  for (const px of [610, 720, 880, 960]) x.fillRect(px, 540, 70, 90);
  x.fillStyle = '#6b4a35';
  x.fillRect(780, 600, 70, 130);
  return new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
}
