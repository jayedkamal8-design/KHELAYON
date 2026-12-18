import test from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import QRCode from "qrcode";
import {
  isValidTournamentSlug,
  publicTournamentPath,
  publicTournamentUrl,
} from "../src/lib/publicUrl.ts";

test("valid slugs produce the canonical path", () => {
  assert.equal(publicTournamentPath("world-cup"), "/t/world-cup");
  assert.equal(publicTournamentPath("dhakapremierleague2026"), "/t/dhakapremierleague2026");
  assert.equal(isValidTournamentSlug("a-b-c"), true);
});

test("null, empty and malformed slugs never produce a URL", () => {
  assert.equal(publicTournamentPath(null), null);
  assert.equal(publicTournamentPath(undefined), null);
  assert.equal(publicTournamentPath(""), null);
  assert.equal(publicTournamentPath("null"), null, "the literal word null must not pass");
  assert.equal(publicTournamentPath("undefined"), null);
  assert.equal(publicTournamentPath("World Cup"), null);
  assert.equal(publicTournamentPath("/dashboard/t/x"), null, "internal paths rejected");
  assert.equal(publicTournamentPath("../../etc"), null);
  assert.equal(publicTournamentPath("a".repeat(81)), null);
});

test("absolute URL builder is origin-safe", () => {
  assert.equal(
    publicTournamentUrl("https://khelayon-web.vercel.app", "world-cup"),
    "https://khelayon-web.vercel.app/t/world-cup"
  );
  assert.equal(
    publicTournamentUrl("https://khelayon-web.vercel.app/", "world-cup"),
    "https://khelayon-web.vercel.app/t/world-cup",
    "trailing slash on the origin is normalised"
  );
  assert.equal(publicTournamentUrl("https://x.test", null), null);
});

async function decodeQr(url: string): Promise<string> {
  const pngBuffer = await QRCode.toBuffer(url, {
    width: 1024,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  const png = PNG.sync.read(pngBuffer);
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.ok(decoded, `QR for ${url} could not be decoded`);
  return decoded.data;
}

test("QR round-trip through a real decoder preserves the URL", async () => {
  const urls = [
    "https://khelayon-web.vercel.app/t/world-cup",
    "https://khelayon-web.vercel.app/t/dhakapremierleague2026",
    "https://khelayon-web.vercel.app/t/test-cup-2",
  ];
  for (const url of urls) {
    assert.equal(await decodeQr(url), url);
  }
});

test("QR round-trip works for the download image size", async () => {
  // The Download QR button ships a 1024px PNG — decode exactly that artefact.
  const url = publicTournamentUrl("https://khelayon-web.vercel.app", "world-cup")!;
  const pngBuffer = await QRCode.toBuffer(url, {
    width: 1024,
    margin: 2,
    color: { dark: "#111828", light: "#ffffff" },
    errorCorrectionLevel: "M",
  });
  const png = PNG.sync.read(pngBuffer);
  assert.ok(png.width >= 512, "download QR is high resolution");
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.ok(decoded);
  assert.equal(decoded.data, url);
});
