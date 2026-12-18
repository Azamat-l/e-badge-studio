"use strict";

const BadgeDocumentLayout = (() => {
  const { size, pageLimit } = BadgePages;

  function canvas(width, height) {
    const result = document.createElement("canvas");
    result.width = width;
    result.height = height;
    return result;
  }

  function add(frames, frame) {
    if (frames.length >= pageLimit) throw BadgeI18n.error("tooManyPages", { limit: pageLimit });
    frames.push(frame);
  }

  function fragment(frames, image, { left, top, right, bottom }) {
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) return;
    const frame = canvas(size, size);
    const ctx = frame.getContext("2d", { alpha: false });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingQuality = "high";
    const scale = 347 / Math.hypot(width, height);
    const w = width * scale;
    const h = height * scale;
    ctx.drawImage(image, left, top, width, height, (size - w) / 2, (size - h) / 2, w, h);
    add(frames, frame);
  }

  function raster(image) {
    const bitmap = canvas(image.width, image.height);
    const ctx = bitmap.getContext("2d", { alpha: false, willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    ctx.drawImage(image, 0, 0);
    return { bitmap, ctx };
  }

  function inkMask(ctx, darkRules = false) {
    const { width, height } = ctx.canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    return Uint8Array.from({ length: width * height }, (_, i) =>
      (darkRules
        ? Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < 205
        : Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < 227) ? 1 : 0);
  }

  function bounds(mask, stride, area) {
    let left = area.right, right = area.left, top = area.bottom, bottom = area.top;
    for (let y = area.top; y < area.bottom; y++) {
      for (let x = area.left; x < area.right; x++) {
        if (!mask[y * stride + x]) continue;
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
      }
    }
    if (right <= left || bottom <= top) return null;
    const pad = 3;
    return {
      left: Math.max(area.left, left - pad), right: Math.min(area.right, right + pad),
      top: Math.max(area.top, top - pad), bottom: Math.min(area.bottom, bottom + pad),
    };
  }

  function segments(start, end, size, gaps, wiggle, overlap) {
    const result = [];
    while (end - start > size * 1.16) {
      const ideal = Math.round(start + size);
      const cut = gaps.filter((point) => point >= ideal - wiggle && point <= ideal + wiggle && point < end - size * .2)
        .reduce((best, point) => best === null || Math.abs(ideal - point) < Math.abs(ideal - best) ? point : best, null);
      const next = cut ?? ideal;
      result.push([start, next]);
      start = next - (cut === null ? overlap : 0);
    }
    result.push([start, end]);
    return result;
  }

  function whitespace(mask, stride, rect, horizontal) {
    const points = [];
    const begin = horizontal ? rect.top : rect.left;
    const end = horizontal ? rect.bottom : rect.right;
    const a = horizontal ? rect.left : rect.top;
    const b = horizontal ? rect.right : rect.bottom;
    let gap = -1;
    for (let position = begin; position <= end; position++) {
      let blank = position < end;
      for (let i = a; blank && i < b; i++) {
        blank = !mask[horizontal ? position * stride + i : i * stride + position];
      }
      if (blank && gap === -1) gap = position;
      if (!blank && gap !== -1) {
        if (position - gap >= 2 && gap > begin && position < end) points.push(Math.floor((gap + position) / 2));
        gap = -1;
      }
    }
    return points;
  }

  function attachments(frames, image, box, tileWidth) {
    if (box.kind === "photo") {
      fragment(frames, image, box);
      return;
    }
    const rows = segments(box.top, box.bottom, tileWidth, box.rows || [], tileWidth * .2, 9);
    const columns = segments(box.left, box.right, tileWidth, box.columns || [], tileWidth * .2, 9);
    for (const [top, bottom] of rows) {
      for (const [left, right] of columns) fragment(frames, image, { left, right, top, bottom });
    }
  }

  function split(frames, image, objects, { detectTables = false, scan = false } = {}) {
    const { bitmap, ctx } = raster(image);
    const { width, height } = bitmap;
    const page = { left: 0, top: 0, right: width, bottom: height };
    const baseWidth = Math.max(95, Math.round(Math.min(width, height * .92) * .68));
    const initial = inkMask(ctx);
    const boxes = objects.map((box) => ({
      ...box,
      left: Math.max(0, Math.floor(box.left) - 1), right: Math.min(width, Math.ceil(box.right) + 1),
      top: Math.max(0, Math.floor(box.top) - 1), bottom: Math.min(height, Math.ceil(box.bottom) + 1),
    })).filter((box) => box.right - box.left >= 8 && box.bottom - box.top >= 8);
    if (scan) {
      const area = bounds(initial, width, page) || page;
      // Scans are a single image. Follow blank rows between lines if they are visible.
      area.rows = whitespace(initial, width, area, true);
      area.columns = whitespace(initial, width, area, false);
      if (!area.columns.length) {
        for (const [top, bottom] of segments(area.top, area.bottom, Math.round((area.right - area.left) * .66),
          area.rows, baseWidth * .22, 12)) fragment(frames, image, { ...area, top, bottom });
      } else attachments(frames, image, area, baseWidth);
      return;
    }

    if (detectTables) {
      const gridTables = tables(inkMask(ctx, true), width, height, boxes.filter((box) => box.kind === "photo"));
      for (const grid of gridTables) {
        const existing = boxes.find((box) => {
          if (box.kind !== "table") return false;
          const x = Math.max(0, Math.min(box.right, grid.right) - Math.max(box.left, grid.left));
          const y = Math.max(0, Math.min(box.bottom, grid.bottom) - Math.max(box.top, grid.top));
          return x * y > .65 * Math.min((box.right - box.left) * (box.bottom - box.top),
            (grid.right - grid.left) * (grid.bottom - grid.top));
        });
        if (existing) Object.assign(existing, {
          left: Math.min(existing.left, grid.left), right: Math.max(existing.right, grid.right),
          top: Math.min(existing.top, grid.top), bottom: Math.max(existing.bottom, grid.bottom),
          rows: grid.rows, columns: grid.columns,
        });
        else boxes.push(grid);
      }
    }
    const ordered = boxes.filter((box, index) => !boxes.some((other, otherIndex) =>
      index !== otherIndex && contains(other, box) && (!contains(box, other) || otherIndex < index)));
    ordered.sort((a, b) => a.top - b.top || a.left - b.left);
    ctx.fillStyle = "#fff";
    for (const box of ordered) ctx.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    const mask = ordered.length ? inkMask(ctx) : initial;

    function text(top, bottom) {
      const area = bounds(mask, width, { ...page, top, bottom });
      if (!area) return;
      const textWidth = area.right - area.left;
      const columnLimit = Math.max(baseWidth, Math.round(textWidth / 2));
      const deep = Math.round(Math.min(textWidth, columnLimit * 1.12) * .64);
      const rows = segments(area.top, area.bottom, Math.max(58, deep),
        whitespace(mask, width, area, true), Math.min(42, deep * .23), 11);
      for (const [y0, y1] of rows) {
        const band = bounds(mask, width, { ...area, top: y0, bottom: y1 });
        if (!band) continue;
        const gaps = whitespace(mask, width, band, false).filter((x) =>
          x - band.left > (band.right - band.left) * .3 && band.right - x > (band.right - band.left) * .3);
        // Keep full prose lines together. Split side-by-side columns at a stable gutter;
        // wide tables and scans use explicit tiles instead.
        const columns = gaps.length && band.right - band.left > baseWidth * 1.23
          ? segments(band.left, band.right, columnLimit, gaps, columnLimit * .28, 8)
          : [[band.left, band.right]];
        for (const [left, right] of columns) {
          const part = bounds(mask, width, { ...band, left, right });
          if (part) fragment(frames, bitmap, part);
        }
      }
    }

    let top = 0;
    for (let index = 0; index < ordered.length;) {
      const first = ordered[index];
      text(top, first.top);
      let bottom = first.bottom;
      const group = [first];
      while (++index < ordered.length && ordered[index].top < bottom) {
        group.push(ordered[index]);
        bottom = Math.max(bottom, ordered[index].bottom);
      }
      for (const box of group) attachments(frames, image, box, Math.round(baseWidth * .74));
      text(first.top, bottom);
      top = bottom;
    }
    text(top, height);
  }

  const contains = (outer, inner) =>
    outer.top <= inner.top && outer.left <= inner.left && outer.bottom >= inner.bottom && outer.right >= inner.right;

  function rules(mask, width, height, horizontal, ignored) {
    const along = horizontal ? width : height;
    const across = horizontal ? height : width;
    const minimum = horizontal ? Math.max(36, width * .074) : Math.max(23, height * .029);
    const result = [];
    for (let at = 0; at < across; at++) {
      let start = 0;
      for (let position = 0; position <= along; position++) {
        const x = horizontal ? position : at;
        const y = horizontal ? at : position;
        if (position < along && mask[y * width + x]) continue;
        if (position - start >= minimum) {
          const a = horizontal ? { left: start, right: position, top: at, bottom: at } :
            { left: at, right: at, top: start, bottom: position };
          if (!ignored.some((box) => contains(box, a))) {
            const previous = result.findLast((line) => at - line.at <= 3 &&
              Math.abs(start - line.start) <= 4 && Math.abs(position - line.end) <= 4);
            if (!previous) result.push({ at, start, end: position });
          }
        }
        start = position + 1;
      }
    }
    return result.slice(0, 320);
  }

  function tables(mask, width, height, ignored) {
    const horizontal = rules(mask, width, height, true, ignored);
    const vertical = rules(mask, width, height, false, ignored);
    const groups = [];
    for (const h of horizontal) {
      const crossings = vertical.filter((v) =>
        v.at >= h.start - 4 && v.at <= h.end + 4 && h.at >= v.start - 4 && h.at <= v.end + 4);
      if (crossings.length < 2) continue;
      const matches = groups.filter((group) => group.vertical.some((v) => crossings.includes(v)));
      const group = { horizontal: [h], vertical: crossings };
      for (const match of matches) {
        group.horizontal.push(...match.horizontal);
        group.vertical.push(...match.vertical);
        groups.splice(groups.indexOf(match), 1);
      }
      group.vertical = [...new Set(group.vertical)];
      groups.push(group);
    }
    return groups.filter(({ horizontal: h, vertical: v }) => h.length >= 2 && v.length >= 2 &&
      (Math.max(...h.map((line) => line.at)) - Math.min(...h.map((line) => line.at))) >= 22
    ).map(({ horizontal: h, vertical: v }) => ({
      kind: "table",
      left: Math.max(0, Math.min(...v.map((line) => line.at), ...h.map((line) => line.start)) - 2),
      right: Math.min(width, Math.max(...v.map((line) => line.at), ...h.map((line) => line.end)) + 3),
      top: Math.max(0, Math.min(...h.map((line) => line.at), ...v.map((line) => line.start)) - 2),
      bottom: Math.min(height, Math.max(...h.map((line) => line.at), ...v.map((line) => line.end)) + 3),
      rows: h.map((line) => line.at),
      columns: v.map((line) => line.at),
    }));
  }

  return { canvas, add, split, fragment, attachments };
})();
