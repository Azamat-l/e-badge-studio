// Stage only runtime assets. Keep the offline version and Pages identical.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../..");
const output = path.join(root, "dist");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const files = [
  "index.html", "style.css", "nano-reference.png", "favicon.svg",
  ...Array.from(html.matchAll(/<script defer src="([^"]+)"/g), match => match[1]),
  "model-data.js", "nikko-data.js",
  "vendor/markdown-it.js", "vendor/docx-preview.js", "vendor/jszip.js", "vendor/pdf-text.js",
  ...fs.readdirSync(path.join(root, "vendor")).filter(name => name.includes("-LICENSE")).map(name => "vendor/" + name),
];
for (const name of files) {
  if (!/^(vendor\/)?[\w.-]+$/.test(name)) throw Error("Unexpected asset: " + name);
  const file = path.join(root, name);
  if (name.endsWith(".js")) new vm.Script(fs.readFileSync(file, "utf8"), {filename: name});
  const target = path.join(output, name);
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.copyFileSync(file, target);
}
require("./search-pages.cjs")(root, output, html);
