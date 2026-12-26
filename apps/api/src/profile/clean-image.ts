/**
 * Retire d'une photo ce que l'appareil y a caché (lieu GPS, date, modèle du téléphone).
 * Seule l'orientation d'un JPEG est gardée, sinon l'image s'afficherait couchée.
 * Renvoie null si le fichier n'est pas un JPEG ou un PNG lisible.
 */
export function cleanImage(bytes: Buffer): { type: 'image/jpeg' | 'image/png'; bytes: Buffer } | null {
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const cleaned = cleanJpeg(bytes);
    return cleaned && { type: 'image/jpeg', bytes: cleaned };
  }
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    const cleaned = cleanPng(bytes);
    return cleaned && { type: 'image/png', bytes: cleaned };
  }
  return null;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Segments JPEG utiles à l'affichage : JFIF, profil de couleur, Adobe. Les autres APPn et les commentaires partent. */
const KEPT_APP = new Set([0xe0, 0xe2, 0xee]);

function cleanJpeg(bytes: Buffer): Buffer | null {
  const out: Buffer[] = [];
  let orientation = 1;
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1; // octet de remplissage
      continue;
    }
    const end = at + 2 + bytes.readUInt16BE(at + 2);
    if (end < at + 4 || end > bytes.length) return null;
    if (marker === 0xda) {
      // Début de l'image elle-même ; ce qui suit la fin de l'image (vidéo jointe…) est coupé
      const eoi = bytes.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (eoi < end) return null;
      const head = orientation === 1 ? [] : [orientationSegment(orientation)];
      return Buffer.concat([bytes.subarray(0, 2), ...head, ...out, bytes.subarray(at, eoi + 2)]);
    }
    if (marker === 0xe1) orientation = readOrientation(bytes.subarray(at + 4, end)) ?? orientation;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if (marker !== 0xfe && (!isApp || KEPT_APP.has(marker))) out.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}

/** Orientation (1 à 8) lue dans un bloc Exif, ou null. */
function readOrientation(app1: Buffer): number | null {
  if (app1.length < 14 || app1.subarray(0, 6).toString('latin1') !== 'Exif\0\0') return null;
  const tiff = app1.subarray(6);
  const little = tiff.subarray(0, 2).toString('latin1') === 'II';
  const u16 = (o: number) => (little ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const ifd = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (ifd + 2 > tiff.length) return null;
  for (let i = 0; i < u16(ifd); i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** Bloc Exif réduit à la seule orientation. */
function orientationSegment(orientation: number): Buffer {
  const body = Buffer.from('457869660000' + '4d4d002a00000008' + '0001' + '0112000300000001' + '00000000' + '00000000', 'hex');
  body.writeUInt16BE(orientation, 24);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

function cleanPng(bytes: Buffer): Buffer | null {
  const out = [bytes.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= bytes.length) {
    const end = at + 12 + bytes.readUInt32BE(at);
    if (end > bytes.length) return null;
    const type = bytes.subarray(at + 4, at + 8).toString('latin1');
    if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type)) out.push(bytes.subarray(at, end));
    if (type === 'IEND') return Buffer.concat(out);
    at = end;
  }
  return null;
}
