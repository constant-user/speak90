/* Генератор иконок PWA: icons/*.svg → icons/*.png (resvg, шрифты системные)
   Запуск:  npm run icons   (npm i -y && node gen-icon.js)
   Источник иконок — icons/icon.svg и icons/icon-maskable.svg (правь их, не PNG). */
const fs = require("fs");
const path = require("path");

let Resvg;
try {
  ({ Resvg } = require("@resvg/resvg-js"));
} catch (e) {
  console.error("Не найден @resvg/resvg-js — выполните:  npm install");
  process.exit(1);
}

const icons = path.join(__dirname, "icons");
const render = (src, out, width) => {
  const svg = fs.readFileSync(path.join(icons, src), "utf8");
  const png = new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: true } })
    .render().asPng();
  fs.writeFileSync(path.join(icons, out), png);
  console.log(`${src} → ${out} (${width}px, ${(png.length / 1024).toFixed(0)} КБ)`);
};

render("icon.svg", "icon-192.png", 192);
render("icon.svg", "icon-512.png", 512);
render("icon-maskable.svg", "icon-maskable-512.png", 512);
render("icon-maskable.svg", "apple-touch-icon.png", 180);
fs.copyFileSync(path.join(icons, "icon.svg"), path.join(icons, "favicon.svg"));
console.log("favicon.svg обновлён");
