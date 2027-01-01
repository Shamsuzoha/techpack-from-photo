/** The smallest bytes that look like a JPEG of the given size: start marker, an app block, a frame header. */
export function jpeg(width: number, height: number, frame = 0xc0, before = new Uint8Array()): Uint8Array {
  const app = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof = [0xff, frame, 0x00, 0x11, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return new Uint8Array([0xff, 0xd8, ...app, ...before, ...sof, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0, 0]);
}
