import os from "node:os";
import path from "node:path";

/**
 * Runtime configuration, driven entirely by environment variables so no
 * credentials or machine-specific paths ever live in code or in git.
 */
export interface Config {
  /** Root directory for profiles + logs (default ~/.divo-img). */
  home: string;
  /** Directory holding one persistent browser profile per provider. */
  profilesDir: string;
  /** Directory for logs and failure screenshots. */
  logsDir: string;
  /** Run the browser headless. Default false: image-gen sites behave better headed, and manual login needs a visible window. */
  headless: boolean;
  /** Browser name, executable path or "bundled". Unset = auto-detect. */
  browser: string | undefined;
  /** Loopback debugging port for the browser this server starts. */
  cdpPort: number;
  /**
   * Attach mode: connect to an already-running browser you started yourself
   * (e.g. chrome --remote-debugging-port=9222 --user-data-dir=...), instead
   * of launching one. Your existing logins in that browser are used as-is.
   * Example: http://127.0.0.1:9222
   */
  cdpUrl: string | undefined;
  /** Hard ceiling for a single generation job, in ms. */
  generationTimeoutMs: number;
  /** Default time generate_image waits inline before returning a job id, in ms. */
  defaultWaitMs: number;
  /** How long provider_login waits for manual authentication, in ms. */
  loginTimeoutMs: number;
  /**
   * How long checkSession waits for the signed-in UI to appear before
   * reporting "not authenticated", in ms. Chat SPAs render the composer
   * seconds after domcontentloaded, so a single immediate probe on a cold
   * start reports a perfectly good session as logged out.
   */
  sessionCheckTimeoutMs: number;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return !["0", "false", "no", "off"].includes(raw.toLowerCase());
}

export function loadConfig(): Config {
  const home =
    process.env.DIVO_IMG_HOME ?? path.join(os.homedir(), ".divo-img");
  return {
    home,
    profilesDir: process.env.DIVO_IMG_PROFILE_DIR ?? path.join(home, "profiles"),
    logsDir: path.join(home, "logs"),
    headless: envBool("DIVO_IMG_HEADLESS", false),
    browser: process.env.DIVO_IMG_BROWSER || undefined,
    cdpPort: envInt("DIVO_IMG_CDP_PORT", 9333),
    cdpUrl: process.env.DIVO_IMG_CDP_URL || undefined,
    generationTimeoutMs: envInt("DIVO_IMG_GENERATION_TIMEOUT_S", 300) * 1000,
    defaultWaitMs: envInt("DIVO_IMG_DEFAULT_WAIT_S", 150) * 1000,
    loginTimeoutMs: envInt("DIVO_IMG_LOGIN_TIMEOUT_S", 300) * 1000,
    sessionCheckTimeoutMs: envInt("DIVO_IMG_SESSION_CHECK_TIMEOUT_S", 20) * 1000,
  };
}

export const config = loadConfig();
