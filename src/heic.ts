// HEIC/HEIF photos (iPhone, Android) are decoded to PNG on demand. The decoder is large, so it
// loads only when a HEIC file is actually opened.

export const isHeicName = (f: { name: string; type: string }) => /\.hei[cf]$/i.test(f.name) || /image\/hei[cf]/i.test(f.type);

export async function heicToPng(file: File): Promise<Blob> {
  const { heicTo } = await import('heic-to');
  return heicTo({ blob: file, type: 'image/png' });
}
