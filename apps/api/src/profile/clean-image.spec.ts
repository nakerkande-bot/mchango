import { describe, expect, it } from 'vitest';
import { cleanImage } from './clean-image.js';

const segment = (marker: number, body: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
/** Exif petit-boutiste : orientation, puis un texte qui figure un lieu. */
const exif = (orientation: number) => {
  const ifd = Buffer.alloc(18);
  ifd.writeUInt16LE(1, 0);
  ifd.writeUInt16LE(0x0112, 2);
  ifd.writeUInt16LE(3, 4);
  ifd.writeUInt32LE(1, 6);
  ifd.writeUInt16LE(orientation, 10);
  return Buffer.concat([Buffer.from('Exif\0\0II*\0\x08\0\0\0', 'latin1'), ifd, Buffer.from('GPS-LUBUMBASHI')]);
};
const jpeg = (...segments: Buffer[]) =>
  Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments, segment(0xda, Buffer.from([1])), Buffer.from([7, 7, 0xff, 0xd9])]);

describe('cleanImage', () => {
  it('retire le lieu et garde l’orientation', () => {
    const table = segment(0xdb, Buffer.from('table'));
    const result = cleanImage(Buffer.concat([jpeg(segment(0xe1, exif(6)), segment(0xfe, Buffer.from('note')), table), Buffer.from('video')]))!;
    expect(result.type).toBe('image/jpeg');
    const text = result.bytes.toString('latin1');
    expect(text).not.toMatch(/GPS|note|video/);
    expect(text).toContain('table');
    // Nettoyer deux fois ne change plus rien : l'orientation gardée se relit bien
    expect(cleanImage(result.bytes)!.bytes.equals(result.bytes)).toBe(true);
    expect(result.bytes.subarray(2, 4)).toEqual(Buffer.from([0xff, 0xe1]));
  });

  it('une photo droite ne garde aucun bloc Exif', () => {
    expect(cleanImage(jpeg(segment(0xe1, exif(1))))!.bytes.equals(jpeg())).toBe(true);
  });

  it('PNG : retire les textes', () => {
    const chunk = (type: string, body: string) => {
      const n = Buffer.alloc(4);
      n.writeUInt32BE(body.length);
      return Buffer.concat([n, Buffer.from(type + body), Buffer.alloc(4)]);
    };
    const head = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = Buffer.concat([head, chunk('IHDR', 'x'), chunk('tEXt', 'secret'), chunk('IDAT', 'y'), chunk('IEND', '')]);
    expect(cleanImage(file)!.bytes.equals(Buffer.concat([head, chunk('IHDR', 'x'), chunk('IDAT', 'y'), chunk('IEND', '')]))).toBe(true);
  });

  it('refuse un autre fichier ou une image coupée', () => {
    expect(cleanImage(Buffer.from('<svg/>'))).toBeNull();
    expect(cleanImage(Buffer.alloc(0))).toBeNull();
    expect(cleanImage(jpeg(segment(0xe1, exif(1))).subarray(0, 20))).toBeNull();
  });
});
