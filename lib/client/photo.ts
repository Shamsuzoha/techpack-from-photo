// Gets a photo ready in the browser: the right way up, a sensible size, and a JPEG.
// Redrawing the picture also drops the data a camera hides in the file, such as where it was taken.

export class PhotoError extends Error {}

const MAX_FILE = 30 * 1024 * 1024;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new PhotoError("We couldn't open that picture. Try a JPG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(source: ImageBitmap | HTMLImageElement, maxEdge: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoError("This browser can't prepare the photo.");
  context.fillStyle = '#ffffff'; // transparent PNGs get a white ground, as JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PhotoError("This browser can't prepare the photo."))), 'image/jpeg', quality));

export interface Prepared { upload: Blob; preview: string; width: number; height: number }

/** A copy to send (up to 1568 px, the most the AI makes use of) and a smaller one to keep on screen. */
export async function prepare(file: Blob): Promise<Prepared> {
  if (file.type && !file.type.startsWith('image/')) throw new PhotoError('That file is not a picture. Try a JPG or PNG.');
  if (file.size > MAX_FILE) throw new PhotoError('That photo is over 30 MB. Try a smaller one.');
  const source = await decode(file);
  if (Math.min(source.width, source.height) < 200) throw new PhotoError('That picture is too small to read. Use one at least 200 pixels wide.');
  const big = draw(source, 1568);
  const small = draw(source, 900);
  if ('close' in source) source.close();
  return { upload: await toBlob(big, 0.86), preview: small.toDataURL('image/jpeg', 0.8), width: small.width, height: small.height };
}

/** Bytes of a data URL, for putting a picture into a file. */
export function dataUrlBytes(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** An SVG drawn onto a canvas and saved as a PNG. */
export async function svgToPng(svg: string, width: number, height: number, scale = 2): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('no png');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(bytes: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
