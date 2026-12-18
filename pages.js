"use strict";

const BadgePages = (() => {
  const size = 360;
  const center = size / 2;
  const safeRadius = 160;
  const pageLimit = 150;
  const textLimit = 256 * 1024;
  const encoder = new TextEncoder();
  const segmenter = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : { segment: text => Array.from(text, segment => ({ segment })) };
  const themes = {
    dark: { background: "#000000", ink: "#ffffff", accent: "#ffffff" },
    paper: { background: "#ffffff", ink: "#000000", accent: "#000000" },
    media: { background: "#15141a" },
  };

  function decode(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (error) {
      if (bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) throw error;
      return new TextDecoder("windows-1251").decode(bytes);
    }
  }

  function textStyle(ctx, font) {
    ctx.font = `600 ${font}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
  }

  function paginate(ctx, text, { font, numbered }) {
    const tokens = text.replace(/\r\n?/g, "\n").replace(/\n(?:[^\S\n]*\n){2,}/g, "\n\n")
      .trim().match(/[^\s]+|\n/gu) || [];
    if (!tokens.length) return [];

    textStyle(ctx, font);
    const step = Math.ceil(font * 1.24);
    const middle = numbered ? 170 : center;
    const halfHeight = Math.ceil(font * .78);
    const maxRows = Math.floor((2 * (134 - halfHeight)) / step) + 1;
    const wordParts = new Map();
    const widthOf = (value) => {
      const metric = ctx.measureText(value);
      return 2 * Math.max(metric.width / 2, metric.actualBoundingBoxLeft, metric.actualBoundingBoxRight);
    };

    function fillRows(start, rowCount) {
      const lines = [];
      let { index, part } = start;
      for (let row = 0; row < rowCount && index < tokens.length; row++) {
        const y = middle + (row - (rowCount - 1) / 2) * step;
        const edge = Math.abs(y - center) + halfHeight;
        const maxWidth = 2 * Math.sqrt(safeRadius ** 2 - edge ** 2) - 6;
        let line = "";
        while (index < tokens.length) {
          const word = tokens[index];
          if (word === "\n") {
            index++;
            break;
          }
          let graphemes = wordParts.get(index);
          if (part ? graphemes.length - part <= 128 : word.length <= 256) {
            const remaining = part ? graphemes.slice(part).join("") : word;
            const candidate = line ? `${line} ${remaining}` : remaining;
            if (widthOf(candidate) <= maxWidth) {
              line = candidate;
              index++;
              part = 0;
              continue;
            }
          }
          if (line) break;

          if (!graphemes) {
            graphemes = [];
            for (const { segment } of segmenter.segment(word)) graphemes.push(segment);
            wordParts.set(index, graphemes);
          }
          while (part < graphemes.length && widthOf(line + graphemes[part]) <= maxWidth) {
            line += graphemes[part++];
          }
          // A single unusually wide grapheme can still be drawn within the row.
          if (!line) line = graphemes[part++];
          if (part === graphemes.length) {
            index++;
            part = 0;
          }
          break;
        }
        if (line) lines.push({ text: line, y, maxWidth });
      }
      while (tokens[index] === "\n") index++;
      return { index, part, lines };
    }

    const pages = [];
    let cursor = { index: 0, part: 0 };
    while (cursor.index < tokens.length) {
      if (pages.length === pageLimit) {
        throw BadgeI18n.error("tooManyPages", { limit: pageLimit });
      }
      let result = fillRows(cursor, maxRows);
      if (result.index === tokens.length) {
        for (let count = 1; count < maxRows; count++) {
          const trial = fillRows(cursor, count);
          if (trial.index === tokens.length) {
            result = trial;
            break;
          }
        }
      }
      pages.push(result.lines);
      cursor = result;
    }
    return pages;
  }

  function draw(canvas, page, index, total, { font, theme, numbered, colors }) {
    const ctx = canvas.getContext("2d", { alpha: false });
    const { background, ink, accent } = theme === "custom" ? colors : themes[theme];
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
    if (!page) return;

    textStyle(ctx, font);
    ctx.fillStyle = ink;
    for (const { text, y, maxWidth } of page) ctx.fillText(text, center, y, maxWidth);
    if (numbered && total > 1) {
      textStyle(ctx, 14);
      ctx.fillStyle = accent;
      ctx.fillText(`${index + 1} / ${total}`, center, 319);
    }
  }

  function drawRich(runs, fontSize, newCanvas, emit) {
    const canvas = newCanvas(size, size);
    const ctx = canvas.getContext("2d", { alpha: false });
    const words = [];
    let word = [];
    const flush = () => {
      if (word.length) words.push(word);
      word = [];
    };
    for (const { text, style } of runs) {
      for (const part of text.match(/[^\s]+|[^\S\n]+|\n/g) || []) {
        if (part === "\n") {
          flush();
          if (words.length && words.slice(-2).some(Boolean)) words.push(null);
        } else if (!part.trim()) flush();
        else word.push({ text: part, style });
      }
    }
    flush();
    while (words.length && !words.at(-1)) words.pop();
    if (!words.length) return;

    function sizeFor(style) {
      return style.heading ? Math.round(fontSize * (style.heading === 1 ? 1.24 : 1.12)) : fontSize;
    }

    function font(style) {
      ctx.font = `${style.italic ? "italic " : ""}${style.bold ? 700 : 600} ${sizeFor(style)}px ${style.mono ? "Consolas, monospace" : '"Segoe UI", Arial, sans-serif'}`;
    }
    function measure(part) {
      font(part.style);
      return { ...part, width: ctx.measureText(part.text).width };
    }
    const measured = words.map((parts) => parts?.map(measure));
    const wordWidth = (parts) => parts.reduce((sum, part) => sum + part.width, 0);
    const space = fontSize * .27;
    const step = Math.ceil(fontSize * 1.28);
    const glyphs = Math.ceil(fontSize * .79);
    const maxRows = Math.floor(2 * (142 - glyphs) / step) + 1;

    function layout(start, limit) {
      const rows = [];
      let { index, remainder } = start;
      for (let row = 0; row < limit && index < measured.length; row++) {
        const y = center + (row - (limit - 1) / 2) * step;
        const width = 2 * Math.sqrt(safeRadius ** 2 - (Math.abs(y - center) + glyphs) ** 2) - 6;
        const parts = [];
        let used = 0;
        while (index < measured.length) {
          const next = remainder || measured[index];
          if (!next) {
            index++;
            break;
          }
          const advance = wordWidth(next);
          if (used && used + space + advance > width) break;
          if (advance <= width) {
            if (used) {
              parts.push({ width: space });
              used += space;
            }
            parts.push(...next);
            used += advance;
            index++;
            remainder = null;
            continue;
          }
          const copy = [...next];
          while (copy.length) {
            const part = copy[0];
            if (part.width <= width - used) {
              parts.push(copy.shift());
              used += part.width;
              continue;
            }
            let prefix = "";
            font(part.style);
            for (const { segment } of segmenter.segment(part.text)) {
              if (prefix && ctx.measureText(prefix + segment).width > width - used) break;
              if (used && !prefix && ctx.measureText(segment).width > width - used) break;
              prefix += segment;
            }
            if (prefix) {
              const take = measure({ ...part, text: prefix });
              parts.push(take);
              used += take.width;
              if (prefix === part.text) copy.shift();
              else copy[0] = measure({ ...part, text: part.text.slice(prefix.length) });
            }
            break;
          }
          remainder = copy.length ? copy : null;
          if (!remainder) index++;
          break;
        }
        rows.push({ y, used, parts });
      }
      while (!remainder && !measured[index] && index < measured.length) index++;
      return { rows, index, remainder };
    }

    let cursor = { index: 0, remainder: null };
    while (cursor.index < measured.length) {
      let fit = layout(cursor, maxRows);
      if (fit.index === measured.length) {
        for (let count = 1; count < maxRows; count++) {
          const smaller = layout(cursor, count);
          if (smaller.index === measured.length) { fit = smaller; break; }
        }
      }
      const frame = newCanvas(size, size);
      const paint = frame.getContext("2d", { alpha: false });
      paint.fillStyle = "#fff";
      paint.fillRect(0, 0, size, size);
      paint.textBaseline = "middle";
      for (const { y, used, parts } of fit.rows) {
        let x = center - used / 2;
        for (const part of parts) {
          if (part.text) {
            font(part.style);
            paint.font = ctx.font;
            const em = sizeFor(part.style);
            paint.fillStyle = part.style.link ? "#174a78" : "#1d2735";
            if (part.style.mark) {
              paint.fillStyle = "#ffe09a";
              paint.fillRect(x, y - em * .48, part.width, em * .96);
              paint.fillStyle = "#1d2735";
            }
            paint.fillText(part.text, x, y);
            const stroke = Math.max(1.3, em * .065);
            if (part.style.underline || part.style.link) paint.fillRect(x, y + em * .42, part.width, stroke);
            if (part.style.strike) paint.fillRect(x, y, part.width, stroke);
          }
          x += part.width;
        }
      }
      emit(frame);
      cursor = fit;
    }
  }

  function jpegEncoder(canvas, quality) {
    // jpeg-js keeps the badge's 4:4:4 sampling at reduced quality.
    const encoder = new JPEGEncoder(quality);
    const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    return () => encoder.encode(context.getImageData(0, 0, canvas.width, canvas.height));
  }

  function jpegPreview(output, onError) {
    const raw = document.createElement("canvas");
    raw.width = raw.height = size;
    const ctx = output.getContext("2d", { alpha: false });
    let encode, currentQuality, pending, revision = 0, tick = 0, running = false;

    function schedule() {
      if (!tick && !running && pending) tick = requestAnimationFrame(present);
    }

    async function present() {
      tick = 0;
      const task = pending;
      pending = null;
      const version = revision;
      running = true;
      try {
        let bytes = task.bytes;
        if (!bytes) {
          if (currentQuality !== task.quality) {
            currentQuality = task.quality;
            encode = jpegEncoder(raw, currentQuality);
          }
          task.draw(raw);
          bytes = encode();
        }
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
        try {
          if (version === revision) {
            ctx.drawImage(bitmap, 0, 0);
            output.dispatchEvent(new Event("badge-frame"));
          }
        } finally {
          bitmap.close();
        }
      } catch (issue) {
        if (version === revision) onError(issue);
      } finally {
        running = false;
        schedule();
      }
    }

    return {
      draw(draw, quality) { pending = { draw, quality }; schedule(); },
      bytes(bytes) { pending = { bytes }; schedule(); },
      cancel() {
        revision++;
        pending = null;
        cancelAnimationFrame(tick);
        tick = 0;
      },
    };
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    return value;
  });

  function zip(frames) {
    const files = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;
    frames.forEach((frame, index) => {
      const name = encoder.encode(`page-${String(index + 1).padStart(3, "0")}.jpg`);
      let crc = 0xffffffff;
      for (const byte of frame) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
      crc ^= 0xffffffff;

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(12, 0x21, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, frame.length, true);
      local.setUint32(22, frame.length, true);
      local.setUint16(26, name.length, true);
      files.push(local.buffer, name, frame);

      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      entry.setUint16(6, 20, true);
      entry.setUint16(14, 0x21, true);
      entry.setUint32(16, crc, true);
      entry.setUint32(20, frame.length, true);
      entry.setUint32(24, frame.length, true);
      entry.setUint16(28, name.length, true);
      entry.setUint32(42, offset, true);
      directory.push(entry.buffer, name);
      offset += local.byteLength + name.length + frame.length;
      directorySize += entry.byteLength + name.length;
    });
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, frames.length, true);
    end.setUint16(10, frames.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...files, ...directory, end.buffer], { type: "application/zip" });
  }

  return { size, textLimit, pageLimit, decode, paginate, draw, drawRich, jpegEncoder, jpegPreview, zip };
})();
