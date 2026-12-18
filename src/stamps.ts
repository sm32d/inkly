// The stamp library: ready-made stamps for Approved, Draft and so on, plus a date stamp.
export interface StampDef { id: string; label: string; color: string }

export const STAMPS: StampDef[] = [
  { id: 'approved', label: 'APPROVED', color: '#1b7f3b' },
  { id: 'rejected', label: 'REJECTED', color: '#c62828' },
  { id: 'draft', label: 'DRAFT', color: '#1d4ed8' },
  { id: 'confidential', label: 'CONFIDENTIAL', color: '#c62828' },
  { id: 'reviewed', label: 'REVIEWED', color: '#17806e' },
  { id: 'final', label: 'FINAL', color: '#10211d' },
  { id: 'void', label: 'VOID', color: '#c62828' },
];

/** Today's date as people write it in their own locale, for example "18 Dec 2026". */
export function dateText(d = new Date(), locale?: string): string {
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The date stamp: today's date, in a neutral dark ink. */
export const dateStamp = (d = new Date(), locale?: string): StampDef => ({ id: 'date', label: dateText(d, locale).toUpperCase(), color: '#10211d' });
