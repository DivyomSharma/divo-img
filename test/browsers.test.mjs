import assert from "node:assert/strict";
import { test } from "node:test";
import { findBrowser } from "../dist/browsers.js";

const win = (...installed) => ({
  platform: "win32",
  env: { PROGRAMFILES: "C:\\Program Files", LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" },
  exists: (f) => installed.includes(f),
});
const mac = (...installed) => ({ platform: "darwin", env: { HOME: "/Users/u" }, exists: (f) => installed.includes(f) });

const winChrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const winGx = "C:\\Users\\u\\AppData\\Local\\Programs\\Opera GX\\opera.exe";
const macBrave = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";
const macUserChrome = "/Users/u/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

test("auto-detects on Windows and macOS", () => {
  assert.equal(findBrowser(undefined, win(winGx, winChrome)).name, "chrome");
  assert.equal(findBrowser(undefined, win(winGx)).name, "opera-gx");
  assert.equal(findBrowser(undefined, mac(macBrave)).name, "brave");
  assert.equal(findBrowser(undefined, mac(macUserChrome)).executable, macUserChrome);
});

test("honours a requested name or path", () => {
  assert.equal(findBrowser("Opera GX", win(winGx, winChrome)).executable, winGx);
  assert.equal(findBrowser("/opt/x", mac("/opt/x")).name, "custom");
});

test("falls back to bundled, and fails loudly on a missing request", () => {
  assert.equal(findBrowser(undefined, win()), null);
  assert.equal(findBrowser("bundled", win(winChrome)), null);
  assert.throws(() => findBrowser("edge", win(winChrome)), /not installed/);
  assert.throws(() => findBrowser("firefox", mac()), /neither/);
});
