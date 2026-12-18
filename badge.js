"use strict";

// Content upload protocol documented by BadgeUploader for the NIKKO Dynamic E-Badge.
// https://github.com/Menrix/BadgeUploader/blob/main/PROTOCOL.md
const Beambox = (() => {
  const { t, msg, error: localizedError } = BadgeI18n;
  const serviceId = 0x01f0;
  const payloadSize = 496;
  const acknowledgedPayloadSize = 446;
  const fileSettleMs = 1500;
  const reconnectWindowMs = 20000;
  const retryableConnectionErrors = new Set(["NetworkError", "InvalidStateError", "AbortError"]);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const imageHeaderSize = 36;
  function imageContainer(frame) {
    const bytes = new Uint8Array(imageHeaderSize + frame.length);
    const view = new DataView(bytes.buffer);
    bytes.set(encoder.encode("IMB"));
    view.setUint32(4, imageHeaderSize, true);
    view.setUint32(8, bytes.length, true);
    view.setUint32(12, 11, true);
    view.setUint16(16, 368, true);
    view.setUint16(18, 368, true);
    view.setUint32(20, imageHeaderSize, true);
    view.setUint32(24, frame.length, true);
    bytes.set(frame, imageHeaderSize);
    return bytes;
  }

  const imageCommand = 6;
  const animationCommand = 5;
  const announceImage = encoder.encode('{"type":6,"number":1}');
  const prefixFor = (command) => encoder.encode(`{"type":${command},"data":`);

  function contentMessage(command, data) {
    const prefix = prefixFor(command);
    const payload = new Uint8Array(prefix.length + data.length + 1);
    payload.set(prefix);
    payload.set(data, prefix.length);
    payload[payload.length - 1] = 125;
    return payload;
  }

  function animationLayout(frames, sequence) {
    const directoryEnd = 32 + sequence.length * 16;
    const firstOffsets = new Map();
    let length = directoryEnd;
    const offsets = sequence.map((frame) => {
      const offset = length;
      length += 32;
      if (!firstOffsets.has(frame)) {
        firstOffsets.set(frame, length);
        length += frames[frame].length;
      }
      return offset;
    });

    return { length, directoryEnd, firstOffsets, offsets };
  }

  // Count stored containers, excluding Bluetooth commands and packet headers.
  function fileBytes(frames, animation) {
    return animation ? animationLayout(frames, animation.sequence).length
      : frames.reduce((sum, frame) => sum + imageHeaderSize + frame.length, 0);
  }

  function animationContainer(frames, { frameMs, sequence }) {
    const { length, directoryEnd, firstOffsets, offsets } = animationLayout(frames, sequence);
    const bytes = new Uint8Array(length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x12345678, true);
    view.setUint32(4, directoryEnd - 8, true);
    view.setUint32(8, sequence.length, true);
    view.setUint32(12, frameMs, true);
    bytes.set(encoder.encode("output/50ms"), 16);
    view.setUint32(28, length, true);
    sequence.forEach((frame, index) => {
      const offset = offsets[index];
      const dataOffset = firstOffsets.get(frame);
      bytes.set(encoder.encode(`frame_${String(index + 1).padStart(5, "0")}.`), 32 + index * 16);
      view.setUint32(44 + index * 16, offset, true);
      view.setUint32(offset, offset, true);
      view.setUint32(offset + 4, offsets[(index + 1) % offsets.length], true);
      view.setUint32(offset + 8, 11, true);
      view.setUint16(offset + 12, 360, true);
      view.setUint16(offset + 14, 360, true);
      view.setUint32(offset + 16, dataOffset, true);
      view.setUint32(offset + 20, frames[frame].length, true);
      if (dataOffset === offset + 32) bytes.set(frames[frame], dataOffset);
    });
    return bytes;
  }

  function packet(command, payload, index, count) {
    const bytes = new Uint8Array(9 + payload.length);
    const view = new DataView(bytes.buffer);
    bytes[0] = 0xf1;
    bytes[1] = command;
    view.setUint16(2, count === 1 ? 0 : count);
    view.setUint16(4, count - index - 1);
    view.setUint16(6, payload.length);
    bytes.set(payload, 8);
    bytes[bytes.length - 1] = -bytes.reduce((sum, byte) => sum + byte, 0);
    return bytes;
  }

  const sessions = new Map();
  function appleMobile() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  async function connect(onDisconnect, openImmediately = true, onSpace = () => {}) {
    if (!canConnect()) throw localizedError("noBluetooth");
    const device = await pickDevice();

    if (!device?.gatt?.connect) throw localizedError("missingService");
    if (!sessions.has(device.id)) sessions.set(device.id, { sent: 0 });
    const session = sessions.get(device.id);
    let spaceRevision = 0;
    let estimated = false;
    let writePacket;
    let notify;
    let receipt = null;
    let freeBytes = null;
    let ready = false;
    let uploading = false;

    function receive(event) {
      const view = event.target.value;
      if (view.byteLength < 6 || view.getUint8(0) !== 0xa0) return;
      const body = decoder.decode(new Uint8Array(view.buffer, view.byteOffset + 1, view.byteLength - 2));
      const start = body.indexOf("{");
      const end = body.lastIndexOf("}");
      if (start < 0 || end < start) return;
      const text = body.slice(start, end + 1);
      if (receipt) {
        if (text === "{GetPacketFail}") receipt.result = false;
        if (receipt.result === null && text === "{GetPacketSuccess}" && view.getUint8(1) === 0x0b && receipt.acceptSuccess) {
          receipt.remaining = (receipt.remaining ?? 1) - 1;
          if (!receipt.remaining) receipt.result = true;
        }
      }
      if (view.getUint8(1) !== 0x0d) return;
      try {
        const status = JSON.parse(text);
        if (status.type === 13 && Number.isFinite(status.freespace) && status.freespace >= 0) {
          freeBytes = status.freespace * 1024;
          spaceRevision++;
          estimated = false;
          onSpace();
        }
      } catch {
        // Some revisions send status notifications without valid JSON.
      }
    }

    function clearLink() {
      notify?.removeEventListener("characteristicvaluechanged", receive);
      device.removeEventListener("gattserverdisconnected", handleDisconnect);
      writePacket = null;
      notify = null;
      ready = false;
    }

    function handleDisconnect() {
      if (device.gatt.connected) return;
      clearLink();
      if (!uploading) onDisconnect();
    }

    function closeLink() {
      clearLink();
      if (device.gatt.connected) {
        device.gatt.disconnect();
      }
    }

    async function openLink() {
      device.addEventListener("gattserverdisconnected", handleDisconnect);
      try {
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService(serviceId);
        const characteristic = await service.getCharacteristic(0x01f1);
        const props = characteristic.properties;
        // Legacy bridges may only expose writeValue. Never retry a sent packet
        // with another method, as the badge could have already received it.
        const write = characteristic.writeValueWithoutResponse ??
          (props?.writeWithoutResponse && !props.write ? characteristic.writeValue : null);
        if (typeof write !== "function" || props?.writeWithoutResponse === false) {
          throw localizedError("wrongProtocol");
        }
        writePacket = write.bind(characteristic);
        notify = await service.getCharacteristic(0x01f2);
        notify.addEventListener("characteristicvaluechanged", receive);
        await notify.startNotifications();
        if (!device.gatt.connected) {
          const error = new DOMException(t("badgeLostWhileConnecting"), "NetworkError");
          error.translation = msg("badgeLostWhileConnecting");
          throw error;
        }
        ready = true;
      } catch (error) {
        closeLink();
        throw error;
      }
    }

    try {
      if (openImmediately) await openLink();
    } catch (error) {
      if (error.name === "NotFoundError") {
        throw localizedError("missingService");
      }
      throw error;
    }

    function assertConnected() {
      if (!device.gatt.connected || !ready) throw localizedError("connectionLost");
    }

    function checkForRejection(page, phase) {
      if (receipt.result === false) throw localizedError("rejected", { page, phase });
    }

    async function waitForAck(page, phase, timeout, optional = false) {
      const deadline = performance.now() + timeout;
      while (receipt.result === null && performance.now() < deadline) {
        assertConnected();
        await sleep(25);
      }
      checkForRejection(page, phase);
      if (receipt.result === null) {
        assertConnected();
        if (optional) {
          receipt = null;
          return false;
        }
        throw localizedError("noReply", { page, phase });
      }
      receipt = null;
      return true;
    }

    async function reconnect(page, onProgress) {
      const deadline = performance.now() + reconnectWindowMs;
      while (true) {
        try {
          await openLink();
          return;
        } catch (error) {
          if (!retryableConnectionErrors.has(error.name)) throw error;
          if (performance.now() >= deadline) {
            throw localizedError("unavailableBefore", { page });
          }
          onProgress({ page, waiting: true });
          await sleep(900);
        }
      }
    }

    async function upload(frames, firstPage, onProgress, animation) {
      if (uploading) throw localizedError("alreadySending");
      if (!frames.length) throw localizedError("nothingToSend");
      const animatedData = animation ? animationContainer(frames, animation) : null;
      const countToSend = animatedData ? 1 : frames.length;
      const command = animatedData ? animationCommand : imageCommand;
      const requiredBytes = animatedData ? animatedData.length : fileBytes(frames);
      const acknowledgeEachPacket = Boolean(animatedData) || frames.length > 1;
      // Keep iOS bridge writes within 180 bytes including the 9-byte header/checksum.
      const chunkSize = appleMobile() ? 171 : acknowledgeEachPacket ? acknowledgedPayloadSize : payloadSize;
      if (ready && !estimated && freeBytes !== null && requiredBytes > freeBytes) {
        throw localizedError("storageFull");
      }
      uploading = true;
      try {
        if (!ready || !device.gatt.connected) {
          if (freeBytes !== null) estimated = true;
          await reconnect(firstPage, onProgress);
          if (!estimated && freeBytes !== null && requiredBytes > freeBytes) throw localizedError("storageFull");
        }
        assertConnected();

        for (let index = 0; index < countToSend; index++) {
          const page = firstPage + index;
          if (!ready || !device.gatt.connected) {
            throw localizedError("closedBefore", { page });
          }
          // Both packet counters are unsigned 16-bit integers. Check before
          // announcing a transfer so the badge never waits for a truncated file.
          const data = animatedData || imageContainer(frames[index]);
          const payload = contentMessage(command, data);
          const count = Math.ceil(payload.length / chunkSize);
          if (count > 0xffff) throw localizedError("overBytes", { size: Math.ceil((payload.length - 0xffff * chunkSize) / 1024) + " KiB" });
          onProgress({ page, sent: 0, total: 1 });
          // Start a fresh image transaction without closing the BLE connection.
          receipt = { result: null, acceptSuccess: true };
          await writePacket(packet(imageCommand, announceImage, 0, 1));
          await waitForAck(page, msg("startUpload"), 5000);
          await sleep(100);

          let beforeFinalPacket;
          let packetAcks = acknowledgeEachPacket;
          let groupEnd = 0;
          if (!packetAcks) receipt = { result: null, acceptSuccess: false };
          for (let packetIndex = 0; packetIndex < count; packetIndex++) {
            assertConnected();
            if (packetAcks && packetIndex === groupEnd) {
              const groupSize = animatedData && packetIndex > 0 ? 4 : 1;
              groupEnd = Math.min(count, packetIndex + groupSize);
              receipt = { result: null, acceptSuccess: true, remaining: groupEnd - packetIndex };
            }
            checkForRejection(page, msg("writingData"));
            if (!packetAcks) {
              receipt.acceptSuccess = packetIndex === count - 1;
            }
            const start = packetIndex * chunkSize;
            const part = payload.subarray(start, start + chunkSize);
            if (packetIndex === count - 1) beforeFinalPacket = spaceRevision;
            try {
              await writePacket(packet(command, part, packetIndex, count));
            } catch (error) {
              throw localizedError("writeFailed", { page, index: packetIndex + 1, total: count, detail: error.message });
            }
            if (packetAcks && packetIndex + 1 === groupEnd) {
              const probingAnimation = Boolean(animatedData) && packetIndex === 0 && count > 1;
              packetAcks = await waitForAck(page, msg("packetPosition", { index: packetIndex + 1, total: count }),
                probingAnimation ? 1200 : 3500, probingAnimation);
              if (probingAnimation && !packetAcks) receipt = { result: null, acceptSuccess: false };
            }
            onProgress({ page, sent: packetIndex + 1, total: count });
            if (packetIndex + 1 < count && (!packetAcks || animatedData)) {
              await sleep(animatedData && !packetAcks ? 75 : 25);
            }
          }
          if (!packetAcks) {
            await waitForAck(page, msg("jpegReceipt"), 20000);
          }
          session.sent += data.length;
          // A fresh device report supersedes our estimate, including during the final ACK.
          if (freeBytes !== null && spaceRevision === beforeFinalPacket) {
            freeBytes = Math.max(0, freeBytes - data.length);
            estimated = true;
          }
          onProgress({ page, sent: count, total: count, confirmed: true, bytes: data.length });
          if (index + 1 < countToSend) await sleep(fileSettleMs);
        }
        // Close only after the whole batch has had time to save.
        if (device.gatt.connected) await sleep(fileSettleMs);
      } finally {
        closeLink();
        receipt = null;
        uploading = false;
        onDisconnect();
      }
    }

    return {
      id: device.id,
      name: device.name || "Beambox",
      get storage() { return { freeBytes, estimated, sent: session.sent }; },
      resetSession() { session.sent = 0; },
      get connected() { return ready && device.gatt.connected; },
      upload,
      disconnect: closeLink,
    };
  }

  function canConnect() {
    try { return typeof navigator.bluetooth?.requestDevice === "function"; }
    catch { return false; }
  }
  async function pickDevice() {
    const selection = navigator.bluetooth.requestDevice({
      acceptAllDevices: true, optionalServices: [serviceId]
    });
    let timer;
    try {
      return await Promise.race([selection, new Promise((_, reject) => {
        timer = setTimeout(() => reject(localizedError("noDeviceFound")), 90000);
      })]);
    } finally { clearTimeout(timer); }
  }
  return { connect, fileBytes, appleMobile, canConnect };
})();
