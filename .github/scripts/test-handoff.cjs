const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const read = f => fs.readFileSync("dist/" + f, "utf8");
const controls = new Map();
const document = {
  getElementById(id) {
    if (!controls.has(id)) controls.set(id, new EventTarget());
    return controls.get(id);
  }
};
const env = vm.createContext({
  document, Blob, TextEncoder, TextDecoder, Uint8Array,
  BadgeI18n: {t:key => key, error:key => new Error(key)},
  Beambox: {canConnect:() => false},
  createImageBitmap: async () => ({width:360, height:360, close(){}})
});
const connection = vm.runInContext(read("connection.js")+"\nBadgeConnection", env);
controls.get("connect").dispatchEvent(new Event("click"));
assert.match(controls.get("ble-reason").textContent, /noBluetooth/);
controls.get("ble-dismiss").onclick();
assert.equal(controls.get("ble-notice").hidden,true);
let called = false;
connection.bind(() => { called = true; });
controls.get("connect").dispatchEvent(new Event("click"));
assert(called);
const packer = vm.runInContext(read("handoff.js")+"\nBadgePackage", env);
const encoder = vm.runInContext(read("vendor/jpeg-js-encoder.js")+"\nnew JPEGEncoder(78)", env);
const frames = [0, 130, 255].map(value =>
  encoder.encode({width:360, height:360, data:new Uint8Array(360*360*4).fill(value)}));
async function test() {
  for (const animation of [null, {sequence:[0,1,1,2],frameMs:50}, {sequence:[0,1,2],frameMs:3000}]) {
    const file = packer.pack({frames,animation});
    const data = await packer.unpack(file);
    assert.equal(JSON.stringify(data.animation),JSON.stringify(animation));
    assert.equal(data.frames.length,frames.length);
    data.frames.forEach((f,i)=>assert.deepEqual(f,frames[i]));
    await assert.rejects(packer.unpack(file.slice(0,-1)));
  }
  await assert.rejects(packer.unpack(packer.pack({frames,animation:{sequence:[99],frameMs:50}})));
  await assert.rejects(packer.unpack(packer.pack({frames:[new Uint8Array(8)]})));
  console.log("Connection fallback, JPEG round trip, animation timing and malformed package checks passed.");
}
test().catch(error => { console.error(error); process.exitCode = 1; });
