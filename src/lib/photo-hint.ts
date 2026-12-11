/**
 * SCRUM-132: tell the customer, after they choose a photo, when it is too small to judge the paddle's
 * face, or is a HEIC we can't take, and what to send instead. A hint only: it never blocks an order,
 * and the order rules (src/lib/order-rules.ts) are unchanged.
 */

/** Photos smaller than this on their long edge get the hint. The static note uses the same number. */
export const MIN_PHOTO_LONG_EDGE = 1200;

export type PhotoHint = { kind: 'small' | 'heic'; text: string };

const number = (n: number) => n.toLocaleString('en-AU');

export const PHOTO_NOTE =
  `Send each photo full size, at least ${number(MIN_PHOTO_LONG_EDGE)} pixels on the long side. ` +
  'On a computer, export it from Photos as a JPEG at Full Size; HEIC files can’t be uploaded.';

const isHeic = (file: { name: string; type: string }) =>
  /^image\/hei[cf](-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name);

/**
 * The hint for a chosen photo. `size` is its width and height, or null when the browser couldn't read
 * them (then there is no size hint: nothing else changes).
 */
export function photoHint(file: { name: string; type: string }, size: { width: number; height: number } | null): PhotoHint | null {
  if (isHeic(file)) {
    return {
      kind: 'heic',
      text:
        'This is a HEIC photo, which we can’t take. On a Mac, open it in Photos and choose File → Export → Export 1 Photo, ' +
        'with Photo Kind JPEG and Size Full Size. On an iPhone, choose the photo from this page and it is sent as a JPEG.',
    };
  }
  if (!size || !(size.width > 0) || !(size.height > 0)) return null;
  if (Math.max(size.width, size.height) >= MIN_PHOTO_LONG_EDGE) return null;
  return {
    kind: 'small',
    text:
      `This photo is small (${size.width} × ${size.height} pixels), so we may not see the paddle’s face clearly. ` +
      `If you can, choose a bigger copy, at least ${number(MIN_PHOTO_LONG_EDGE)} pixels on the long side. You can still send it as it is.`,
  };
}
