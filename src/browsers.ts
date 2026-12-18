import fs from "node:fs";
import path from "node:path";

/** Locate an installed Chromium-based browser. Pure: platform, env and filesystem are injectable. */
export interface Found {
  name: string;
  executable: string;
}

export interface Probe {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  exists: (file: string) => boolean;
}

const host: Probe = { platform: process.platform, env: process.env, exists: fs.existsSync };

/** Auto-detect order. Paths: Windows is relative to Program Files / LocalAppData, macOS to /Applications. */
const BROWSERS: Record<string, { win: string[]; mac: string }> = {
  chrome: { win: ["Google/Chrome/Application/chrome.exe"], mac: "Google Chrome.app/Contents/MacOS/Google Chrome" },
  edge: { win: ["Microsoft/Edge/Application/msedge.exe"], mac: "Microsoft Edge.app/Contents/MacOS/Microsoft Edge" },
  brave: {
    win: ["BraveSoftware/Brave-Browser/Application/brave.exe"],
    mac: "Brave Browser.app/Contents/MacOS/Brave Browser",
  },
  vivaldi: { win: ["Vivaldi/Application/vivaldi.exe"], mac: "Vivaldi.app/Contents/MacOS/Vivaldi" },
  opera: { win: ["Programs/Opera/opera.exe", "Opera/opera.exe"], mac: "Opera.app/Contents/MacOS/Opera" },
  "opera-gx": { win: ["Programs/Opera GX/opera.exe", "Opera GX/opera.exe"], mac: "Opera GX.app/Contents/MacOS/Opera" },
  chromium: { win: ["Chromium/Application/chrome.exe"], mac: "Chromium.app/Contents/MacOS/Chromium" },
};

export const browserNames = Object.keys(BROWSERS);

function candidates(name: string, probe: Probe): string[] {
  const entry = BROWSERS[name];
  if (probe.platform === "win32") {
    const roots = [probe.env.PROGRAMFILES, probe.env["PROGRAMFILES(X86)"], probe.env.LOCALAPPDATA];
    return roots.flatMap((root) => (root ? entry.win.map((p) => path.win32.join(root, p)) : []));
  }
  if (probe.platform === "darwin") {
    const roots = ["/Applications", probe.env.HOME && path.posix.join(probe.env.HOME, "Applications")];
    return roots.flatMap((root) => (root ? [path.posix.join(root, entry.mac)] : []));
  }
  return [];
}

/**
 * `wanted` is a browser name, an executable path, or "bundled". Undefined auto-detects.
 * Returns null when Playwright's bundled Chromium should be used.
 */
export function findBrowser(wanted: string | undefined, probe: Probe = host): Found | null {
  const key = wanted?.trim().toLowerCase().replace(/[ _]+/g, "-");
  if (key === "bundled") return null;
  if (wanted && !(key! in BROWSERS)) {
    if (!probe.exists(wanted)) {
      throw new Error(
        `DIVO_IMG_BROWSER="${wanted}" is neither an existing file nor one of: ${browserNames.join(", ")}, bundled.`
      );
    }
    return { name: "custom", executable: wanted };
  }
  for (const name of key ? [key] : browserNames) {
    const executable = candidates(name, probe).find((file) => probe.exists(file));
    if (executable) return { name, executable };
  }
  if (key) throw new Error(`DIVO_IMG_BROWSER="${wanted}" was requested but is not installed in a standard location.`);
  return null;
}
