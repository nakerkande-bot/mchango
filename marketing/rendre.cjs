// Fabrique les images des affiches, du carrousel LinkedIn et de l'aperçu : node marketing/rendre.cjs
// (Chrome installé ; CHROME=chemin si besoin. Internet nécessaire pour la police.)
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const chrome = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const jobs = [
  ["affiche/affiche.html", "affiche/mchango-affiche.png", 1080, 1350, 1],
  ["affiche/affiche.html", "affiche/mchango-affiche-HD.png", 1080, 1350, 2],
  ["affiche/affiche-story.html", "affiche/mchango-statut.png", 1080, 1920, 1],
  ["linkedin/1-couverture.html", "linkedin/mchango-linkedin-1-couverture.png", 1080, 1350, 2],
  ["linkedin/2-comment.html", "linkedin/mchango-linkedin-2-comment.png", 1080, 1350, 2],
  ["linkedin/3-confiance.html", "linkedin/mchango-linkedin-3-confiance.png", 1080, 1350, 2],
  ["apercu/apercu.html", "apercu/mchango-apercu.png", 1900, 1000, 1],
];
jobs.forEach(([page, image, w, h, scale]) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mchango-rendu-"));
  spawn(chrome, ["--headless=new", `--user-data-dir=${profile}`, `--force-device-scale-factor=${scale}`, `--window-size=${w},${h}`, "--hide-scrollbars", "--virtual-time-budget=8000", `--screenshot=${path.join(__dirname, image)}`, "file:///" + path.join(__dirname, page).replace(/\\/g, "/")], { stdio: "ignore" })
    .on("exit", (code) => console.log(code === 0 ? "ok" : "échec", image));
});
