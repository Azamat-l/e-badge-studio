const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {createHash} = require("node:crypto");
const help = require("./help.cjs");
const base = "https://azamat-l.github.io/e-badge-studio/";
const lang = code => code === "zh" ? "zh-Hans" : code;
const esc = s => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

module.exports = (root, output, html) => {
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  const i18n = vm.runInNewContext(read("translations.js") + "\n" + read("i18n.js") + "\nBadgeI18n");
  const codes = Object.keys(i18n.names);
  // Avoid mixing a cached connection handler with a newer version of the page.
  html = html.replace(/(src|href)="([\w.-]+\.(?:css|js))"/g, (_, attr, name) => {
    const hash = createHash("sha256").update(read(name)).digest("hex").slice(0,12);
    return `${attr}="${name}?v=${hash}"`;
  });
  const urls = [];
  function write(file, value) {
    fs.writeFileSync(path.join(output, file || "index.html"), value);
    urls.push(base + file);
  }
  for (const name of ["editor.png", "editor-en.png"]) {
    fs.copyFileSync(path.join(root, "docs/images", name), path.join(output, name));
  }
  function alternates(prefix) {
    const link = (code, file) => `<link rel="alternate" hreflang="${code}" href="${base + file}">`;
    return [...codes.map(c => link(lang(c), prefix+c+".html")), link("x-default", prefix ? "guide-en.html" : "")].join("\n");
  }
  for (const code of codes) {
    const t = key => esc(i18n.translate(code, key));
    const [heading, connect, question, answer] = help[code].map(esc);
    const image = code === "ru" ? "editor.png" : "editor-en.png";
    const attrs = `lang="${lang(code)}" dir="${code === "ar" ? "rtl" : "ltr"}"`;
    const title = code === "ru" ? "E-badge studio — редактор для значков Beambox" :
      "E-badge studio — " + t("intro") + " · Beambox";
    const description = code === "ru" ? "Загрузите текст, PDF, DOCX, фото, видео и GIF на значок Beambox по Bluetooth. Проверьте результат на круглом экране в браузере. Бесплатно и без установки." :
      "Beambox · " + t("aboutText");
    function head(file, title, desc, prefix = "") {
      return `<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${base + file}">
${alternates(prefix)}
<meta property="og:type" content="website">
<meta property="og:site_name" content="E-badge studio">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${base + file}">
<meta property="og:image" content="${base + image}">
<meta property="og:image:alt" content="E-badge studio · ${t("preview")}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${base + image}">`;
    }
    const guide = "guide-" + code + ".html";
    const editor = code + ".html";
    const faq = code === "ru" ? ["Какие документы можно загрузить?", "Какие фото и видео поддерживаются?", "Как уменьшить размер файлов?"] :
      code === "en" ? ["Which documents can I open?", "Which photos and videos can I add?", "How can I reduce file size?"] :
      [t("sourceText"), t("mediaTab"), t("jpegQuality")];
    const questions = [[faq[0], t("chooseDocument")], [faq[1], t("supportedFormats")+" "+t("oneMotion")], [question, answer], [faq[2], t("qualityHint")]];
    write(guide, `<!doctype html>
<html ${attrs}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head(guide, heading + " · E-badge studio", connect, "guide-")}
<link rel="stylesheet" href="style.css"><link rel="icon" href="favicon.svg"></head>
<body><main class="manual">
<a href="${editor}">E-badge studio</a>
<h1>${heading}</h1>
<p>${t("aboutText")}</p>
<ol><li>${t("sourceText")} · ${t("documentHint")}<br>${t("mediaTab")} · ${t("selectFiles")}</li>
<li>${t("preview")} · 360 × 360 · Nano / Nikko</li>
<li>${connect}</li><li>${t("sendAll")} · Bluetooth LE 01F0</li></ol>
<a class="launch" href="${editor}">${t("intro")}</a>
<img src="${image}" alt="E-badge studio · ${t("preview")}">
<h2>FAQ</h2>
${questions.map(([q,a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("\n")}
<p class="project-note">${t("projectNote")}</p>
<nav>${codes.map(c => `<a lang="${lang(c)}" href="guide-${c}.html">${i18n.names[c]}</a>`).join(" ")}</nav>
</main></body></html>`);

    // Pre-render the leaf labels and accessibility attributes used by translateStatic.
    let body = html.replace(/(<[\w-]+\b[^>]* data-i18n="(\w+)"[^>]*>)[^<]*(?=<\/)/g,
      (_, tag, key) => tag + t(key))
      .replace(/<[^<>]+ data-i18n-(?:label|title|placeholder|alt)="\w+"[^<>]*>/g, tag => {
        for (const [, type, key] of tag.matchAll(/data-i18n-(label|title|placeholder|alt)="(\w+)"/g)) {
          const attr = type === "label" ? "aria-label" : type;
          tag = tag.replace(new RegExp(" "+attr+'="[^"]*"'), "").replace(/>$/, ` ${attr}="${t(key)}">`);
        }
        return tag;
      });
    for (const [label, key] of Object.entries({
      "Значок не подключён":"badgeNotConnected", "Подключить":"connect", "Перетащите файл сюда":"dropFile",
      "Здесь появится текст":"emptyText", "Нет страниц":"noPages", "Сохранение и отправка":"readyPages",
      "Введите текст или выберите документ":"addText", "Скачать JPEG":"downloadJpeg", "Отправить все":"sendAll",
      "Предпросмотр страницы":"pagePreview"
    })) body = body.replaceAll(label, t(key));
    body = body.replace("Авто · 78", t("autoQuality")).replace(">Аа<", ">Aa<")
      .replace("<footer ", `<div class="project-note"><a id="guide-link" href="${guide}" target="_blank" rel="noopener">${t("about")} · FAQ</a></div>\n    <footer `);
    for (const file of code === "ru" ? ["", editor] : [editor]) {
      const schema = {
        "@context":"https://schema.org", "@type":"WebApplication", name:"E-badge studio",
        url:base+file, inLanguage:lang(code), applicationCategory:"MultimediaApplication",
        operatingSystem:"Web", screenshot:base+image, description:i18n.translate(code, "aboutText"),
        offers:{"@type":"Offer", price:"0", priceCurrency:"USD"}
      };
      const verification = file ? "" : [
        '<meta name="google-site-verification" content="GtH8N146t5208o7qNwAxW-Z-HuehWyi_jsxyhJxBIqQ">',
        '<meta name="msvalidate.01" content="EC505C0FDFF1019073C620C9828C0AC4">'
      ].join("\n");
      write(file, body.replace('<html lang="ru">', file ? `<html ${attrs} data-locale="${code}">` : '<html lang="ru">')
        .replace("<title>E-badge studio</title>", () => `${verification}
${head(file, title, description)}
<script type="application/ld+json">${JSON.stringify(schema).replaceAll("<","\\u003c")}</script>`));
    }
  }
  fs.writeFileSync(path.join(output,"sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => "<url><loc>"+url+"</loc></url>").join("\n")}
</urlset>\n`);
  console.log("Published URLs:", urls.length);
};
