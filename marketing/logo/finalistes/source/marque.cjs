// Symbole Mchango, dans un carré de 128 : des personnes en cercle, main tendue vers la suivante,
// autour de l'Afrique (la contribution commune, en or).
const A = require("./africa.json");
const pt = (a, r) => { a = ((a - 90) * Math.PI) / 180; return [64 + r * Math.cos(a), 64 + r * Math.sin(a)]; };
const f = (p) => p.map((v) => v.toFixed(2)).join(" ");
const body = (a, len, r, w) => {
  const o = [], i = [], t0 = 0.17;
  for (let k = 0; k <= 64; k++) {
    const t = (1 - Math.cos((Math.PI * k) / 64)) / 2, e = w * (t < t0 ? Math.sqrt(1 - (1 - t / t0) ** 2) : 1) * Math.pow(1 - t, 0.62);
    o.push(pt(a + len * t, r + e / 2)); i.push(pt(a + len * t, r - e / 2));
  }
  return "M" + [...o, ...i.reverse()].map(f).join("L") + "Z";
};
module.exports = ({ n = 4, rot = 25, r = 48, w = 19, len = 62, head = 8.2, gap = 13, arm = true, h = 62 }) => (people, land) =>
  `<path transform="translate(${65 - (A.w * h) / 200} ${65 - h / 2}) scale(${h / 100})" d="${A.d}" fill="${land}"/>` +
  Array.from({ length: n }, (_, k) => {
    const a = rot + (k * 360) / n, [x, y] = pt(a - gap, r + 2);
    const hand = arm ? `<path d="M${f(pt(a + 9, r - 5))} A${r - 11} ${r - 11} 0 0 0 ${f(pt(a - gap - 13, r - 10.5))}" fill="none" stroke="${people}" stroke-width="5" stroke-linecap="round"/>` : "";
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${head}" fill="${people}"/><path d="${body(a, len, r, w)}" fill="${people}"/>${hand}`;
  }).join("");
