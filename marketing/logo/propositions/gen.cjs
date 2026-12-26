// Quatre pistes de logo : node gen.cjs
const fs = require("fs");
const G = "#007A4B", GOLD = "#FFB81C", W = "#fff";
const rot = (n, f) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 64 64)">${f(i)}</g>`).join("");
const at = (deg, r, cx) => [cx + r * Math.cos((deg * Math.PI) / 180), 64 + r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(2)).join(" ");
const arc = (cx, r, a, b) => `M${at(a, r, cx)} A${r} ${r} 0 0 1 ${at(b, r, cx)}`;
const logos = {
  "1-tour": { bg: G, body: rot(6, (i) => `<path d="M64 57 C49 47 49 26 68 15 C82 29 81 47 64 57 Z" fill="${i === 1 ? GOLD : W}"/>`) },
  "2-calebasse": {
    bg: "#0B4F38",
    body: `<g fill="${GOLD}"><circle cx="64" cy="27" r="9.5"/><circle cx="46" cy="38" r="9.5"/><circle cx="82" cy="38" r="9.5"/></g><rect x="20" y="53" width="88" height="11" rx="5.5" fill="${W}"/><path d="M27 69 H101 C98 91 84 105 64 105 C44 105 30 91 27 69 Z" fill="${W}"/>${[44, 64, 84].map((x) => `<path d="M${x} 74 l7 8 l-7 8 l-7 -8 Z" fill="#0B4F38"/>`).join("")}`,
  },
  "3-tissu": {
    bg: "#FFF0C7",
    body: `<path d="M26 28 L46 28 V100 H26 Z M82 28 H102 V100 H82 Z" fill="${G}"/><path d="M46 28 L64 50 L82 28 V54 L64 76 L46 54 Z" fill="${GOLD}"/><path d="M64 82 L73 93 L64 104 L55 93 Z" fill="${G}"/>`,
  },
  "4-lien": {
    bg: G,
    body: `<g fill="none" stroke-width="11"><circle cx="49" cy="64" r="28" stroke="${W}"/><circle cx="79" cy="64" r="28" stroke="${G}" stroke-width="18"/><circle cx="79" cy="64" r="28" stroke="${GOLD}"/><path d="${arc(49, 28, -80, -36)}" stroke="${G}" stroke-width="18"/><path d="${arc(49, 28, -115, 0)}" stroke="${W}"/></g>`,
  },
};
const names = { "1-tour": "1", "2-calebasse": "2", "3-tissu": "3", "4-lien": "4" };
for (const [n, l] of Object.entries(logos))
  fs.writeFileSync(`${__dirname}/${n}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="Mchango"><rect width="128" height="128" rx="29" fill="${l.bg}"/>${l.body}</svg>\n`);
fs.writeFileSync(`${__dirname}/planche.html`, `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:1200px;height:900px;display:grid;grid-template:1fr 1fr/1fr 1fr;background:#fff;font-family:"Segoe UI",sans-serif}
div{display:grid;grid-template-columns:auto auto;gap:14px 28px;align-content:center;justify-content:center;align-items:end;border:1px solid #eee}h2{grid-column:1/3;margin:0;font-size:30px;color:#1F2933}</style>
${Object.keys(logos).map((n) => `<div><h2>${names[n]}</h2><img src="${n}.svg" width="240"><span><img src="${n}.svg" width="64"> &nbsp; <img src="${n}.svg" width="28"></span></div>`).join("")}`);
