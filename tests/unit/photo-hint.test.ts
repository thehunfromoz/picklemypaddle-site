/** SCRUM-132: the photo size hint (a hint only; it never blocks an order). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { imageSize, MIN_PHOTO_LONG_EDGE, PHOTO_NOTE, photoHint, SIZE_HEADER_BYTES } from '../../src/lib/photo-hint';
import { solidPng } from '../e2e/helpers/orders';

const jpeg = { name: 'paddle.jpg', type: 'image/jpeg' };

describe('photoHint', () => {
  it('the threshold is 1200 px on the long edge, and the note says the same number', () => {
    expect(MIN_PHOTO_LONG_EDGE).toBe(1200);
    expect(PHOTO_NOTE).toContain('at least 1,200 pixels on the long side');
    expect(PHOTO_NOTE).toContain('HEIC files can’t be uploaded');
  });

  it('a photo under 1200 px on its long edge gets the hint with its own size', () => {
    expect(photoHint(jpeg, { width: 640, height: 480 })).toEqual({
      kind: 'small',
      text: 'This photo is small (640 × 480 pixels), so we may not see the paddle’s face clearly. If you can, choose a bigger copy, at least 1,200 pixels on the long side. You can still send it as it is.',
    });
    expect(photoHint(jpeg, { width: 1199, height: 900 })?.kind).toBe('small');
    expect(photoHint(jpeg, { width: 602, height: 903 })?.kind).toBe('small'); // PMP-6AMEC's back
  });

  it('1200 px or more on the long edge, either way round, gets none', () => {
    expect(photoHint(jpeg, { width: 1200, height: 900 })).toBeNull();
    expect(photoHint(jpeg, { width: 900, height: 1200 })).toBeNull();
    expect(photoHint(jpeg, { width: 5712, height: 4284 })).toBeNull();
  });

  it('a HEIC, by its type or only by its name, gets the export advice whatever its size', () => {
    for (const f of [{ name: 'IMG_1.HEIC', type: '' }, { name: 'x', type: 'image/heic' }, { name: 'x.heif', type: 'application/octet-stream' }, { name: 'x', type: 'image/heif-sequence' }]) {
      const h = photoHint(f, null);
      expect(h?.kind, JSON.stringify(f)).toBe('heic');
      expect(h?.text).toContain('File → Export → Export 1 Photo');
    }
  });

  it('a size the browser could not read gives no hint', () => {
    expect(photoHint(jpeg, null)).toBeNull();
    expect(photoHint(jpeg, { width: 0, height: 0 })).toBeNull();
    expect(photoHint(jpeg, { width: NaN, height: 10 })).toBeNull();
  });
});

// The size is read from the first bytes, never by decoding (a 48 MP decode is about 190 MB on a phone).
describe('imageSize (from the header only)', () => {
  const head = (b: Uint8Array) => b.subarray(0, SIZE_HEADER_BYTES);
  const fixture = (f: string) => new Uint8Array(readFileSync(join(process.cwd(), 'tests/e2e/fixtures', f)));

  it('a phone JPEG with its EXIF, as stored (orientation is not applied: only the long edge matters)', () => {
    expect(imageSize(head(fixture('camera-portrait-exif6.jpg')))).toEqual({ width: 5712, height: 4284 });
    expect(imageSize(head(fixture('camera-landscape-exif1.jpg')))).toEqual({ width: 5712, height: 4284 });
  });

  it('a PNG', () => {
    expect(imageSize(new Uint8Array(solidPng(640, 480)))).toEqual({ width: 640, height: 480 });
  });

  it('a WebP, in each of its three forms', () => {
    const riff = (chunk: string, body: number[]) => new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBP'), ...Buffer.from(chunk), 0, 0, 0, 0, ...body, ...new Array(16).fill(0)]);
    // VP8 (lossy): a key frame's start code, then 14-bit width and height.
    expect(imageSize(riff('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 640 & 0xff, 640 >> 8, 480 & 0xff, 480 >> 8]))).toEqual({ width: 640, height: 480 });
    // VP8L (lossless): 0x2f, then width-1 and height-1 in 14 bits each.
    const bits = (640 - 1) | ((480 - 1) << 14);
    expect(imageSize(riff('VP8L', [0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, (bits >>> 24) & 0xff]))).toEqual({ width: 640, height: 480 });
    // VP8X (extended): flags, then the canvas width-1 and height-1 in 24 bits each.
    expect(imageSize(riff('VP8X', [0, 0, 0, 0, 0x7f, 0x02, 0x00, 0xdf, 0x01, 0x00]))).toEqual({ width: 640, height: 480 });
  });

  it('anything else, a header cut short, or zero sizes give null', () => {
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(imageSize(new Uint8Array(Buffer.from('not an image at all, just some words')))).toBeNull();
    expect(imageSize(head(fixture('camera-portrait-exif6.jpg')).subarray(0, 40))).toBeNull(); // the frame header comes later
    expect(imageSize(new Uint8Array(solidPng(640, 480)).subarray(0, 20))).toBeNull();
    const zero = new Uint8Array(solidPng(1, 1));
    zero.set([0, 0, 0, 0], 16);
    expect(imageSize(zero)).toBeNull();
  });
});
