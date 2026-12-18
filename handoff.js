"use strict";

// Only prepared JPEG frames and timing cross devices. Bluetooth commands are
// always constructed locally by the existing sender, never read from a file.
const BadgePackage = (() => {
  const maxBytes = 17 * 1024 * 1024;
  const maxFrames = 512;
  function check(condition) {
    if (!condition) throw BadgeI18n.error("fileOpenError");
  }
  function pack({frames, animation}) {
    const header = new TextEncoder().encode(JSON.stringify({
      version: 1, sizes: frames.map(f => f.byteLength), animation: animation || null
    }));
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, header.length);
    const file = new Blob([length, header, ...frames], {type:"application/octet-stream"});
    if (file.size > maxBytes || frames.length > maxFrames || animation?.sequence.length > maxFrames) {
      throw BadgeI18n.error("storageFull");
    }
    return file;
  }
  async function unpack(file) {
    check(file.size >= 8 && file.size <= maxBytes);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const length = new DataView(bytes.buffer).getUint32(0);
    let offset = length + 4;
    check(length < 16384 && offset < bytes.length);
    const {version, sizes, animation} = JSON.parse(new TextDecoder().decode(bytes.subarray(4, offset)));
    check(version === 1 && Array.isArray(sizes) && sizes.length > 0 && sizes.length <= maxFrames);
    if (animation !== null) {
      const {frameMs, sequence} = animation;
      check(Number.isFinite(frameMs) && frameMs >= 16 && frameMs <= 10000);
      check(Array.isArray(sequence) && sequence.length > 0 && sequence.length <= maxFrames &&
        sequence.every(i => Number.isInteger(i) && i >= 0 && i < sizes.length));
    }
    const frames = [];
    for (const size of sizes) {
      check(Number.isInteger(size) && size > 4 && size <= 1024 * 1024 && offset + size <= bytes.length);
      const frame = bytes.subarray(offset, offset + size);
      offset += size;
      check(frame[0] === 255 && frame[1] === 216 && frame[size-2] === 255 && frame[size-1] === 217);
      // Check the baseline JPEG dimensions before allowing a browser decode.
      const view = new DataView(frame.buffer, frame.byteOffset, size);
      let p = 2;
      while (p + 9 < size && frame[p] === 255 && frame[p+1] !== 192) {
        check([219,196,224,225,254].includes(frame[p+1]));
        p += 2 + view.getUint16(p+2);
      }
      check(frame[p] === 255 && frame[p+1] === 192 && view.getUint16(p+5) === 360 && view.getUint16(p+7) === 360);
      const bitmap = await createImageBitmap(new Blob([frame], {type:"image/jpeg"}));
      try { check(bitmap.width === 360 && bitmap.height === 360); }
      finally { bitmap.close(); }
      frames.push(frame);
    }
    check(offset === bytes.length);
    return {frames, animation};
  }
  return {pack, unpack};
})();
