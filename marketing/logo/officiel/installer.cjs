// Recopie le logo officiel dans les applications : node marketing/logo/officiel/installer.cjs
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "../../..");
const sharp = require(path.join(root, "apps/web/node_modules/sharp"));
const at = (p) => path.join(root, p);
const G = "#007A4B", O = "#FFB81C", W = "#FFFFFF";
const make = require("../finalistes/source/marque.cjs")({ arm: false, h: 66 });
const africa = require("../finalistes/source/africa.json");
const doc = (b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="512" height="512" role="img" aria-label="Mchango">\n  <title>Mchango</title>\n  ${b}\n</svg>\n`;
const scaled = (s, b) => `<g transform="translate(${64 - 64 * s} ${64 - 64 * s}) scale(${s})">${b}</g>`;
const square = (rx) => `<rect width="128" height="128" rx="${rx}" fill="${W}"/>`;
const round = doc(`<circle cx="64" cy="64" r="64" fill="${W}"/>${scaled(0.88, make(G, O))}`);
const icon = doc(square(29) + scaled(0.92, make(G, O)));
const maskable = doc(square(0) + scaled(0.76, make(G, O)));
// Petites tailles : le symbole prend toute la place
const small = doc(square(29) + scaled(1.08, make(G, O)));
const png = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

(async () => {
  for (const [n, svg] of [["petit", small], ["icone", icon], ["rond", round]]) fs.writeFileSync(path.join(__dirname, `mchango-${n}.svg`), svg);
  fs.writeFileSync(at("apps/web/public/logo.svg"), round);
  fs.writeFileSync(at("apps/web/src/app/icon.svg"), small);
  fs.writeFileSync(at("apps/mobile/assets/illustrations/logo.svg"), round);
  for (const [d, s] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }))
    fs.writeFileSync(at(`apps/mobile/android/app/src/main/res/mipmap-${d}/ic_launcher.png`), await png(icon, s));
  fs.writeFileSync(at("apps/mobile/web/favicon.png"), await png(small, 32));
  for (const s of [192, 512]) {
    fs.writeFileSync(at(`apps/mobile/web/icons/Icon-${s}.png`), await png(icon, s));
    fs.writeFileSync(at(`apps/mobile/web/icons/Icon-maskable-${s}.png`), await sharp(await png(maskable, s)).removeAlpha().png().toBuffer());
  }
  for (const n of ["icone", "rond"]) fs.writeFileSync(path.join(__dirname, `mchango-${n}.png`), await png(n === "icone" ? icon : round, 1024));
  await sharp(path.join(__dirname, "mchango-horizontal.svg"), { density: 300 }).resize({ width: 2000 }).png().toFile(path.join(__dirname, "mchango-horizontal.png"));
  // Pour les documents (Word, factures, courriers) : fond blanc, marge, 300 points par pouce
  for (const [from, to] of [["horizontal", "document"], ["horizontal-noir", "document-noir"]]) {
    const tight = await sharp(path.join(__dirname, `mchango-${from}.svg`), { density: 600 }).trim().resize({ width: 2200 }).png().toBuffer();
    await sharp(tight).extend({ top: 100, bottom: 100, left: 100, right: 100, background: W }).flatten({ background: W })
      .withMetadata({ density: 300 }).png().toFile(path.join(__dirname, `mchango-${to}.png`));
  }
  // favicon.ico : deux PNG (16 et 32 px)
  const images = [await png(small, 16), await png(small, 32)];
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach((b, i) => {
    const e = 6 + 16 * i, size = [16, 32][i];
    head[e] = size; head[e + 1] = size;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(b.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += b.length;
  });
  fs.writeFileSync(at("apps/backoffice/src/app/favicon.ico"), Buffer.concat([head, ...images]));
  // Le back-office dessine le logo en ligne ; les quatre personnes sont la même, tournée
  const one = make("P", "L"), body = [...one.matchAll(/<path d="([^"]+)" fill="P"/g)][0][1], [, cx, cy, r] = /<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/.exec(one);
  const land = /translate\([^)]*\) scale\([^)]*\)/.exec(one)[0];
  fs.writeFileSync(at("apps/backoffice/src/components/logo.tsx"), `/**
 * Logo Mchango : quatre personnes en cercle, chacune soutenant la suivante, autour de l'Afrique (la
 * contribution commune). Même dessin que les apps des membres.
 * Fichier écrit par marketing/logo/officiel/installer.cjs : ne pas modifier à la main.
 */
const AFRICA =
  "${africa.d}";
const BODY =
  "${body}";

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 128 128" width={size} height={size} aria-hidden="true">
      <circle cx="64" cy="64" r="64" fill="${W}" />
      <g transform="translate(7.68 7.68) scale(0.88)">
        <path transform="${land}" d={AFRICA} fill="${O}" />
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} fill="${G}" transform={\`rotate(\${angle} 64 64)\`}>
            <circle cx="${cx}" cy="${cy}" r="${r}" />
            <path d={BODY} />
          </g>
        ))}
      </g>
    </svg>
  );
}
`);
})();
