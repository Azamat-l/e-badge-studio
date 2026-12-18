"use strict";

const BadgeMedia = (() => {
  const { t, msg, format, error: localizedError } = BadgeI18n;
  const maxPhotos = 40;
  const maxClipSeconds = 10;
  const stripFrames = 7;
  const maxSourceBytes = 100 * 1024 * 1024;
  const matte = "#15141a";
  const pictureExtensions = /\.(jpe?g|png|webp)$/i;
  const videoExtensions = /\.(mp4|webm|mov|m4v)$/i;
  const defaultCrop = () => ({ fit: "cover", zoom: 1, x: 0, y: 0 });
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function waitForMedia(video, name, apply, errorMessage) {
    return new Promise((resolve, reject) => {
      function finish(error) {
        clearTimeout(timeout);
        video.removeEventListener(name, onReady);
        video.removeEventListener("error", onError);
        if (error) reject(error);
        else resolve();
      }
      const onReady = () => finish();
      const onError = () => finish(localizedError(errorMessage));
      const timeout = setTimeout(onError, 10000);
      video.addEventListener(name, onReady, { once: true });
      video.addEventListener("error", onError, { once: true });
      try {
        apply();
      } catch {
        onError();
      }
    });
  }

  async function seek(video, time) {
    if (video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - time) < 0.0001) return;
    await waitForMedia(video, "seeked", () => { video.currentTime = time; }, "frameReadError");
  }

  function cropRect(width, height, crop, size = BadgePages.size) {
    const baseScale = crop.fit === "contain"
      ? size / (Math.SQRT2 * Math.max(width, height))
      : size / Math.min(width, height);
    const w = width * baseScale * crop.zoom;
    const h = height * baseScale * crop.zoom;
    const panX = Math.abs(w - size) / 2;
    const panY = Math.abs(h - size) / 2;
    return { w, h, x: (size - w) / 2 + panX * crop.x, y: (size - h) / 2 + panY * crop.y, panX, panY };
  }

  function draw(canvas, source, crop) {
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    const size = canvas.width;
    const width = source.videoWidth || source.displayWidth || source.width;
    const height = source.videoHeight || source.displayHeight || source.height;
    const { x, y, w, h } = cropRect(width, height, crop, size);
    ctx.fillStyle = matte;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(source, x, y, w, h);
  }

  function thumbnail(source) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 80;
    draw(canvas, source, defaultCrop());
    return canvas.toDataURL("image/jpeg", .72);
  }

  function gifTiming(data) {
    const bytes = new Uint8Array(data);
    if (bytes.length < 13 || String.fromCharCode(...bytes.slice(0, 3)) !== "GIF") throw localizedError("noGifFrames");
    const ends = [];
    const colorTable = (flags) => flags & 0x80 ? 3 * (2 ** ((flags & 7) + 1)) : 0;
    let offset = 13 + colorTable(bytes[10]);
    let delay = 100;
    let elapsed = 0;
    function subBlocks() {
      while (offset < bytes.length) {
        const size = bytes[offset++];
        if (!size) return;
        offset += size;
      }
      throw localizedError("noGifFrames");
    }

    while (offset < bytes.length) {
      const marker = bytes[offset++];
      if (marker === 0x3b) break;
      if (marker === 0x21) {
        const label = bytes[offset++];
        if (label === 0xf9 && bytes[offset] === 4 && offset + 5 < bytes.length) {
          const hundredths = bytes[offset + 2] | (bytes[offset + 3] << 8);
          // Browsers normalize zero and single-centisecond delays to 100 ms.
          delay = hundredths < 2 ? 100 : hundredths * 10;
        }
        subBlocks();
      } else if (marker === 0x2c && offset + 9 < bytes.length) {
        offset += 10 + colorTable(bytes[offset + 8]);
        subBlocks();
        elapsed += delay;
        ends.push(elapsed / 1000);
        delay = 100;
      } else throw localizedError("noGifFrames");
    }
    if (!ends.length) throw localizedError("noGifFrames");
    return ends;
  }

  function gifFrameAt(ends, time) {
    let lo = 0, hi = ends.length - 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (time < ends[mid]) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  async function gifDecoder(item, signal) {
    if (!("ImageDecoder" in window) || !await ImageDecoder.isTypeSupported("image/gif")) throw localizedError("gifBrowser");
    const data = await (item.gifData ||= item.file.arrayBuffer());
    signal?.throwIfAborted();
    return new ImageDecoder({ data, type: "image/gif" });
  }

  async function filmstrip(item, signal, showFrame) {
    const timeAt = (column) => item.duration * ((column + .5) / stripFrames);
    if (item.kind === "video") {
      const probe = document.createElement("video");
      try {
        await waitForMedia(probe, "loadeddata", () => { probe.src = item.url; }, "videoOpenError");
        for (let column = 0; column < stripFrames; column++) {
          signal.throwIfAborted();
          await seek(probe, timeAt(column));
          signal.throwIfAborted();
          showFrame(column, thumbnail(probe));
        }
      } finally {
        probe.removeAttribute("src");
        probe.load();
      }
    } else {
      const decoder = await gifDecoder(item, signal);
      let previous = -1;
      let still;
      try {
        for (let column = 0; column < stripFrames; column++) {
          signal.throwIfAborted();
          const index = gifFrameAt(item.gifEnds, timeAt(column));
          if (index !== previous) {
            const { image } = await decoder.decode({ frameIndex: index });
            try { still = thumbnail(image); } finally { image.close(); }
            previous = index;
          }
          signal.throwIfAborted();
          showFrame(column, still);
        }
      } finally {
        decoder.close();
      }
    }
  }

  async function encodePhotos(items, encodeFrame, notify, signal) {
    const frames = [];
    for (const [index, item] of items.entries()) {
      signal?.throwIfAborted();
      const bitmap = await createImageBitmap(item.file);
      try {
        frames.push(encodeFrame(bitmap, item));
      } finally {
        bitmap.close();
      }
      notify(index + 1, items.length);
    }
    return frames;
  }

  // loadeddata can fire before a paused decoder exposes its first drawable frame.
  // Drawing the video directly then silently leaves only the canvas background.
  async function snapshot(video, signal) {
    for (let attempt = 0; attempt < 12; attempt++) {
      signal?.throwIfAborted();
      if (!video.seeking && video.readyState >= 2) {
        try {
          return typeof VideoFrame === "function" ? new VideoFrame(video) : await createImageBitmap(video);
        } catch (error) {
          if (error.name !== "InvalidStateError") throw localizedError("frameReadError");
        }
      }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw localizedError("frameReadError");
  }

  async function encodeVideo(item, clip, fps, encodeFrame, notify, signal) {
    const frames = [];
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    try {
      await waitForMedia(video, "loadeddata", () => { video.src = item.url; }, "videoOpenError");
      const length = Math.min(clip.length, video.duration - clip.start);
      if (!(length > 0)) throw localizedError("frameReadError");
      const count = Math.max(1, Math.round(length * fps));
      // Seek just inside each interval, including the first one at time zero.
      const inset = Math.min(0.001, length / 2);
      for (let index = 0; index < count; index++) {
        signal?.throwIfAborted();
        await seek(video, clip.start + index / fps + inset);
        const frame = await snapshot(video, signal);
        try {
          signal?.throwIfAborted();
          frames.push(encodeFrame(frame, item));
        } finally {
          frame.close();
        }
        notify(index + 1, count);
      }
    } finally {
      video.removeAttribute("src");
      video.load();
    }
    return { frames, animation: { frameMs: 1000 / fps, sequence: frames.map((_, index) => index) } };
  }

  async function encodeGif(item, clip, fps, encodeFrame, notify, signal) {
    const frameMs = 1000 / fps;
    const interval = 1 / fps;
    const limit = Math.max(1, Math.ceil(clip.length * fps - 0.00001));
    const frames = [];
    const sequence = [];
    const decoder = await gifDecoder(item, signal);
    const sampleFrame = (slot) => {
      const offset = slot * interval;
      const midpoint = offset + Math.min(interval, clip.length - offset) / 2;
      return gifFrameAt(item.gifEnds, clip.start + midpoint);
    };
    try {
      while (sequence.length < limit) {
        signal?.throwIfAborted();
        const index = sampleFrame(sequence.length);
        let next = sequence.length + 1;
        while (next < limit && sampleFrame(next) === index) next++;
        const { image } = await decoder.decode({ frameIndex: index });
        try {
          signal?.throwIfAborted();
          const frameIndex = frames.length;
          const bytes = encodeFrame(image, item);
          const repeats = next - sequence.length;
          frames.push(bytes);
          sequence.push(...Array(repeats).fill(frameIndex));
          notify(sequence.length, limit, bytes, repeats);
        } finally {
          image.close();
        }
        if (signal) await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (!sequence.length) throw localizedError("noGifFrames");
    } finally {
      decoder.close();
    }
    return { frames, animation: { frameMs, sequence } };
  }

  function create(onChange, showFill, onCrop) {
    const el = (id) => document.getElementById(id);
    const input = el("media-input");
    const drop = el("media-drop");
    const order = el("media-order");
    const fit = el("media-fit");
    const kind = el("media-kind");
    const slide = el("media-slide");
    const trimIn = el("media-in");
    const trimOut = el("media-out");
    const timeline = el("media-timeline");
    const track = el("media-track");
    const strip = el("media-strip");
    const inTime = el("media-in-time");
    const outTime = el("media-out-time");
    const selectionTime = el("media-selection-time");
    const fps = el("media-fps");
    const compressed = el("media-compressed");
    const video = el("media-video");
    const frame = el("media-frame");
    const zoom = el("media-zoom");
    const reset = el("media-reset");
    const quality = el("media-quality");
    const qualityAuto = el("media-quality-auto");
    const scrub = el("media-scrub");
    const timeLabel = el("media-time");
    const play = el("media-play");
    const pick = el("media-pick");
    const up = el("media-up");
    const down = el("media-down");
    const remove = el("media-remove");
    const options = [pick, up, down, remove, fit, kind, slide, trimIn, trimOut, fps, play, zoom, reset, quality, qualityAuto, scrub];
    let active = false;
    let loading = false;
    let locked = false;
    let index = 0;
    let items = [];
    let slideshowTimer = null;
    let previewPlaying = false;
    let previewRequest = 0;
    let previewTick = 0;
    let drag = null;
    let sorting = null;
    let displayedItem = null;
    let photo = null;
    let gif = null;
    let filmstripTask = null;
    let trimStart = 0;
    let trimEnd = 0;
    let cursor = 0;
    let displayedStamp = "";
    let nextVideoFrame = 0;
    const customQuality = new Map();
    const jpeg = BadgePages.jpegPreview(compressed, () => status(msg("compressedPreviewError"), true));
    const timeFormatter = () => new Intl.NumberFormat(BadgeI18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    let fractional = timeFormatter();
    const decimalSeparator = () => fractional.formatToParts(.1).find((token) => token.type === "decimal").value;
    let decimal = decimalSeparator();
    let lastStatus = { text: "", error: false };

    const currentKind = () => items[0]?.kind;
    const moving = () => currentKind() === "video" || currentKind() === "gif";
    const duration = () => items[0]?.duration || 0;
    const canPlayVideo = () => video.readyState >= HTMLMediaElement.HAVE_METADATA && !video.error;
    const qualityValue = () => customQuality.get(currentKind()) ?? (currentKind() === "photo" ? 72 : 62);
    const slideshow = () => currentKind() === "photo" && items.length > 1 && kind.value === "slideshow";
    const clip = () => ({ start: trimStart, length: trimEnd - trimStart });

    function status(text, error = false) {
      lastStatus = { text, error };
      const node = el("media-status");
      node.textContent = format(text);
      node.hidden = !text;
      node.toggleAttribute("data-error", error);
    }

    function setPlaying(playing) {
      previewPlaying = playing;
      play.toggleAttribute("data-playing", playing);
      play.setAttribute("aria-label", t(playing ? "pause" : "play"));
    }

    function stopPreview() {
      previewRequest++;
      video.pause();
      cancelAnimationFrame(previewTick);
      clearInterval(slideshowTimer);
      slideshowTimer = null;
      setPlaying(false);
    }

    function syncPlayButton() {
      play.disabled = locked || loading || (currentKind() === "video" && !canPlayVideo());
    }

    function stamp(time) {
      const hundredths = Math.round(time * 100);
      const minutes = Math.floor(hundredths / 6000);
      const seconds = Math.floor(hundredths / 100) % 60;
      const part = hundredths % 100;
      return `${minutes}:${String(seconds).padStart(2, "0")}${part ? decimal + String(part).padStart(2, "0") : ""}`;
    }

    function updateClock() {
      if (!moving()) return;
      const current = clamp(cursor, trimStart, trimEnd);
      const position = stamp(current);
      const text = `${position} / ${stamp(duration())}`;
      if (displayedStamp !== text) {
        displayedStamp = text;
        scrub.value = String(current);
        scrub.setAttribute("aria-valuetext", position);
        timeLabel.value = text;
      }
    }

    function updateTimeline() {
      if (!moving()) return;
      const trackMax = Math.ceil(duration() * 100) / 100;
      for (const control of [trimIn, trimOut, scrub]) control.max = String(trackMax);
      trimIn.value = String(trimStart);
      trimOut.value = String(trimEnd);
      inTime.value = stamp(trimStart);
      outTime.value = stamp(trimEnd);
      trimIn.setAttribute("aria-valuetext", inTime.value);
      trimOut.setAttribute("aria-valuetext", outTime.value);
      selectionTime.value = t("trimDuration", { time: stamp(trimEnd - trimStart) });
      track.style.setProperty("--trim-in", `${trimStart / trackMax * 100}%`);
      track.style.setProperty("--trim-out", `${trimEnd / trackMax * 100}%`);
      displayedStamp = "";
      updateClock();
    }

    function updateFilmstrip(item) {
      filmstripTask?.abort();
      strip.replaceChildren();
      if (!item?.duration) return;
      const frames = Array.from({ length: stripFrames }, (_, column) => {
        const image = new Image();
        image.alt = "";
        image.draggable = false;
        image.src = item.filmstrip?.[column] || item.thumbnail;
        return image;
      });
      strip.append(...frames);
      if (item.filmstrip?.filter(Boolean).length === stripFrames) return;
      const controller = new AbortController();
      filmstripTask = controller;
      item.filmstrip ||= [];
      void filmstrip(item, controller.signal, (column, still) => {
        item.filmstrip[column] = still;
        frames[column].src = still;
      }).catch(() => { /* Keep the fallback thumbnail when a frame is unavailable. */ });
    }

    function followVideo(now = performance.now()) {
      if (!previewPlaying) return;
      const fragment = clip();
      if (!video.seeking && video.currentTime >= fragment.start + fragment.length) {
        video.currentTime = fragment.start;
      }
      cursor = video.currentTime;
      updateClock();
      if (!video.seeking && now >= nextVideoFrame) {
        redrawPreview();
        nextVideoFrame = now + 1000 / Number(fps.value);
      }
      previewTick = requestAnimationFrame(followVideo);
    }

    async function playVideo(rewind = false) {
      if (!active || locked || loading || currentKind() !== "video" || !canPlayVideo()) return;
      const request = ++previewRequest;
      const fragment = clip();
      if (rewind || video.currentTime < fragment.start || video.currentTime >= fragment.start + fragment.length) {
        video.currentTime = fragment.start;
      }
      cursor = video.currentTime;
      setPlaying(true);
      try {
        await video.play();
        if (request === previewRequest) {
          cancelAnimationFrame(previewTick);
          followVideo();
        }
      } catch (error) {
        if (request !== previewRequest) return;
        stopPreview();
        if (error.name !== "NotAllowedError") status(msg("videoPlayError"), true);
      }
    }

    function drawPreviewCrop() {
      const item = items[index];
      if (!item) return;
      const { crop } = item;
      const rect = cropRect(item.width, item.height, crop);
      frame.toggleAttribute("data-movable", !locked && !loading && Boolean(rect.panX || rect.panY));
      fit.value = crop.fit;
      zoom.value = String(crop.zoom);
      showFill(zoom);
      el("media-zoom-value").textContent = `${Math.round(crop.zoom * 100)}%`;
    }

    function stopGif() {
      if (!gif) return;
      gif.controller.abort();
      clearTimeout(gif.timer);
      cancelAnimationFrame(gif.tick);
      gif = null;
    }

    function showGif(item) {
      const rate = Number(fps.value);
      const fragment = clip();
      const quality = qualityValue();
      const signature = [rate, fragment.start, fragment.length, quality, ...Object.values(item.crop)].join("/");
      if (gif?.signature === signature) return;
      stopGif();
      const state = { signature, controller: new AbortController(), slots: [], done: false, last: null, anchor: null };
      gif = state;
      const source = { ...item, crop: { ...item.crop } };
      const frameMs = 1000 / rate;

      function animate(now) {
        if (gif !== state) return;
        if (previewPlaying) {
          state.anchor ??= now - (cursor - fragment.start) * 1000;
          const elapsed = Math.max(0, now - state.anchor);
          const lengthMs = fragment.length * 1000;
          cursor = fragment.start + (state.done ? elapsed % lengthMs : Math.min(elapsed, state.slots.length * frameMs, lengthMs)) / 1000;
        } else state.anchor = null;
        const index = Math.min(state.slots.length - 1, Math.max(0, Math.floor((cursor - fragment.start) * 1000 / frameMs)));
        const bytes = state.slots[index];
        if (bytes && bytes !== state.last) {
          state.last = bytes;
          jpeg.bytes(bytes);
        }
        updateClock();
        state.tick = requestAnimationFrame(animate);
      }

      state.timer = setTimeout(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = BadgePages.size;
        const encode = BadgePages.jpegEncoder(canvas, quality);
        try {
          source.gifData = item.gifData ||= item.file.arrayBuffer();
          await encodeGif(source, fragment, rate, (input) => { draw(canvas, input, source.crop); return encode(); },
            (_, __, bytes, repeats) => {
              const first = !state.slots.length;
              for (let i = 0; i < repeats; i++) state.slots.push(bytes);
              if (first) {
                animate(performance.now());
              }
            }, state.controller.signal);
          state.done = true;
        } catch (issue) {
          if (gif !== state) return;
          stopGif();
          status(issue.translation || msg("compressedPreviewError"), true);
        }
      }, 55);
    }

    function redrawPreview() {
      const item = displayedItem;
      if (!item || locked || loading) return;
      const quality = qualityValue();
      if (item.kind === "gif") {
        showGif(item);
      } else if (item.kind === "video") {
        if (video.readyState >= 2 && !video.seeking) jpeg.draw((canvas) => draw(canvas, video, item.crop), quality);
      } else if (photo?.bitmap) jpeg.draw((canvas) => draw(canvas, photo.bitmap, item.crop), quality);
    }

    function show() {
      const item = active ? items[index] : null;
      frame.hidden = !item;
      if (item !== displayedItem) {
        displayedItem = item;
        jpeg.cancel();
        stopGif();
        updateFilmstrip(item);
        photo?.bitmap?.close();
        photo = null;
        const ctx = compressed.getContext("2d", { alpha: false });
        ctx.fillStyle = matte;
        ctx.fillRect(0, 0, BadgePages.size, BadgePages.size);
        if (item?.kind === "photo") {
          const current = {};
          photo = current;
          createImageBitmap(item.file).then((bitmap) => {
            if (photo !== current) bitmap.close();
            else {
              current.bitmap = bitmap;
              redrawPreview();
            }
          }).catch(() => { if (photo === current) status(msg("compressedPreviewError"), true); });
        }
      }
      if (item) {
        if (item.kind === "video" && video.getAttribute("src") !== item.url) video.src = item.url;
        drawPreviewCrop();
        redrawPreview();
      }
      for (const [position, row] of Array.from(order.children).entries()) {
        row.firstElementChild.setAttribute("aria-pressed", String(position === index));
      }
      updateTimeline();
    }

    function update(busy) {
      if (busy || loading || !active) finishSort();
      const changedLock = busy !== locked;
      if (busy && changedLock) {
        stopPreview();
        stopGif();
        jpeg.cancel();
      }
      locked = busy;
      for (const control of options) control.disabled = busy || loading;
      for (const row of order.children) row.firstElementChild.disabled = busy || loading;
      up.disabled ||= index <= 0;
      down.disabled ||= index >= items.length - 1;
      el("media-files").hidden = !items.length;
      el("media-settings").hidden = !items.length;
      el("media-kind-field").hidden = currentKind() !== "photo" || items.length < 2;
      el("media-slide-field").hidden = !slideshow();
      el("media-fps-field").hidden = !moving();
      const showTimeline = active && moving();
      play.hidden = !active || (!slideshow() && !showTimeline);
      syncPlayButton();
      el("media-playback").hidden = !showTimeline;
      timeline.hidden = !showTimeline;
      el("media-crop").hidden = !active || !items.length;
      frame.tabIndex = busy ? -1 : 0;
      if (active) drawPreviewCrop();
      if (changedLock && !busy) redrawPreview();
      quality.value = String(qualityValue());
      showFill(quality);
      qualityAuto.hidden = !customQuality.has(currentKind());
      el("media-quality-value").textContent = qualityAuto.hidden ? t("autoValue", { quality: qualityValue() }) : String(qualityValue());
    }

    function changed({ redrawList = false } = {}) {
      if (redrawList) {
        finishSort();
        order.classList.toggle("sortable", items.length > 1);
        order.replaceChildren(...items.map((item, position) => {
          const row = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "library-item";
          button.dataset.position = position;
          button.title = item.file.name;
          const orderNumber = document.createElement("span");
          orderNumber.className = "library-position";
          orderNumber.textContent = position + 1;
          const preview = new Image();
          preview.alt = "";
          preview.draggable = false;
          preview.src = item.thumbnail;
          const info = document.createElement("span");
          const name = document.createElement("span");
          name.className = "library-name";
          name.textContent = item.file.name;
          const meta = document.createElement("span");
          meta.className = "library-meta";
          meta.textContent = item.kind === "video" ? t("videoLabel", { duration: fractional.format(item.duration) })
            : item.kind === "gif" ? "GIF" : `${item.width} × ${item.height}`;
          info.append(name, meta);
          button.append(orderNumber, preview, info);
          if (items.length > 1) {
            const grip = document.createElement("span");
            grip.className = "library-grip";
            grip.title = t("dragPhoto");
            grip.setAttribute("aria-hidden", "true");
            button.append(grip);
          }
          row.append(button);
          return row;
        }));
      }
      show();
      onChange();
    }

    function release(entry) {
      if (video.getAttribute("src") === entry.url) {
        video.removeAttribute("src");
        video.load();
      }
      URL.revokeObjectURL(entry.url);
    }

    async function addFiles(files) {
      if (!files.length || loading || locked) return;
      loading = true;
      onChange();
      const added = [];
      try {
        const types = files.map((file) => pictureExtensions.test(file.name)
          ? "photo" : /\.gif$/i.test(file.name) ? "gif" : videoExtensions.test(file.name) ? "video" : null);
        if (types.includes(null)) throw localizedError("supportedFormats");
        const photos = types.every((type) => type === "photo");
        if (!photos && files.length !== 1) throw localizedError("oneMotion");
        const append = photos && currentKind() === "photo";
        const existingCount = append ? items.length : 0;
        if (existingCount + files.length > maxPhotos) throw localizedError("maxPhotos", { max: maxPhotos });
        if (files.some((file) => !file.size || file.size > maxSourceBytes)) throw localizedError("invalidFileSize");
        stopPreview();
        status(msg("openingFiles"));

        for (const [position, file] of files.entries()) {
          const entry = { file, kind: types[position], url: URL.createObjectURL(file), crop: defaultCrop() };
          added.push(entry);
          if (entry.kind === "video") {
            const probe = document.createElement("video");
            try {
              await waitForMedia(probe, "loadeddata", () => { probe.src = entry.url; }, "unsupportedCodec");
              if (!Number.isFinite(probe.duration) || probe.duration <= 0 || !probe.videoWidth) throw localizedError("noVideoTrack");
              entry.duration = probe.duration;
              entry.width = probe.videoWidth;
              entry.height = probe.videoHeight;
              entry.thumbnail = thumbnail(probe);
              // Sample past the opening frame, which can be a fade from black.
              try {
                await seek(probe, Math.min(.7, probe.duration * .2));
                entry.thumbnail = thumbnail(probe);
              } catch {
                // Keep the first decoded frame if this file cannot seek.
              }
            } finally {
              probe.removeAttribute("src");
              probe.load();
            }
          } else {
            try {
              const bitmap = await createImageBitmap(file);
              try {
                entry.width = bitmap.width;
                entry.height = bitmap.height;
                entry.thumbnail = thumbnail(bitmap);
              } finally {
                bitmap.close();
              }
            } catch {
              throw localizedError("cannotOpenNamed", { name: file.name });
            }
            if (entry.kind === "gif") {
              entry.gifData = entry.file.arrayBuffer();
              entry.gifEnds = gifTiming(await entry.gifData);
              entry.duration = entry.gifEnds.at(-1);
            }
          }
        }
        if (!append) items.forEach(release);
        items = append ? [...items, ...added] : added;
        index = existingCount;
        trimStart = cursor = 0;
        trimEnd = Math.min(duration(), currentKind() === "gif" ? maxClipSeconds : 3);
        if (active && currentKind() === "gif") {
          setPlaying(true);
        }
        status("");
      } catch (error) {
        added.forEach(release);
        status(error.translation || msg("fileOpenError"), true);
      } finally {
        loading = false;
        changed({ redrawList: true });
      }
    }

    pick.addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
      void addFiles(Array.from(input.files));
      input.value = "";
    });
    drop.addEventListener("dragover", (event) => {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = locked || loading ? "none" : "copy";
      if (!locked && !loading) drop.classList.add("drag");
    });
    drop.addEventListener("dragleave", (event) => {
      if (!drop.contains(event.relatedTarget)) drop.classList.remove("drag");
    });
    drop.addEventListener("drop", (event) => {
      event.preventDefault();
      drop.classList.remove("drag");
      void addFiles(Array.from(event.dataTransfer.files));
    });
    order.addEventListener("click", (event) => {
      const selected = event.target.closest("button[data-position]");
      if (!selected || locked || loading) return;
      stopPreview();
      index = Number(selected.dataset.position);
      changed();
    });
    function move(from, to) {
      if (locked || loading || from === to || to < 0 || to >= items.length) return;
      stopPreview();
      const [item] = items.splice(from, 1);
      items.splice(to, 0, item);
      index = to;
      changed({ redrawList: true });
      const button = order.children[index].firstElementChild;
      button.focus({preventScroll:true});
      button.scrollIntoView({block:"nearest"});
    }
    up.addEventListener("click", () => move(index, index - 1));
    down.addEventListener("click", () => move(index, index + 1));

    // Keep the DOM order stable while dragging so pointer capture and focus survive.
    order.addEventListener("pointerdown", event => {
      const button = event.target.closest(".library-item");
      if (!button || !event.isPrimary || event.button !== 0 || sorting || locked || loading || items.length < 2) return;
      if (event.pointerType === "touch" && !event.target.matches(".library-grip, img")) return;
      const from = Number(button.dataset.position);
      sorting = { button, from, to: from, pointer: event.pointerId, startY: event.clientY,
        startScroll: order.scrollTop, step: order.children[1].offsetTop - order.children[0].offsetTop };
      button.setPointerCapture(event.pointerId);
    });

    function positionSort() {
      const s = sorting;
      const delta = s.y - s.startY + order.scrollTop - s.startScroll;
      const to = clamp(s.from + Math.round(delta / s.step), 0, items.length - 1);
      s.button.style.translate = "0 " + clamp(delta, -s.from*s.step, (items.length-1-s.from)*s.step) + "px";
      if (to === s.to) return;
      s.to = to;
      for (const [i,row] of Array.from(order.children).entries()) {
        if (i === s.from) continue;
        const shift = i > s.from && i <= to ? -1 : i < s.from && i >= to ? 1 : 0;
        row.firstElementChild.style.translate = shift ? "0 " + shift*s.step + "px" : "";
      }
    }

    function scrollSort(now) {
      const s = sorting;
      const rect = order.getBoundingClientRect();
      const edge = clamp(s.y - rect.top, 0, 32) + clamp(s.y - rect.bottom, -32, 0);
      if (edge) {
        order.scrollTop += edge * Math.min(now - s.last, 40) / 65;
        positionSort();
      }
      s.last = now;
      s.frame = requestAnimationFrame(scrollSort);
    }

    order.addEventListener("pointermove", event => {
      const s = sorting;
      if (s?.pointer !== event.pointerId) return;
      s.y = event.clientY;
      if (!s.active) {
        if (Math.abs(s.y - s.startY) < 5) return;
        stopPreview();
        s.active = true;
        order.classList.add("sorting");
        s.button.classList.add("moving");
        s.last = performance.now();
        s.frame = requestAnimationFrame(scrollSort);
      }
      positionSort();
    });

    function finishSort(commit = false) {
      const s = sorting;
      if (!s) return;
      sorting = null;
      if (s.button.hasPointerCapture(s.pointer)) s.button.releasePointerCapture(s.pointer);
      if (!s.active) return;
      cancelAnimationFrame(s.frame);
      order.classList.remove("sorting");
      s.button.classList.remove("moving");
      for (const row of order.children) row.firstElementChild.style.translate = "";
      if (commit) move(s.from, s.to);
    }
    order.addEventListener("pointerup", event => {
      if (sorting?.pointer !== event.pointerId) return;
      const rect = order.getBoundingClientRect();
      finishSort(event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top - 24 && event.clientY <= rect.bottom + 24);
    });
    for (const type of ["pointercancel","lostpointercapture"]) order.addEventListener(type, event => {
      if (sorting?.pointer === event.pointerId) finishSort();
    });
    window.addEventListener("blur", () => finishSort());
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") finishSort();
    });
    remove.addEventListener("click", () => {
      stopPreview();
      release(items.splice(index, 1)[0]);
      index = Math.max(0, Math.min(index, items.length - 1));
      changed({ redrawList: true });
    });
    for (const field of [kind, slide, fps]) {
      field.addEventListener("change", () => {
        if (!moving()) stopPreview();
        changed();
      });
    }

    function seekCursor(position) {
      stopPreview();
      cursor = clamp(position, trimStart, Math.max(trimStart, trimEnd - .001));
      if (currentKind() === "video" && video.readyState >= 1) video.currentTime = cursor;
      if (gif) gif.anchor = null;
      displayedStamp = "";
      updateClock();
      redrawPreview();
    }

    function trimChange(handle) {
      if (locked || loading || !moving()) return;
      const minimum = Math.min(.1, duration());
      if (handle === trimIn) trimStart = clamp(Number(handle.value), Math.max(0, trimEnd - maxClipSeconds), trimEnd - minimum);
      else trimEnd = clamp(Number(handle.value), trimStart + minimum, Math.min(trimStart + maxClipSeconds, duration()));
      seekCursor(handle === trimIn ? trimStart : trimEnd);
      updateTimeline();
      onChange();
    }

    for (const handle of [trimIn, trimOut]) handle.addEventListener("input", () => trimChange(handle));
    track.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.matches("input") || locked || loading || !moving()) return;
      const rect = strip.getBoundingClientRect();
      if (!rect.width) return;
      const time = Math.min(duration(), clamp((event.clientX - rect.left) / rect.width, 0, 1) * Number(scrub.max));
      if (time < trimStart || time > trimEnd) {
        const width = trimEnd - trimStart;
        trimStart = clamp(time - width / 2, 0, duration() - width);
        trimEnd = trimStart + width;
      }
      seekCursor(time);
      updateTimeline();
      onChange();
    });

    function cropChanged() {
      onCrop();
      drawPreviewCrop();
      redrawPreview();
    }
    fit.addEventListener("change", () => {
      items[index].crop.fit = fit.value;
      cropChanged();
    });
    zoom.addEventListener("input", () => {
      items[index].crop.zoom = Number(zoom.value);
      cropChanged();
    });
    reset.addEventListener("click", () => {
      items[index].crop = defaultCrop();
      cropChanged();
    });
    quality.addEventListener("input", () => {
      if (!currentKind()) return;
      customQuality.set(currentKind(), Number(quality.value));
      jpeg.cancel();
      redrawPreview();
      onChange();
    });
    qualityAuto.addEventListener("click", () => {
      customQuality.delete(currentKind());
      jpeg.cancel();
      redrawPreview();
      onChange();
      quality.focus();
    });

    function panBy(x, y) {
      const item = items[index];
      if (locked || !item) return;
      const { crop } = item;
      const limits = cropRect(item.width, item.height, crop);
      if (limits.panX) crop.x = clamp(crop.x + x / limits.panX, -1, 1);
      if (limits.panY) crop.y = clamp(crop.y + y / limits.panY, -1, 1);
      cropChanged();
    }

    frame.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !frame.hasAttribute("data-movable")) return;
      frame.focus({ preventScroll: true });
      frame.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      frame.setAttribute("data-dragging", "");
    });
    frame.addEventListener("pointermove", (event) => {
      if (event.pointerId !== drag?.id) return;
      const scale = BadgePages.size / frame.clientWidth;
      panBy((event.clientX - drag.x) * scale, (event.clientY - drag.y) * scale);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    frame.addEventListener("lostpointercapture", (event) => {
      if (event.pointerId !== drag?.id) return;
      drag = null;
      frame.removeAttribute("data-dragging");
    });
    frame.addEventListener("keydown", (event) => {
      const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (!Object.hasOwn(directions, event.key)) return;
      const [x, y] = directions[event.key];
      const step = event.shiftKey ? 20 : 6;
      event.preventDefault();
      panBy(x * step, y * step);
    });

    play.addEventListener("click", async () => {
      if (previewPlaying) {
        stopPreview();
        return;
      }
      if (slideshow()) {
        setPlaying(true);
        slideshowTimer = setInterval(() => {
          index = (index + 1) % items.length;
          changed();
        }, Number(slide.value) * 1000);
      } else if (currentKind() === "gif") {
        if (cursor >= trimEnd - .012) cursor = trimStart;
        if (gif) gif.anchor = null;
        setPlaying(true);
        redrawPreview();
      } else {
        await playVideo();
      }
    });
    scrub.addEventListener("input", () => {
      if (!locked && !loading && moving()) seekCursor(Number(scrub.value));
    });
    video.addEventListener("loadeddata", () => {
      update(locked);
      redrawPreview();
      if (!previewPlaying) void playVideo(true);
    });
    for (const event of ["loadedmetadata", "emptied", "error"]) video.addEventListener(event, syncPlayButton);
    video.addEventListener("seeked", () => {
      if (currentKind() === "video") cursor = video.currentTime;
      syncPlayButton();
      updateClock();
      redrawPreview();
    });
    video.addEventListener("ended", () => {
      if (previewPlaying) void playVideo(true);
    });

    async function prepare(notify, signal) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = BadgePages.size;
      const encode = BadgePages.jpegEncoder(canvas, qualityValue());
      const encodeFrame = (source, item) => { draw(canvas, source, item.crop); return encode(); };
      if (currentKind() === "video") return encodeVideo(items[0], clip(), Number(fps.value), encodeFrame, notify, signal);
      if (currentKind() === "gif") return encodeGif(items[0], clip(), Number(fps.value), encodeFrame, notify, signal);
      const frames = await encodePhotos(items, encodeFrame, notify, signal);
      const animation = slideshow() ? { frameMs: Number(slide.value) * 1000, sequence: frames.map((_, i) => i) } : null;
      return { frames, animation };
    }

    function summary() {
      if (loading) return t("openingMedia");
      if (slideshow()) return t("slideshowSummary", { count: items.length, interval: slide.value });
      if (currentKind() === "photo") return t("photosSummary", { count: items.length });
      if (currentKind() === "video") {
        const duration = new Intl.NumberFormat(BadgeI18n.language, { maximumFractionDigits: 2 }).format(clip().length);
        return t("videoSummary", { duration });
      }
      if (currentKind() === "gif") return t("gifSummary");
      return t("emptyEditor");
    }

    return {
      update,
      show,
      prepare,
      get encodingKey() {
        return JSON.stringify([items.map(item => [item.url, item.crop]), qualityValue(),
          slideshow(), slide.value, fps.value, trimStart, trimEnd]);
      },
      summary,
      localize() {
        fractional = timeFormatter();
        decimal = decimalSeparator();
        setPlaying(previewPlaying);
        status(lastStatus.text, lastStatus.error);
        changed({ redrawList: true });
      },
      get ready() { return !loading && items.length > 0; },
      get photos() { return currentKind() === "photo"; },
      setActive(value) {
        active = value;
        if (!active) stopPreview();
        if (active && currentKind() === "gif") {
          setPlaying(true);
        }
        show();
        if (active && currentKind() === "video") void playVideo();
      },
    };
  }

  return { create };
})();
