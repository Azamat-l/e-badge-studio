const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "../../dist");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const urls = new Set([...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]));
assert.equal(urls.size, Object.keys(require("./help.cjs")).length * 2 + 1);
for (const url of urls) {
  const name = url.split("/").pop();
  const page = read(name || "index.html");
  assert(page.includes('rel="canonical" href="'+url+'"'), url);
  const links = [...page.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)];
  assert.equal(new Set(links.map(m => m[1])).size, 19);
  for (const [, , target] of links) assert(urls.has(target), target);
  for (const [, file] of page.matchAll(/(?:src|href)="([\w.-]+)(?:\?v=[a-f0-9]+)?"/g)) {
    assert(fs.existsSync(path.join(root, file)), file);
  }
  assert(page.includes('property="og:image"'));
  if (!name.startsWith("guide-")) {
    const data = JSON.parse(page.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(data.url, url);
    assert(page.includes('lang="'+data.inLanguage+'"'));
    if (name) assert(page.includes('data-locale="'+name.split(".")[0]+'"'));
  }
}
console.log("Search metadata and internal links verified:", urls.size);
