/** SCRUM-132: the photo size hint (a hint only; it never blocks an order). */
import { describe, expect, it } from 'vitest';
import { MIN_PHOTO_LONG_EDGE, PHOTO_NOTE, photoHint } from '../../src/lib/photo-hint';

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
