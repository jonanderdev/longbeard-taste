// The shape a picture holds before it loads: read from the first bytes of PNG, JPEG, GIF and WebP.
import test from "node:test";
import assert from "node:assert/strict";
import { sizeOf } from "../src/imagesize.mjs";

const png = (w, h) => { const b = Buffer.alloc(33); b.writeUInt32BE(0x89504e47, 0); b.write("\r\n\x1a\n", 4, "latin1"); b.writeUInt32BE(13, 8); b.write("IHDR", 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const jpeg = (w, h) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const gif = (w, h) => { const b = Buffer.alloc(13); b.write("GIF89a", 0, "latin1"); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8); return b; };
const webpX = (w, h) => { const b = Buffer.alloc(40); b.write("RIFF", 0, "latin1"); b.write("WEBPVP8X", 8, "latin1"); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };

test("sizes from a picture's head", () => {
  assert.deepEqual(sizeOf(png(1440, 3200)), { w: 1440, h: 3200 });
  assert.deepEqual(sizeOf(jpeg(800, 600)), { w: 800, h: 600 });
  assert.deepEqual(sizeOf(gif(320, 240)), { w: 320, h: 240 });
  assert.deepEqual(sizeOf(webpX(1200, 900)), { w: 1200, h: 900 });
  assert.equal(sizeOf(Buffer.from("not a picture")), null);
});
