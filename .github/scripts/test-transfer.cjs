// Exercise the actual transfer code with a simulated GATT characteristic.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const characteristic = new EventTarget();
const device = new EventTarget();
let page = 0;
function notify(text, command = 11) {
  const bytes = Uint8Array.from([160, command, ...new TextEncoder().encode(text), 0]);
  characteristic.value = new DataView(bytes.buffer);
  characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
}
Object.assign(characteristic, {
  properties: { writeWithoutResponse: true },
  async startNotifications() { notify('{"type":13,"freespace":100}', 13); },
  async writeValueWithoutResponse(packet) {
    assert.equal(packet.reduce((sum, byte) => sum + byte, 0) % 256, 0);
    if (new TextDecoder().decode(packet.slice(8, 29)).includes('"number"')) page++;
    notify(page === 2 ? "{GetPacketFail}" : "{GetPacketSuccess}");
  },
});
device.id = "test";
device.gatt = {
  async connect() { this.connected = true; return this; },
  async getPrimaryService() { return this; },
  async getCharacteristic() { return characteristic; },
  disconnect() { this.connected = false; },
};
const api = vm.runInNewContext(fs.readFileSync("dist/badge.js", "utf8") + "\nBeambox", {
  navigator: { bluetooth: { requestDevice: async () => device } },
  BadgeI18n: { t: String, msg: String, error: key => new Error(key) },
  TextEncoder, TextDecoder, performance, setTimeout: fn => fn(),
});
async function test() {
  const badge = await api.connect(() => {});
  const frames = [new Uint8Array(600), new Uint8Array(800)];
  const confirmed = [];
  function progress(event) {
    if (event.confirmed) confirmed.push(event.page);
  }
  assert.equal(badge.storage.freeBytes, 102400);
  await assert.rejects(badge.upload(frames, 1, progress), /rejected/);
  assert.deepEqual(confirmed, [1]);
  assert.equal(badge.storage.sent, 636);
  await badge.upload(frames.slice(1), 2, progress);
  assert.deepEqual(confirmed, [1, 2]);
  assert.equal(badge.storage.sent, api.fileBytes(frames));
  const animation = {frameMs: 100, sequence: [0, 0, 1]};
  await badge.upload(frames, 1, progress, animation);
  assert.equal(badge.storage.sent, api.fileBytes(frames) + api.fileBytes(frames, animation));
  console.log("Transfer, rejection, retry, animation and storage checks passed.");
}
test().catch(error => { console.error(error); process.exitCode = 1; });
