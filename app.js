"use strict";

(() => {
  const { t, msg, format, error: localizedError } = BadgeI18n;
  const byId = (id) => document.getElementById(id);
  const about = byId("about");
  byId("open-about").addEventListener("click", () => about.showModal());
  about.addEventListener("click", event => {
    if (event.target !== about) return;
    const rect = about.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) about.close();
  });
  const source = byId("source");
  const fileInput = byId("file");
  const drop = byId("drop");
  const font = byId("font");
  const markdownFont = byId("markdown-font");
  const theme = byId("theme");
  const textColor = byId("text-color");
  const backgroundColor = byId("background-color");
  const numbered = byId("numbered");
  const screen = byId("screen");
  const documentQuality = byId("document-quality");
  const qualityAuto = byId("document-quality-auto");
  const pageSelect = byId("page");
  const previous = byId("prev");
  const next = byId("next");
  const download = byId("download");
  const send = byId("send");
  const sendOne = byId("send-one");
  const connect = byId("connect");
  const connection = byId("connection");
  const progress = byId("progress");
  const textMode = byId("mode-text");
  const mediaMode = byId("mode-media");
  const notices = new Map();
  const qualityOverrides = new Map();
  const previewJpeg = BadgePages.jpegPreview(screen, () => message("editor-status", msg("compressedPreviewError"), true));

  let pages = [];
  let documentFrames = null;
  let markdownContent = null;
  let markdownFile = null;
  let markdownAssets = [];
  let pageIndex = 0;
  let device = null;
  let knownDevice = null;
  let connecting = false;
  let busy = false;
  let pending = false;
  let renderTimer;
  let fileRead = null;
  let fileFormat = "DOC";
  let fileName = "";
  let sourceName = "";
  let fileHint = "documentHint";
  let resume = null;
  let editingMedia = false;
  let batch = null;
  let transfer = null;
  const media = BadgeMedia.create(refreshMedia, showFill, () => {
    if (busy || !editingMedia) return;
    scheduleBatch(media.ready);
    paintStorage();
  });
  const qualityType = () => documentFrames ? fileFormat : "TXT";
  const qualityValue = () => qualityOverrides.get(qualityType()) ?? (documentFrames ? 92 : 78);

  const options = () => ({
    font: Number(font.value),
    theme: theme.value,
    numbered: numbered.checked,
    colors: { background: backgroundColor.value, ink: textColor.value, accent: textColor.value },
  });
  function pageCount(count) {
    return msg("pagesCount", { count, n: new Intl.NumberFormat(BadgeI18n.language).format(count) });
  }

  function message(id, text, error = false) {
    notices.set(id, { text, error });
    const element = byId(id);
    element.textContent = format(text).trim();
    element.hidden = !text;
    element.toggleAttribute("data-error", error);
  }

  function saveFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  const sliders = [font, markdownFont, documentQuality];
  function showFill(slider) {
    const fraction = (slider.valueAsNumber - slider.min) / (slider.max - slider.min);
    slider.style.setProperty("--fill", `${100 * fraction}%`);
  }
  for (const slider of sliders) slider.addEventListener("input", () => showFill(slider));

  function updateControls() {
    const hasPages = pages.length > 0 && !pending && !fileRead;
    const hasContent = editingMedia ? media.ready : hasPages;
    download.disabled = busy || !hasContent;
    byId("package-save").disabled = busy || connecting || !hasContent;
    byId("package-open").disabled = busy || connecting;
    download.hidden = editingMedia && !media.photos;
    send.disabled = busy || connecting || !hasContent;
    sendOne.disabled = send.disabled;
    sendOne.hidden = editingMedia || pages.length < 2;
    connect.disabled = busy || connecting;
    connect.textContent = t(device ? "disconnect" : knownDevice ? "anotherBadge" : "connect");
    connection.toggleAttribute("data-connected", Boolean(device));
    connection.lastElementChild.textContent = device?.name
      || (connecting ? t("connecting") : knownDevice ? t("badgeSelected", { name: knownDevice.name }) : t("badgeNotConnected"));
    for (const control of [source, byId("pick"), font, theme, numbered, textColor, backgroundColor]) control.disabled = busy;
    byId("return-to-text").disabled = busy;
    byId("pick-markdown-assets").disabled = busy || Boolean(fileRead);
    byId("pick-markdown-assets").hidden = !markdownFile;
    byId("markdown-font-settings").hidden = !markdownFile;
    markdownFont.disabled = busy || Boolean(fileRead);
    byId("document-layout-hint").textContent = t(markdownFile ? "markdownRoundHint" : "documentFormatHint");
    byId("document-controls").hidden = !documentFrames;
    byId("text-settings").hidden = source.hidden = Boolean(documentFrames);
    documentQuality.disabled = qualityAuto.disabled = busy || Boolean(fileRead);
    documentQuality.value = String(qualityValue());
    qualityAuto.hidden = !qualityOverrides.has(qualityType());
    byId("document-quality-value").textContent = qualityAuto.hidden
      ? t("autoValue", { quality: qualityValue() }) : String(qualityValue());
    textMode.disabled = mediaMode.disabled = busy;
    media.update(busy);
    sliders.forEach(showFill);
    download.textContent = t(editingMedia ? "downloadPhotos" : pages.length > 1 ? "downloadZip" : "downloadJpeg");
    send.textContent = !editingMedia && resume ? t("resumeFrom", { index: resume.index + 1 })
      : t(!editingMedia && pages.length > 1 ? "sendAll" : "sendBadge");
    byId("summary").previousElementSibling.textContent = t(editingMedia ? "readyMedia" : "readyPages");
    byId("summary").textContent = editingMedia ? media.summary() : fileRead
      ? t("readingDocument")
      : pending
      ? t("textFormatting")
      : hasPages
        ? t("pagesSummary", { pages: pageCount(pages.length) })
        : t("addText");
    if (!busy) scheduleBatch(hasContent);
    paintStorage();
  }

  function localizeEmpty() {
    const empty = byId("empty");
    empty.firstElementChild.textContent = editingMedia ? "" : t("emptyLetters");
    empty.lastElementChild.textContent = t(editingMedia ? "emptyMedia" : "emptyText");
    empty.dataset.badgeTheme = editingMedia ? "media" : theme.value;
    empty.style.setProperty("--text-preview", textColor.value);
    theme.style.setProperty("--custom-fg", textColor.value);
    theme.style.setProperty("--custom-bg", backgroundColor.value);
  }

  function refreshMedia() {
    if (!editingMedia) return;
    byId("empty").hidden = media.ready;
    updateControls();
  }

  function setMode(useMedia) {
    if (editingMedia === useMedia) return;
    editingMedia = useMedia;
    textMode.setAttribute("aria-pressed", String(!useMedia));
    mediaMode.setAttribute("aria-pressed", String(useMedia));
    byId("text-editor").hidden = useMedia;
    byId("media-editor").hidden = !useMedia;
    for (const id of ["prev", "next", "page"]) byId(id).hidden = useMedia;
    screen.setAttribute("aria-hidden", String(useMedia));
    localizeEmpty();
    progress.hidden = true;
    message("transfer-status", "");
    media.setActive(useMedia);
    if (useMedia) {
      previewJpeg.cancel();
      BadgePages.draw(screen, null, 0, 0, { ...options(), theme: "media" });
      refreshMedia();
    } else {
      showPage();
      updateControls();
    }
  }

  textMode.addEventListener("click", () => setMode(false));
  mediaMode.addEventListener("click", () => setMode(true));

  function showPage() {
    if (editingMedia) return;
    const page = pages[pageIndex];
    localizeEmpty();
    previewJpeg.cancel();
    if (page) {
      const index = pageIndex;
      previewJpeg.draw((canvas) => drawPage(canvas, index), qualityValue());
    } else drawPage(screen, pageIndex);
    byId("empty").hidden = Boolean(page);
    screen.setAttribute("aria-label", page
      ? documentFrames
        ? t("documentPageDescription", { index: pageIndex + 1, total: pages.length })
        : t("pageDescription", { index: pageIndex + 1, total: pages.length, text: page.map((line) => line.text).join(" ") })
      : t("pagePreview"));
    pageSelect.value = page ? String(pageIndex) : "";
    pageSelect.disabled = pages.length < 2;
    previous.disabled = pageIndex <= 0;
    next.disabled = pageIndex >= pages.length - 1;
  }

  function drawPage(canvas, index) {
    const frame = documentFrames?.[index];
    if (frame) canvas.getContext("2d", { alpha: false }).drawImage(frame, 0, 0);
    else BadgePages.draw(canvas, pages[index], index, pages.length, options());
  }

  function render() {
    clearTimeout(renderTimer);
    pending = false;
    if (!fileRead) message("editor-status", "");
    try {
      if (markdownContent) documentFrames = BadgeDocuments.renderMarkdown(markdownContent, Number(markdownFont.value));
      if (documentFrames) pages = documentFrames;
      else {
        if (new TextEncoder().encode(source.value).length > BadgePages.textLimit) {
          throw localizedError("textTooLong");
        }
        if (source.value.includes("\0")) throw localizedError("plainTextExpected");
        pages = BadgePages.paginate(screen.getContext("2d", { alpha: false }), source.value, options());
      }
    } catch (error) {
      if (markdownContent) documentFrames = [];
      pages = [];
      message("editor-status", error.translation || error.message, true);
    }
    pageIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
    updatePageOptions();
    showPage();
    updateControls();
  }

  function updatePageOptions() {
    const entries = pages.map((_, index) => {
      const option = document.createElement("option");
      option.value = index;
      option.textContent = t("pagePosition", { index: index + 1, total: pages.length });
      return option;
    });
    if (!entries.length) entries.push(new Option(t("noPages"), ""));
    pageSelect.replaceChildren(...entries);
  }

  function updateFileLabels() {
    byId("filename").textContent = fileName || t("dropFile");
    byId("filehint").textContent = t(fileHint);
    byId("file-format").textContent = fileName ? fileFormat : "";
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    resume = null;
    pending = true;
    if (!editingMedia) {
      progress.hidden = true;
      message("transfer-status", "");
    }
    updateControls();
    renderTimer = setTimeout(render, 140);
  }

  async function loadFile(file, assets = [], keepPage = false) {
    if (!file || busy) return;
    if (/\.ebadge$/i.test(file.name)) return openPackage(file);
    fileRead?.abort();
    const controller = new AbortController();
    fileRead = controller;
    message("editor-status", msg("readingDocument"));
    updateControls();
    try {
      const { content, extension, frames, markdown, missing } = await BadgeDocuments.read(file, controller.signal, assets);
      if (fileRead !== controller) return;
      fileRead = null;
      markdownContent = markdown || null;
      documentFrames = markdownContent ? [] : frames || null;
      if (!documentFrames) source.value = content;
      markdownFile = missing === undefined ? null : file;
      markdownAssets = markdownFile ? assets : [];
      message("markdown-image-status", missing ? msg("markdownImagesMissing", { count: missing }) : "");
      sourceName = file.name.slice(0, -extension.length - 1);
      fileName = file.name;
      fileFormat = extension === "markdown" ? "MD" : extension.toUpperCase();
      fileHint = documentFrames
        ? ((markdownContent || frames).length ? "formattedDocumentReady" : "fileEmpty")
        : content.trim() ? "fileReady" : "fileEmpty";
      updateFileLabels();
      if (!keepPage) pageIndex = 0;
      scheduleRender();
      if (documentFrames) render();
    } catch (error) {
      if (fileRead !== controller) return;
      fileRead = null;
      if (pending) render();
      message("editor-status", error.translation || msg("fileOpenError"), true);
      updateControls();
    }
  }

  byId("return-to-text").addEventListener("click", () => {
    fileRead?.abort();
    fileRead = null;
    documentFrames = markdownContent = markdownFile = null;
    markdownAssets = [];
    message("markdown-image-status", "");
    fileName = sourceName = "";
    fileFormat = "DOC";
    fileHint = "documentHint";
    pageIndex = 0;
    updateFileLabels();
    scheduleRender();
    source.focus();
  });
  const assetInput = byId("markdown-assets");
  byId("pick-markdown-assets").addEventListener("click", () => assetInput.click());
  assetInput.addEventListener("change", () => {
    if (markdownFile && assetInput.files.length && !busy) {
      try {
        const assets = BadgeDocuments.mergeAssets(markdownAssets, assetInput.files);
        void loadFile(markdownFile, assets, true);
      } catch (issue) {
        message("markdown-image-status", issue.translation || issue.message, true);
      }
    }
    assetInput.value = "";
  });

  byId("pick").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    void loadFile(fileInput.files[0]);
    fileInput.value = "";
  });
  drop.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    if (!busy) drop.classList.add("drag");
    event.dataTransfer.dropEffect = busy ? "none" : "copy";
  });
  drop.addEventListener("dragleave", (event) => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove("drag");
  });
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("drag");
    if (busy) return;
    if (event.dataTransfer.files.length > 1) {
      message("editor-status", msg("dropOneDocument"), true);
      return;
    }
    void loadFile(event.dataTransfer.files[0]);
  });
  source.addEventListener("input", () => {
    fileRead?.abort();
    fileRead = null;
    pageIndex = 0;
    if (fileName) {
      fileHint = "fileEdited";
      updateFileLabels();
    }
    scheduleRender();
  });
  font.addEventListener("input", () => {
    byId("font-value").textContent = `${font.value} px`;
    scheduleRender();
  });
  markdownFont.addEventListener("input", () => {
    byId("markdown-font-value").textContent = `${markdownFont.value} px`;
    scheduleRender();
  });
  function updateCompression() {
    resume = null;
    showPage();
    updateControls();
  }
  documentQuality.addEventListener("input", () => {
    qualityOverrides.set(qualityType(), Number(documentQuality.value));
    updateCompression();
  });
  qualityAuto.addEventListener("click", () => {
    qualityOverrides.delete(qualityType());
    updateCompression();
    documentQuality.focus();
  });
  numbered.addEventListener("change", scheduleRender);
  function updatePalette() {
    byId("custom-colors").hidden = theme.value !== "custom";
    byId("text-color-value").textContent = textColor.value.toUpperCase();
    byId("background-color-value").textContent = backgroundColor.value.toUpperCase();
    resume = null;
    showPage();
    updateControls();
  }
  theme.addEventListener("change", updatePalette);
  textColor.addEventListener("input", updatePalette);
  backgroundColor.addEventListener("input", updatePalette);
  previous.addEventListener("click", () => { pageIndex--; showPage(); });
  next.addEventListener("click", () => { pageIndex++; showPage(); });
  pageSelect.addEventListener("change", () => { pageIndex = Number(pageSelect.value); showPage(); });

  function needsBluetooth() {
    if (BadgeConnection.check()) return false;
    document.querySelector(".handoff").open = true;
    message("transfer-status", msg("noBluetooth"), true);
    return true;
  }

  async function chooseBadge(openImmediately = true) {
    let selected;
    BadgeConnection.show(t("chooseBadge"));
    try {
      selected = await Beambox.connect(() => {
        if (device !== selected) return;
        device = null;
        if (!busy) message("transfer-status", msg("connectionClosed"));
        updateControls();
      }, openImmediately, paintStorage);
      BadgeConnection.show("");
    } catch (error) {
      BadgeConnection.show(error?.name === "NotFoundError" ? t("noDeviceFound")
        : error?.message || t("badgeLostWhileConnecting"));
      throw error;
    }
    if (resume?.deviceId !== selected.id) resume = null;
    knownDevice = selected;
    device = selected.connected ? selected : null;
    paintStorage();
    return selected;
  }

  BadgeConnection.bind(async () => {
    if (device) {
      device.disconnect();
      device = null;
      knownDevice = null;
      resume = null;
      updateControls();
      message("transfer-status", msg("badgeDisconnected"));
      return;
    }
    if (needsBluetooth()) return;
    connecting = true;
    progress.hidden = true;
    message("transfer-status", "");
    try {
      const picking = chooseBadge();
      connect.disabled = true;
      send.disabled = sendOne.disabled = true;
      await picking;
      message("transfer-status", resume ? msg("resumeConnected", { index: resume.index + 1 }) : msg("badgeReady"));
    } catch (error) {
      const cancelled = error.name === "NotFoundError";
      message("transfer-status", cancelled ? msg("noDeviceFound") : error.translation || error.message, !cancelled);
    } finally {
      connecting = false;
      updateControls();
    }
  });

  const capacity = 16 * 1024 * 1024;
  function byteLabel(bytes) {
    const power = bytes >= 1048576 ? 2 : bytes >= 1024 ? 1 : 0;
    const unit = ["ru","kk","uk","be"].includes(BadgeI18n.language) ? ["Б","КБ","МБ"]
      : BadgeI18n.language === "fr" ? ["o","Ko","Mo"] : ["B","KB","MB"];
    const amount = new Intl.NumberFormat(BadgeI18n.language, { maximumFractionDigits: power }).format(bytes / 1024 ** power);
    return amount + " " + unit[power];
  }

  function paintStorage() {
    const { freeBytes = null, estimated, sent = 0 } = knownDevice?.storage || {};
    const used = freeBytes === null ? sent : Math.max(0, capacity - freeBytes);
    const remaining = freeBytes ?? Math.max(0, capacity - used);
    const done = batch?.sentTo && batch.sentTo === knownDevice?.id;
    const queued = resume && !editingMedia && batch?.frames
      ? Beambox.fileBytes(batch.frames.slice(resume.index)) : batch?.bytes || 0;
    const planned = transfer ? transfer.left : done ? 0 : queued;
    const width = bytes => bytes ? "max(2px," + Math.min(100, 100 * bytes / capacity) + "%)" : "0";
    byId("storage-solid").style.width = width(used);
    byId("storage-plan").style.width = width(planned);
    byId("storage-used").textContent = t(freeBytes === null ? "sessionBytes" : estimated ? "estimatedBytes" : "deviceBytes",
      { size: byteLabel(freeBytes ?? sent) });
    byId("storage-reset").hidden = freeBytes !== null || !sent;
    byId("storage-reset").disabled = busy || connecting;
    byId("storage-next").textContent = !transfer && batch && batch.bytes == null
      ? t(batch.failed ? "unknownBytes" : "measuringBytes")
      : done && !transfer ? t("sentBytes", { size: byteLabel(batch.bytes) })
      : t("plannedBytes", { size: byteLabel(planned) });
    const over = planned > remaining;
    byId("storage").toggleAttribute("data-over", over);
    byId("storage-warning").hidden = !over;
    byId("storage-warning").textContent = over ? t("overBytes", { size: byteLabel(planned - remaining) }) : "";
  }

  byId("storage-reset").onclick = () => {
    knownDevice?.resetSession();
    if (batch) batch.sentTo = null;
    paintStorage();
  };

  // The meter and the sender share the same encoded frames. Discard obsolete
  // work on edits, but keep it while browsing pages or playing the preview.
  function scheduleBatch(hasContent) {
    const source = editingMedia ? media : pages;
    const key = !hasContent ? null : editingMedia ? media.encodingKey : JSON.stringify([qualityValue(), options()]);
    if (batch && batch.source === source && batch.key === key) return;
    clearTimeout(batch?.timer);
    batch?.controller.abort();
    batch = null;
    if (!hasContent) return;
    const job = batch = { source, key, controller: new AbortController() };
    job.timer = setTimeout(() => prepareBatch(job).catch(() => {
      if (job === batch) paintStorage();
    }), 350);
  }

  function prepareBatch(job) {
    clearTimeout(job.timer);
    if (job.promise && !job.failed) return job.promise;
    job.failed = false;
    const signal = job.controller.signal;
    const notify = (done, total) => {
      if (job === batch && busy && !connecting) message("transfer-status", msg("frameProgress", { done, total }));
    };
    job.promise = (async () => {
      const result = job.source === media ? await media.prepare(notify, signal)
        : { frames: await encodePages(0, pages.length, signal), animation: null };
      signal.throwIfAborted();
      job.frames = result.frames;
      job.bytes = Beambox.fileBytes(result.frames, result.animation);
      paintStorage();
      return result;
    })().catch(error => {
      job.failed = true;
      throw error;
    });
    return job.promise;
  }

  async function encodePages(firstIndex, count, signal) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = BadgePages.size;
    const encode = BadgePages.jpegEncoder(canvas, qualityValue());
    const frames = [];
    for (let index = firstIndex; index < firstIndex + count; index++) {
      signal?.throwIfAborted();
      drawPage(canvas, index);
      frames.push(encode());
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return frames;
  }

  const packageDialog = byId("ble-help");
  const packageInput = byId("package-file");
  let imported = null;
  byId("package-open").onclick = () => packageInput.click();
  packageInput.onchange = () => {
    const file = packageInput.files[0];
    packageInput.value = "";
    if (file) void openPackage(file);
  };
  byId("package-save").onclick = () => void outputPages("export");
  packageDialog.onclose = () => {
    imported = null;
    URL.revokeObjectURL(byId("package-image").src);
    byId("package-image").removeAttribute("src");
  };
  byId("package-send").onclick = () => {
    const data = imported;
    packageDialog.close();
    if (data) void outputPages("import", data);
  };
  async function openPackage(file) {
    if (busy || connecting || needsBluetooth()) return;
    busy = true;
    updateControls();
    message("transfer-status", msg("readingDocument"));
    try {
      imported = await BadgePackage.unpack(file);
      const {frames, animation} = imported;
      const bytes = Beambox.fileBytes(frames, animation);
      if (bytes > capacity) throw localizedError("storageFull");
      byId("package-info").textContent = file.name + " · " +
        (animation ? new Intl.NumberFormat(BadgeI18n.language, {style:"unit", unit:"second"}).format(animation.sequence.length * animation.frameMs / 1000) : format(pageCount(frames.length))) +
        " · " + byteLabel(bytes);
      byId("package-image").src = URL.createObjectURL(new Blob([frames[animation?.sequence[0] ?? 0]], {type:"image/jpeg"}));
      message("transfer-status", "");
      packageDialog.showModal();
    } catch (error) {
      imported = null;
      const reason = error.translation || msg("fileOpenError");
      message("transfer-status", reason, true);
      BadgeConnection.show(format(reason));
    } finally {
      busy = false;
      updateControls();
    }
  }

  async function outputPages(mode, data = null) {
    const isMedia = Boolean(data) || editingMedia;
    const toBadge = mode !== "download" && mode !== "export";
    const hasContent = data || (isMedia ? media.ready : !pending && !fileRead && pages.length > 0);
    if (busy || connecting || !hasContent || (mode === "download" && isMedia && !media.photos)) return;
    let target = device || knownDevice;
    if (toBadge && !target && needsBluetooth()) return;
    const firstIndex = isMedia ? 0 : mode === "selected" ? pageIndex : mode === "all" ? (resume?.index ?? 0) : 0;
    const totalPages = mode === "selected" ? 1 : pages.length - firstIndex;
    if (toBadge && !isMedia) resume = null;
    busy = true;
    updateControls();
    progress.hidden = true;
    message("transfer-status", msg("encoding"));
    let confirmedPages = 0;
    try {
      if (toBadge && !target) {
        message("transfer-status", msg("chooseBadge"));
        // The Bluetooth picker must run before encoding yields the click gesture.
        target = await chooseBadge(!isMedia);
        message("transfer-status", msg("encoding"));
      }
      const result = data || await prepareBatch(batch);
      if (mode === "export") {
        saveFile(BadgePackage.pack(result), "E-badge.ebadge");
        message("transfer-status", msg("downloadReady"));
        return;
      }
      const { frames: allFrames, animation } = result;
      const frames = isMedia ? allFrames : allFrames.slice(firstIndex, firstIndex + totalPages);
      const uploadCount = animation ? 1 : frames.length;
      if (toBadge) {
        if (!data) batch.sentTo = null;
        transfer = { left: Beambox.fileBytes(frames, animation) };
        paintStorage();
        progress.value = 0;
        progress.hidden = false;
        message("transfer-status", msg("sending"));
        await target.upload(frames, firstIndex + 1, ({ page, sent, total, confirmed, waiting, bytes }) => {
          if (waiting) {
            if (byId("transfer-status").textContent !== t("waiting")) message("transfer-status", msg("waiting"));
            return;
          }
          progress.value = (page - firstIndex - 1 + sent / total) / uploadCount;
          if (confirmed) {
            confirmedPages++;
            transfer.left -= bytes;
            paintStorage();
          }
          if (sent === 0) message("transfer-status", msg(isMedia ? "sendingMedia" : "sendingPage", {
            index: page, total: isMedia ? uploadCount : pages.length,
          }));
          if (sent === total && !confirmed) {
            message("transfer-status", msg(isMedia ? "waitMedia" : "waitPage", { index: page }));
          }
        }, animation);
        if (mode === "all") batch.sentTo = target.id;
        message("transfer-status", isMedia
          ? msg("mediaSent", { count: confirmedPages, total: uploadCount })
          : totalPages === 1
          ? msg("pageSent", { index: firstIndex + 1 })
          : msg("allSent", { pages: pageCount(confirmedPages) }));
      } else {
        const single = frames.length === 1;
        const blob = single ? new Blob(frames, { type: "image/jpeg" }) : BadgePages.zip(frames);
        saveFile(blob, `${isMedia ? "badge-photos" : sourceName || "badge-pages"}.${single ? "jpg" : "zip"}`);
        message("transfer-status", msg("downloadReady"));
      }
    } catch (error) {
      const cancelled = !target && error.name === "NotFoundError";
      const reason = cancelled ? msg("noDevice") : error.translation || error.message || msg("prepFailed");
      if (!isMedia && mode === "all" && firstIndex + confirmedPages > 0 && firstIndex + confirmedPages < pages.length) {
        resume = { index: firstIndex + confirmedPages, deviceId: target.id };
      }
      const partial = toBadge && !isMedia ? msg("partial", {
        count: mode === "all" ? firstIndex + confirmedPages : confirmedPages,
        total: mode === "all" ? pages.length : totalPages,
      }) : "";
      const hint = !isMedia && resume ? msg("resumeHint", { index: resume.index + 1 }) : "";
      message("transfer-status", msg("partialError", { partial, reason, hint }), !cancelled);
    } finally {
      transfer = null;
      progress.hidden = true;
      busy = false;
      updateControls();
    }
  }

  download.addEventListener("click", () => void outputPages("download"));
  sendOne.addEventListener("click", () => void outputPages("selected"));
  send.addEventListener("click", () => void outputPages("all"));
  document.addEventListener("badge-language", () => {
    updateFileLabels();
    updatePageOptions();
    localizeEmpty();
    showPage();
    media.localize();
    for (const [id, notice] of notices) message(id, notice.text, notice.error);
    updateControls();
  });
  updateFileLabels();
  render();
})();
