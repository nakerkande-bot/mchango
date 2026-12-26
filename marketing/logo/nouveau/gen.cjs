// Génère les fichiers du logo : node gen.cjs
const fs = require("fs");
const GREEN = "#007A4B", DARK = "#00452E", GOLD = "#FFB81C", INK = "#0B3B2A";
// Le M : deux membres (tête + bras) qui se rejoignent sous la cotisation commune
const mark = (people, coin = GOLD) => `<path d="M31 100 V67 C31 56 40 53 47 60 L64 77 L81 60 C88 53 97 56 97 67 V100" fill="none" stroke="${people}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="33" cy="34" r="10.5" fill="${people}"/>
  <circle cx="95" cy="34" r="10.5" fill="${people}"/>
  <circle cx="64" cy="43" r="12.5" fill="${coin}"/>`;
const grad = `<defs><linearGradient id="fond" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00945B"/><stop offset="1" stop-color="${DARK}"/></linearGradient></defs>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Mchango">
  <title>Mchango</title>
  ${body}
</svg>
`;
// « mchango » dessiné au trait : aucune police nécessaire
const word = (color) => `<g fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">
    <path transform="translate(-4 0)" d="M6 88 V48 M6 62 A14 14 0 0 1 34 62 V88 M34 62 A14 14 0 0 1 62 62 V88"/>
    <path d="M114 57 A20 20 0 1 0 114 79"/>
    <path d="M134 88 V24 M134 64 A16 16 0 0 1 166 64 V88"/>
    <circle cx="205" cy="68" r="20"/><path d="M225 48 V88"/>
    <path d="M246 88 V48 M246 64 A16 16 0 0 1 278 64 V88"/>
    <circle cx="317" cy="68" r="20"/><path d="M337 48 V92 A20 20 0 0 1 300 102"/>
    <circle cx="377" cy="68" r="20"/>
  </g>`;
const lockup = (people, text) => svg(552, 128, `${mark(people)}
  <g transform="translate(126 0)">${word(text)}</g>`);
const out = {
  "mchango-icone.svg": svg(128, 128, `${grad}\n  <rect width="128" height="128" rx="29" fill="url(#fond)"/>\n  <g transform="translate(64 64) scale(1) translate(-64 -66)">${mark("#fff")}</g>`),
  "mchango-rond.svg": svg(128, 128, `${grad}\n  <circle cx="64" cy="64" r="64" fill="url(#fond)"/>\n  <g transform="translate(64 64) scale(.86) translate(-64 -66)">${mark("#fff")}</g>`),
  "mchango-symbole.svg": svg(128, 128, mark(GREEN)),
  "mchango-horizontal.svg": lockup(GREEN, INK),
  "mchango-horizontal-blanc.svg": lockup("#fff", "#fff"),
};
for (const [name, text] of Object.entries(out)) fs.writeFileSync(`${__dirname}/${name}`, text);
const i = (n, s) => `<img src="${n}.svg" style="${s}">`;
fs.writeFileSync(`${__dirname}/apercu.html`, `<!doctype html><meta charset="utf-8"><title>Logo Mchango</title><style>body{margin:0;width:1200px;height:900px;display:grid;grid-template:520px 380px/1fr 1fr;font:0/0 a}div{display:flex;align-items:center;justify-content:center;gap:36px}</style>
<div style="background:#fff">${i("mchango-icone", "width:300px")}</div><div style="background:#FFF8EC">${i("mchango-horizontal", "width:480px")}</div>
<div style="background:${DARK}">${i("mchango-horizontal-blanc", "width:440px")}</div>
<div style="background:#F4F6F5">${i("mchango-rond", "width:140px")}${i("mchango-icone", "width:64px")}${i("mchango-icone", "width:32px")}${i("mchango-icone", "width:16px")}</div>`);
