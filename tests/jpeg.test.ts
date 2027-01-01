import { describe, expect, it } from 'vitest';
import { jpegSize } from '@/lib/jpeg';
import { jpeg } from './helpers/jpeg';

describe('reading the size of a JPEG', () => {
  it('finds width and height in the frame header', () => {
    expect(jpegSize(jpeg(1200, 900))).toEqual({ width: 1200, height: 900 });
    expect(jpegSize(jpeg(1, 65535))).toEqual({ width: 1, height: 65535 });
  });

  it('reads a progressive JPEG too', () => {
    expect(jpegSize(jpeg(640, 480, 0xc2))).toEqual({ width: 640, height: 480 });
  });

  it('skips the blocks that come before the frame header', () => {
    const exif = new Uint8Array([0xff, 0xe1, 0x00, 0x08, 1, 2, 3, 4, 5, 6]);
    expect(jpegSize(jpeg(800, 600, 0xc0, exif))).toEqual({ width: 800, height: 600 });
  });

  it('refuses anything that is not a JPEG', () => {
    expect(jpegSize(new Uint8Array())).toBeNull();
    expect(jpegSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]))).toBeNull(); // PNG
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });

  it('refuses a file that is cut off, has no size, or lies about its blocks', () => {
    expect(jpegSize(jpeg(800, 600).slice(0, 24))).toBeNull();
    expect(jpegSize(jpeg(0, 600))).toBeNull();
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa]))).toBeNull();
    // image data that starts before any frame header
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 5, 6, 0xff, 0xd9, 0, 0]))).toBeNull();
  });

  it('never runs past the end of a file whose block length points beyond it', () => {
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
});
