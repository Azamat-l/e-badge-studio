"use strict";

const BadgeDocuments = (() => {
  const { error } = BadgeI18n;
  const markdownFormats = new Set(["md", "markdown"]);
  const scripts = new Map();
  const maxFile = 32 * 1024 * 1024;
  const imageTypes = /^image\/(?:png|jpeg|gif|webp|bmp)$/i;
  const embeddedImage = /^data:image\/(?:png|jpeg|gif|webp|bmp);base64,[a-z0-9+/=\s]+$/i;
  const markdownTags = new Set("a b blockquote br caption code dd del div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre s small span strong sub sup table tbody td th thead tr u ul".split(" "));
  const markdownCss = `
    .badge-markdown { width: 500px; font: 24px/1.35 "Segoe UI", Arial, sans-serif; color: #242a37; overflow-wrap: anywhere; }
    .badge-markdown h1,.badge-markdown h2,.badge-markdown h3,.badge-markdown h4,.badge-markdown h5,.badge-markdown h6 {
      line-height: 1.14; margin: 0 0 .42em; break-after: avoid; }
    .badge-markdown p,.badge-markdown ul,.badge-markdown ol,.badge-markdown pre,.badge-markdown table,
    .badge-markdown blockquote,.badge-markdown figure { margin: 0 0 .65em; }
    .badge-markdown li>p:last-child { margin-bottom: 0; }
    .badge-markdown ul,.badge-markdown ol { padding-left: 1.45em; }
    .badge-markdown img { display: inline-block; vertical-align: middle; object-fit: contain; max-width: 100%; max-height: 450px; }
    .badge-markdown a { color: #194f89; text-decoration: underline; }
    .badge-markdown blockquote { border-left: .16em solid #7d8da6; padding-left: .6em; color: #41506a; }
    .badge-markdown pre { white-space: pre-wrap; padding: .35em .5em; background: #e9edf4; }
    .badge-markdown code,.badge-markdown kbd { font: .88em Consolas, monospace; }
    .badge-markdown table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: .9em; }
    .badge-markdown tr { break-inside: avoid; }
    .badge-markdown td,.badge-markdown th { padding: .18em .35em; border: 1px solid #9aa8bb; }
    .badge-markdown th { background: #e1e9f4; }
  `;
  const wordCss = `
    .badge-docx-wrapper { background: white; padding: 0; display: block; }
    .badge-docx-wrapper>section.badge-docx {
      width: 560px !important; min-height: 0 !important; padding: 19px 24px !important;
      margin: 0; box-shadow: none; overflow: visible;
    }
    .badge-docx img { max-width: 100%; height: auto !important; }
  `;

  function loadScript(name) {
    if (!scripts.has(name)) {
      scripts.set(name, new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = `vendor/${name}`;
        script.onload = resolve;
        script.onerror = () => {
          scripts.delete(name);
          script.remove();
          reject(error("documentReaderUnavailable"));
        };
        document.head.append(script);
      }));
    }
    return scripts.get(name);
  }

  function enlargeWordText(contents) {
    const textParents = new Map();
    const walker = document.createTreeWalker(contents, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.data.trim().length;
      if (length && node.parentElement.closest("p, li, th, td, h1, h2, h3, h4, h5, h6")) {
        const element = node.parentElement;
        textParents.set(element, (textParents.get(element) || 0) + length);
      }
    }
    const blocks = new Set([...textParents.keys()].map((element) =>
      element.closest("p, li, th, td, h1, h2, h3, h4, h5, h6")));
    const measures = [...new Set([...textParents.keys(), ...blocks])].map((element) => {
      const style = getComputedStyle(element);
      const size = parseFloat(style.fontSize);
      const line = parseFloat(style.lineHeight);
      const weight = Math.min(textParents.get(element) || 0, 120);
      return { element, size, line, weight, script: ["sub", "super"].includes(style.verticalAlign) };
    }).filter(({ size }) => size > 0);

    // Use the body font as the reference so headings and emphasis keep their hierarchy.
    const sorted = measures.filter(({ element, weight, script }) => weight && !script &&
      !element.closest("table, header, footer")).sort((a, b) => a.size - b.size);
    let remaining = sorted.reduce((sum, item) => sum + item.weight, 0) / 2;
    const median = sorted.find(({ weight }) => (remaining -= weight) <= 0)?.size || 14.67;
    const scale = Math.max(1, Math.min(3, 32 / median));
    for (const { element, size, line, script } of measures) {
      // Cells have narrower tiles of their own, so their type can stay more compact.
      const inTable = Boolean(element.closest("table"));
      const target = Math.max(size, Math.min(74, size * scale * (inTable ? .77 : 1)), script ? 0 : inTable ? 21 : 25);
      element.style.setProperty("font-size", `${target.toFixed(2)}px`, "important");
      if (Number.isFinite(line)) {
        const ratio = Math.max(line / size, 1.14);
        element.style.setProperty("line-height", `${(target * ratio).toFixed(2)}px`, "important");
      }
    }
  }

  function wordSlices(section, origin, height) {
    const rows = [...section.querySelectorAll("p, tr")].map((node) =>
      Math.round(node.getBoundingClientRect().bottom - origin.top)).sort((a, b) => a - b);
    const slices = [];
    for (let top = 0; top < height;) {
      const limit = Math.min(height, top + 4300);
      const bottom = limit === height ? height : rows.findLast((y) => y <= limit && y > limit - 240) || limit;
      slices.push({ top, bottom });
      top = bottom;
    }
    return slices;
  }

  function mount(contents, css) {
    const host = document.createElement("div");
    host.className = "document-measure";
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    const shadow = host.attachShadow({ mode: "closed" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    shadow.adoptedStyleSheets = [sheet];
    shadow.append(contents);
    document.body.append(host);
    return host;
  }

  async function readyImages(contents) {
    await Promise.all([...contents.querySelectorAll("img")].map(async (image) => {
      if (image.getAttribute("src")) await image.decode().catch(() => {});
    }));
    await document.fonts.ready;
  }

  async function snapshot(contents, css, width, height, left = 0, top = 0, background = "#fff") {
    const root = document.createElement("div");
    root.style.position = "relative";
    root.style.width = `${width}px`;
    root.style.height = `${height}px`;
    root.style.overflow = "hidden";
    root.style.background = background;
    const style = document.createElement("style");
    style.textContent = css;
    const region = document.createElement("div");
    region.style.position = "absolute";
    region.style.left = `${-left}px`;
    region.style.top = `${-top}px`;
    region.append(contents.cloneNode(true));
    root.append(style, region);
    const markup = new XMLSerializer().serializeToString(root);
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`;
    const image = new Image();
    // Data URLs keep the SVG's HTML and its embedded assets readable on a file:// canvas.
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source);
    await image.decode();
    return image;
  }

  function assetPath(value) {
    try { value = decodeURIComponent(value); } catch { /* Leave literal percent escapes intact. */ }
    return value.replaceAll("\\", "/").replace(/^\.\//, "").split(/[?#]/, 1)[0].toLowerCase();
  }

  function imageData(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function readMarkdown(text, assets, signal) {
    await loadScript("markdown-it.js");
    const parsed = document.createElement("template");
    parsed.innerHTML = window.markdownit({ html: true }).render(text);
    const contents = document.createElement("div");
    contents.className = "badge-markdown";
    const missing = new Set();
    const sources = new Map();

    async function copy(parent, container) {
      for (const original of parent.childNodes) {
        signal.throwIfAborted();
        if (original.nodeType === Node.TEXT_NODE) {
          container.append(document.createTextNode(original.data));
          continue;
        }
        if (original.nodeType !== Node.ELEMENT_NODE || !markdownTags.has(original.localName)) continue;
        const element = document.createElement(original.localName);
        if (original.localName === "img") {
          const src = original.getAttribute("src") || "";
          const alt = original.getAttribute("alt") || src;
          const path = assetPath(src);
          const file = assets.find((item) => assetPath(item.webkitRelativePath || item.name) === path)
            || assets.find((item) => assetPath(item.name) === path.split("/").pop());
          if (embeddedImage.test(src)) element.src = src;
          else if (file) {
            if (!sources.has(file)) sources.set(file, await imageData(file));
            element.src = sources.get(file);
          } else {
            if (src) missing.add(src);
            container.append(alt);
            continue;
          }
          element.alt = alt;
          for (const dimension of ["width", "height"]) {
            const value = Number(original.getAttribute(dimension));
            if (Number.isInteger(value) && value > 0) element.setAttribute(dimension, Math.min(800, value));
          }
        }
        const start = original.getAttribute("start");
        if (original.localName === "ol" && /^\d+$/.test(start || "")) element.setAttribute("start", start);
        for (const attribute of ["colspan", "rowspan"]) {
          const value = Number(original.getAttribute(attribute));
          if (["td", "th"].includes(original.localName) && Number.isInteger(value) && value > 1 && value <= 40) {
            element.setAttribute(attribute, value);
          }
        }
        if (["td", "th"].includes(original.localName) && /^(left|center|right)$/.test(original.style.textAlign)) {
          element.style.textAlign = original.style.textAlign;
        }
        await copy(original, element);
        container.append(element);
      }
    }

    await copy(parsed.content, contents);
    if (!contents.textContent.trim() && !contents.querySelector("img,hr")) return { markdown: [], missing: missing.size };
    const markdown = [];
    let runs = [];
    const blockTags = new Set("blockquote dd div dl dt h1 h2 h3 h4 h5 h6 hr li ol p pre ul".split(" "));
    const addLine = (style) => runs.push({ text: "\n", style });
    const flush = () => {
      if (runs.some((run) => run.text.trim())) markdown.push({ runs });
      runs = [];
    };

    async function layout(node, style, list, suppressLeadingBreak = false) {
      signal.throwIfAborted();
      if (node.nodeType === Node.TEXT_NODE) {
        runs.push({ text: style.mono ? node.data : node.data.replace(/\s+/g, " "), style });
        return;
      }
      const tag = node.localName;
      if (tag === "img" || tag === "table") {
        flush();
        const asset = await markdownObject(node, signal);
        if (asset) markdown.push({ asset });
        return;
      }
      if (tag === "br") {
        addLine(style);
        return;
      }
      const block = blockTags.has(tag);
      if (block && !suppressLeadingBreak) addLine(style);
      const heading = /^h[1-6]$/.test(tag);
      const next = {
        ...style,
        bold: style.bold || heading || tag === "strong" || tag === "b",
        italic: style.italic || ["em", "i", "blockquote"].includes(tag),
        underline: style.underline || tag === "u" || tag === "ins",
        strike: style.strike || ["s", "del"].includes(tag),
        link: style.link || tag === "a",
        mark: style.mark || tag === "mark",
        mono: style.mono || ["code", "pre", "kbd"].includes(tag),
        heading: heading ? Number(tag[1]) : style.heading,
      };
      if (tag === "ol" || tag === "ul") list = { ordered: tag === "ol", index: node.start || 1 };
      if (tag === "li") runs.push({ text: list?.ordered ? `${list.index++}. ` : "• ", style: next });
      for (const child of node.childNodes) {
        await layout(child, next, list, tag === "li" && child === node.firstElementChild && child.localName === "p");
      }
      if (block) addLine(style);
    }

    for (const node of contents.childNodes) await layout(node, {}, null);
    flush();
    return { markdown, missing: missing.size };
  }

  function renderMarkdown(markdown, fontSize) {
    const frames = [];
    const add = (frame) => BadgeDocumentLayout.add(frames, frame);
    for (const chunk of markdown) {
      if (chunk.runs) BadgePages.drawRich(chunk.runs, fontSize, BadgeDocumentLayout.canvas, add);
      else {
        const { image, box } = chunk.asset;
        BadgeDocumentLayout.attachments(frames, image, box, Math.round(500 * 22 / fontSize));
      }
    }
    return frames;
  }

  async function markdownObject(node, signal) {
    if (node.localName === "img") {
      try { await node.decode(); } catch { return null; }
      signal.throwIfAborted();
      return {
        image: node, box: { kind: "photo", left: 0, top: 0, right: node.naturalWidth, bottom: node.naturalHeight },
      };
    }
    const table = document.createElement("div");
    table.className = "badge-markdown";
    table.append(node.cloneNode(true));
    const host = mount(table, markdownCss);
    try {
      await readyImages(table);
      signal.throwIfAborted();
      const box = table.firstElementChild.getBoundingClientRect();
      const geometry = domObjects(table, table.getBoundingClientRect())[0];
      const image = await snapshot(table, markdownCss, 500, Math.max(1, Math.ceil(box.height)));
      return {
        image, box: { ...geometry, left: 0, top: 0, right: image.width, bottom: image.height },
      };
    } finally {
      host.remove();
    }
  }

  function domObjects(section, origin) {
    const selectors = "table, img, svg, object, canvas, video";
    return [...section.querySelectorAll(selectors)].filter((element) =>
      !element.parentElement?.closest(selectors)).map((element) => {
      const rect = element.getBoundingClientRect();
      const table = element.localName === "table";
      const rows = table ? [...element.rows].map((row) => Math.round(row.getBoundingClientRect().bottom - origin.top)) : [];
      const columns = table ? [...element.rows].flatMap((row) =>
        [...row.cells].map((cell) => Math.round(cell.getBoundingClientRect().right - origin.left))) : [];
      return {
        kind: table ? "table" : "photo",
        left: rect.left - origin.left, right: rect.right - origin.left,
        top: rect.top - origin.top, bottom: rect.bottom - origin.top,
        rows: [...new Set(rows)], columns: [...new Set(columns)],
      };
    });
  }

  function inspectWordArchive(buffer) {
    const zip = new DataView(buffer);
    let tail = zip.byteLength - 22;
    const first = Math.max(0, tail - 65535);
    for (; tail >= first; tail--) {
      if (zip.getUint32(tail, true) === 0x06054b50 && tail + 22 + zip.getUint16(tail + 20, true) === zip.byteLength) break;
    }
    if (tail < first || zip.getUint16(tail + 4, true) || zip.getUint16(tail + 6, true)) throw error("invalidWord");
    const count = zip.getUint16(tail + 10, true);
    let offset = zip.getUint32(tail + 16, true);
    let inflated = 0;
    if (count > 4096) throw error("wordContentTooLarge");
    for (let index = 0; index < count; index++) {
      if (offset + 46 > tail || zip.getUint32(offset, true) !== 0x02014b50 || zip.getUint16(offset + 8, true) & 1) {
        throw error("invalidWord");
      }
      inflated += zip.getUint32(offset + 24, true);
      if (inflated > 96 * 1024 * 1024) throw error("wordContentTooLarge");
      offset += 46 + zip.getUint16(offset + 28, true) + zip.getUint16(offset + 30, true) + zip.getUint16(offset + 32, true);
    }
    if (offset > tail || !count) throw error("invalidWord");
  }

  async function wordPages(buffer, signal) {
    inspectWordArchive(buffer);
    await loadScript("jszip.js");
    await loadScript("docx-preview.js");
    signal.throwIfAborted();
    const contents = document.createElement("div");
    const styles = document.createElement("div");
    await window.docx.renderAsync(buffer, contents, styles, {
      className: "badge-docx",
      useBase64URL: true,
      ignoreLastRenderedPageBreak: false,
      renderAltChunks: false,
    });
    const css = [...styles.querySelectorAll("style")].map((style) => style.textContent).join("\n") + wordCss;
    const wrapper = contents.firstElementChild;
    if (!wrapper?.children.length) throw error("invalidWord");
    const host = mount(contents, css);
    const frames = [];
    try {
      await readyImages(contents);
      enlargeWordText(contents);
      for (const section of wrapper.children) {
        signal.throwIfAborted();
        const rect = section.getBoundingClientRect();
        const width = Math.max(1, Math.ceil(Math.max(rect.width, section.scrollWidth)));
        const height = Math.max(1, Math.ceil(Math.max(rect.height, section.scrollHeight)));
        if (width > 4000 || height > 75000) throw error("wordContentTooLarge");
        const isolated = wrapper.cloneNode(false);
        isolated.append(section.cloneNode(true));
        const objects = domObjects(section, rect);
        for (const slice of wordSlices(section, rect, height)) {
          signal.throwIfAborted();
          const visible = objects.filter((item) => item.bottom > slice.top && item.top < slice.bottom).map((item) => ({
            ...item, top: item.top - slice.top, bottom: item.bottom - slice.top,
            rows: item.rows.filter((row) => row > slice.top && row < slice.bottom).map((row) => row - slice.top),
          }));
          const image = await snapshot(isolated, css, width, slice.bottom - slice.top, 0, slice.top);
          signal.throwIfAborted();
          BadgeDocumentLayout.split(frames, image, visible);
        }
      }
    } finally {
      host.remove();
    }
    return frames;
  }

  function pdfImages(operators, viewport) {
    const { OPS, Util } = globalThis.pdfjsLib;
    let matrix = viewport.transform;
    const stack = [];
    const forms = [];
    const result = [];
    const placed = (placement, [x0, y0, x1, y1]) => {
      const points = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
      for (const point of points) Util.applyTransform(point, placement);
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      return { kind: "photo", left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    };
    const add = (placement = matrix) => {
      for (const form of forms) form.hasImage = true;
      result.push(placed(placement, [0, 0, 1, 1]));
    };
    operators.fnArray.forEach((op, index) => {
      const args = operators.argsArray[index];
      switch (op) {
        case OPS.save: stack.push(matrix); break;
        case OPS.restore:
        case OPS.endGroup: matrix = stack.pop() || viewport.transform; break;
        case OPS.paintFormXObjectEnd: {
          matrix = stack.pop() || viewport.transform;
          const form = forms.pop();
          if (!form?.box || form.hasImage || form.paths < 2 || form.text > 12) break;
          const width = form.box.right - form.box.left;
          const height = form.box.bottom - form.box.top;
          if (width >= 60 && height >= 52 && width * height < viewport.width * viewport.height * .45) {
            result.push(form.box);
          }
          break;
        }
        case OPS.transform: matrix = Util.transform(matrix, args); break;
        case OPS.paintFormXObjectBegin:
        case OPS.beginGroup: {
          stack.push(matrix);
          const transform = op === OPS.beginGroup ? args[0]?.matrix : args[0];
          if (transform) matrix = Util.transform(matrix, transform);
          if (op === OPS.paintFormXObjectBegin) {
            forms.push({ box: args[1] && placed(matrix, args[1]), paths: 0, text: 0, hasImage: false });
          }
          break;
        }
        case OPS.constructPath:
          if (args[2]) for (const form of forms) form.paths++;
          break;
        case OPS.showText:
          for (const form of forms) form.text++;
          break;
        case OPS.paintImageXObject:
        case OPS.paintInlineImageXObject:
        case OPS.paintImageMaskXObject:
          add();
          break;
        case OPS.paintInlineImageXObjectGroup:
          for (const item of args[1]) add(Util.transform(matrix, item.transform));
          break;
        case OPS.paintImageXObjectRepeat:
        case OPS.paintImageMaskXObjectRepeat: {
          const [sx, a, b, d, points] = args.slice(1);
          const mask = op === OPS.paintImageMaskXObjectRepeat;
          const offsets = mask ? points : b;
          for (let i = 0; i < offsets.length; i += 2) {
            add(Util.transform(matrix, [sx, mask ? a : 0, mask ? b : 0, mask ? d : a, offsets[i], offsets[i + 1]]));
          }
          break;
        }
      }
    });
    return result;
  }

  async function pdfTables(page, viewport) {
    const tree = await page.getStructTree();
    if (!tree) return [];
    const nodes = [];
    function findTables(node) {
      if (node.role === "Table") nodes.push(node);
      else for (const child of node.children || []) findTables(child);
    }
    findTables(tree);
    if (!nodes.length) return [];
    const { items } = await page.getTextContent({ includeMarkedContent: true });
    const ids = [];
    const positions = new Map();
    function union(a, b) {
      return a ? {
        left: Math.min(a.left, b.left), top: Math.min(a.top, b.top),
        right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom),
      } : b;
    }
    for (const item of items) {
      if (item.type === "beginMarkedContentProps" || item.type === "beginMarkedContent") ids.push(item.id);
      else if (item.type === "endMarkedContent") ids.pop();
      else if (item.str?.trim() && ids.length) {
        const [a, b, c, d, x, y] = item.transform;
        const along = Math.hypot(a, b) || 1;
        const upright = Math.hypot(c, d) || 1;
        let box;
        for (const run of [0, item.width]) {
          for (const rise of [-.25 * item.height, item.height]) {
            const [px, py] = viewport.convertToViewportPoint(x + a * run / along + c * rise / upright,
              y + b * run / along + d * rise / upright);
            box = union(box, { left: px, right: px, top: py, bottom: py });
          }
        }
        for (const id of ids) {
          if (id) positions.set(id, union(positions.get(id), box));
        }
      }
    }
    function group(node) {
      let box = positions.get(node.id);
      for (const child of node.children || []) {
        const part = group(child);
        if (part) box = union(box, part);
      }
      return box;
    }
    return nodes.flatMap((node) => {
      const box = group(node);
      if (!box) return [];
      const rows = [];
      const columns = [];
      function edges(item) {
        if (item.role === "TR" || item.role === "TD" || item.role === "TH") {
          const part = group(item);
          if (part && item.role === "TR") rows.push(Math.ceil(part.bottom + 2));
          if (part && item.role !== "TR") columns.push(Math.ceil(part.right + 3));
        }
        for (const child of item.children || []) edges(child);
      }
      edges(node);
      return [{ kind: "table", left: box.left - 4, right: box.right + 4, top: box.top - 2, bottom: box.bottom + 3, rows, columns }];
    });
  }

  async function pdfPages(buffer, signal) {
    await loadScript("pdf-text.js");
    signal.throwIfAborted();
    const task = BadgePdf.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: "cmaps/",
      standardFontDataUrl: "standard_fonts/",
      BinaryDataFactory: BadgePdf.BinaryDataFactory,
      disableWorkerRendering: true,
      disableFontFace: true,
      useWasm: false,
    });
    const cancel = () => { void task.destroy().catch(() => {}); };
    signal.addEventListener("abort", cancel, { once: true });
    const frames = [];
    try {
      const pdf = await task.promise;
      if (pdf.numPages > BadgePages.pageLimit) throw error("pdfPagesExceeded", { limit: BadgePages.pageLimit });
      for (let index = 1; index <= pdf.numPages; index++) {
        signal.throwIfAborted();
        const page = await pdf.getPage(index);
        const natural = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1080 / Math.max(natural.width, natural.height) });
        const canvas = BadgeDocumentLayout.canvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
        let render;
        const cancelRender = () => render?.cancel();
        signal.addEventListener("abort", cancelRender, { once: true });
        try {
          render = page.render({ canvas, viewport, background: "#fff" });
          const [operators, tableBoxes] = await Promise.all([page.getOperatorList(), pdfTables(page, viewport), render.promise]);
          signal.throwIfAborted();
          const images = pdfImages(operators, viewport);
          const scan = images.some((box) => box.right - box.left > canvas.width * .79 &&
            box.bottom - box.top > canvas.height * .79);
          const count = frames.length;
          BadgeDocumentLayout.split(frames, canvas, [...images, ...tableBoxes], { detectTables: true, scan });
          if (frames.length === count) BadgeDocumentLayout.fragment(frames, canvas,
            { left: 0, top: 0, right: canvas.width, bottom: canvas.height });
        } finally {
          signal.removeEventListener("abort", cancelRender);
          canvas.width = 0;
          page.cleanup();
        }
      }
    } catch (issue) {
      if (issue instanceof BadgePdf.PasswordException) throw error("pdfPassword");
      throw issue;
    } finally {
      signal.removeEventListener("abort", cancel);
      if (!signal.aborted) await task.destroy();
    }
    return frames;
  }

  async function read(file, signal, assets = []) {
    const extension = file.name.split(".").pop().toLowerCase();
    const isMarkdown = markdownFormats.has(extension);
    const isText = extension === "txt" || isMarkdown;
    if (!file.name.includes(".") || (!isText && extension !== "docx" && extension !== "pdf")) {
      throw error(extension === "doc" ? "useDocx" : "chooseDocument");
    }
    if (isText && file.size > BadgePages.textLimit) throw error("txtTooLarge");
    if (!isText && file.size > maxFile) throw error("documentTooLarge");
    const buffer = await file.arrayBuffer();
    signal.throwIfAborted();
    try {
      if (extension === "docx" || extension === "pdf") {
        const frames = await (extension === "docx" ? wordPages : pdfPages)(buffer, signal);
        signal.throwIfAborted();
        return { frames, extension };
      }
      const content = BadgePages.decode(buffer);
      if (content.includes("\0")) throw error("invalidTxt");
      if (!isMarkdown) return { content, extension };
      const { markdown, missing } = await readMarkdown(content, assets, signal);
      signal.throwIfAborted();
      return { extension, markdown, missing };
    } catch (issue) {
      signal.throwIfAborted();
      throw issue.translation ? issue : error(extension === "docx" ? "invalidWord" : extension === "pdf" ? "invalidPdf" : isMarkdown ? "invalidMarkdown" : "invalidTxt");
    }
  }

  function mergeAssets(existing, files) {
    const assets = new Map(existing.map((file) => [assetPath(file.name), file]));
    for (const file of files) {
      if (!imageTypes.test(file.type)) throw error("markdownImageFormat");
      assets.set(assetPath(file.name), file);
    }
    const values = [...assets.values()];
    if (values.reduce((sum, file) => sum + file.size, 0) > maxFile) throw error("markdownImagesTooLarge");
    return values;
  }

  return { read, renderMarkdown, mergeAssets };
})();
