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

/** How much of a photo is read to find its size: enough for a phone JPEG's EXIF and thumbnail before the frame header. */
export const SIZE_HEADER_BYTES = 512 * 1024;

/**
 * A JPEG, PNG or WebP's width and height from its first bytes, without decoding the image (a full decode
 * of a 48-megapixel phone photo takes about 190 MB, enough for iOS to kill the tab). Null for anything
 * else, or a header that doesn't fit in what was read. Orientation doesn't matter: only the long edge is used.
 */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (i: number) => (b[i]! << 8) | b[i + 1]!;
  const u16le = (i: number) => b[i]! | (b[i + 1]! << 8);
  const u24le = (i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16);
  const u32 = (i: number) => ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
  const ascii = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  const ok = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);

  // PNG: the IHDR chunk comes first.
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 'PNG') && ascii(12, 'IHDR')) return ok(u32(16), u32(20));

  // JPEG: walk the segments to the first frame header (SOF0 to SOF15, except DHT, JPG and DAC).
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      if (marker === 0xff) { i++; continue; } // fill byte
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; } // no length
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return ok(u16(i + 7), u16(i + 5));
      if (marker === 0xd9 || marker === 0xda) return null; // end, or image data before any frame header
      i += 2 + u16(i + 2);
    }
    return null;
  }

  // WebP: RIFF....WEBP, then a VP8, VP8L or VP8X chunk.
  if (b.length >= 30 && ascii(0, 'RIFF') && ascii(8, 'WEBP')) {
    if (ascii(12, 'VP8 ') && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (ascii(12, 'VP8L') && b[20] === 0x2f) {
      const bits = (b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24)) >>> 0;
      return ok((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (ascii(12, 'VP8X')) return ok(u24le(24) + 1, u24le(27) + 1);
  }
  return null;
}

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
