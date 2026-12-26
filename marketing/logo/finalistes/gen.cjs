const fs = require("fs"), path = require("path"), ot = require("opentype.js");
const OUT = "C:/Repository/mchango/marketing/logo/finalistes";
const G = "#007A4B", D = "#0B3B2A", GOLD = "#FFB81C", W = "#FFFFFF", CREAM = "#FFF8EC";
const font = (n, w) => { const b = fs.readFileSync(`${__dirname}/node_modules/@fontsource/${n}/files/${n}-latin-${w}-normal.woff`); return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
// [formes principales, accent] dans un carré de 72 (de 0 à 72)
const petal = "M36 32.5 C24.5 25 24.5 9 36 0 C47.5 9 47.5 25 36 32.5 Z";
const marks = {
  A: { nom: "Le M en tissu", font: font("sora", 700), size: 60, main: `<path d="M0 0H19V72H0Z M53 0H72V72H53Z"/><path d="M36 52.5 L51 72 H21 Z"/>`, gold: `<path d="M18 0 H19 L36 22 L53 0 H54 V22.7 L36 46 L18 22.7 Z"/>` },
  B: { nom: "La fleur des tours", font: font("outfit", 600), size: 68, main: [0, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a} 36 36)" d="${petal}"/>`).join(""), gold: `<path transform="rotate(60 36 36)" d="${petal}"/>` },
};
const mark = (m, c, g) => `<g fill="${g}">${m.gold}</g><g fill="${c}">${m.main}</g>`;
const doc = (w, h, b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Mchango"><title>Mchango</title>${b}</svg>\n`;
for (const [k, m] of Object.entries(marks)) {
  const dir = `${OUT}/${k}`; fs.mkdirSync(dir, { recursive: true });
  const p = m.font.getPath("Mchango", 0, 0, m.size, { letterSpacing: -0.02 }), b = p.getBoundingBox();
  const cap = -m.font.getPath("M", 0, 0, m.size).getBoundingBox().y1;
  const base = 12 + 36 + cap / 2, w = Math.ceil(12 + 72 + 20 + (b.x2 - b.x1) + 12);
  const lock = (c, g, t) => doc(w, 96, `<g transform="translate(12 12)">${mark(m, c, g)}</g><path transform="translate(${104 - b.x1} ${base.toFixed(2)})" fill="${t}" d="${p.toPathData(2)}"/>`);
  const box = (s) => `<g transform="translate(${64 - 36 * s} ${64 - 36 * s}) scale(${s})">${mark(m, W, GOLD)}</g>`;
  const f = { icone: doc(128, 128, `<rect width="128" height="128" rx="29" fill="${G}"/>${box(k === "A" ? 0.98 : 1.18)}`), rond: doc(128, 128, `<circle cx="64" cy="64" r="64" fill="${G}"/>${box(k === "A" ? 0.86 : 1.12)}`), symbole: doc(72, 72, mark(m, G, GOLD)), horizontal: lock(G, GOLD, D), "horizontal-blanc": lock(W, GOLD, W), "horizontal-noir": lock("#000", "#000", "#000") };
  for (const [n, s] of Object.entries(f)) fs.writeFileSync(`${dir}/mchango-${n}.svg`, s);
  const i = (n, s) => `<img src="${k}/mchango-${n}.svg" style="${s}">`;
  const app = (c) => `<i style="width:64px;height:64px;border-radius:15px;background:${c}"></i>`;
  fs.writeFileSync(`${OUT}/${k}.html`, `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:1400px;height:1000px;display:grid;grid-template:380px 340px 280px/700px 350px 350px;font-family:"Segoe UI",sans-serif}
section{display:flex;align-items:center;justify-content:center;gap:26px;position:relative}</style>
<section style="background:#fff">${i("horizontal", "width:540px")}</section><section style="background:${G};grid-column:2/4">${i("horizontal-blanc", "width:480px")}</section>
<section style="background:#E9EEEC"><div style="width:430px;height:240px;border-radius:12px;background:#fff;box-shadow:0 14px 34px #0b3b2a2b;padding:30px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between">${i("horizontal", "width:230px;margin-left:-6px")}<div style="color:${D};font-size:17px;line-height:1.5"><b>La tontine, vérifiable.</b><br><span style="color:#5a6b64">Kinshasa · Lubumbashi</span></div></div></section>
<section style="background:linear-gradient(160deg,#28463b,#0b2019)"><div style="display:grid;grid-template-columns:repeat(3,64px);gap:22px">${app("#ffffff2e")}${app("#ffffff2e")}${app("#ffffff2e")}${app("#ffffff2e")}<div style="text-align:center;color:#fff;font-size:13px">${i("icone", "width:64px;display:block;margin-bottom:5px")}Mchango</div>${app("#ffffff2e")}</div></section>
<section style="background:${CREAM}">${i("rond", "width:190px")}</section>
<section style="background:#fff">${i("horizontal-noir", "width:420px")}</section><section style="background:#F4F6F5;grid-column:2/4;gap:44px">${i("icone", "width:128px")}${i("icone", "width:64px")}${i("icone", "width:32px")}${i("icone", "width:16px")}</section>`);
}
