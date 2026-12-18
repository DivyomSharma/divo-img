import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { findBrowser, type Found } from "./browsers.js";
import { config } from "./config.js";
import { getLogger } from "./logger.js";

const log = getLogger("browser");

/**
 * Three ways to get a browser, in order:
 *
 * ATTACH (DIVO_IMG_CDP_URL set): connect to a browser the user started.
 * LAUNCH INSTALLED (default): start an installed Chromium-based browser with a
 * dedicated profile and a loopback debugging port, then attach. It stays open
 * after the server exits and is reused next time.
 * BUNDLED: Playwright's Chromium, when nothing is installed or headless is set.
 *
 * Only tabs we opened are touched. No credentials are ever handled.
 * All work for a provider is serialized through a per-provider queue.
 */
class BrowserManager {
  private contexts = new Map<string, BrowserContext>();
  private cdpBrowser: Browser | null = null;
  /** Tabs we created, one per provider. */
  private pages = new Map<string, Page>();
  private queues = new Map<string, Promise<unknown>>();

  private async getCdpContext(url: string): Promise<BrowserContext> {
    if (this.cdpBrowser?.isConnected()) {
      const existing = this.cdpBrowser.contexts()[0];
      if (existing) return existing;
    }
    log.info(`Attaching to browser at ${url}`);
    try {
      this.cdpBrowser = await chromium.connectOverCDP(url);
    } catch (err) {
      throw new Error(`Could not attach to a browser at ${url}. Underlying error: ${String(err)}`);
    }
    const context = this.cdpBrowser.contexts()[0] ?? (await this.cdpBrowser.newContext());
    context.setDefaultTimeout(20_000);
    return context;
  }

  private starting: Promise<string> | null = null;

  /** Start the installed browser unless its debugging port already answers. */
  private async startInstalled(found: Found): Promise<string> {
    const url = `http://127.0.0.1:${config.cdpPort}`;
    const up = () =>
      fetch(`${url}/json/version`, { signal: AbortSignal.timeout(2000) }).then(
        (r) => r.ok,
        () => false
      );
    if (await up()) return url;

    const profileDir = path.join(config.profilesDir, found.name);
    fs.mkdirSync(profileDir, { recursive: true });
    log.info(`Starting ${found.name} (${found.executable}) with profile ${profileDir}`);
    const child = spawn(
      found.executable,
      [
        `--remote-debugging-port=${config.cdpPort}`,
        "--remote-debugging-address=127.0.0.1",
        `--user-data-dir=${profileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "about:blank",
      ],
      { detached: true, stdio: "ignore" }
    );
    child.on("error", (err) => log.error(`Could not start ${found.name}: ${String(err)}`));
    child.unref();
    for (let i = 0; i < 60; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (await up()) return url;
    }
    throw new Error(
      `Started ${found.name} but port ${config.cdpPort} never answered. Close any window of it that uses ` +
        `${profileDir}, or set DIVO_IMG_BROWSER to another browser.`
    );
  }

  private async launchContext(provider: string): Promise<BrowserContext> {
    const existing = this.contexts.get(provider);
    if (existing) {
      try {
        existing.pages();
        return existing;
      } catch {
        this.contexts.delete(provider);
      }
    }

    const profileDir = path.join(config.profilesDir, provider);
    fs.mkdirSync(profileDir, { recursive: true });
    log.info(
      `Launching persistent context for ${provider} (profile: ${profileDir}, headless: ${config.headless})`
    );
    // Chromium does not reliably honor proxy env vars on its own; forward
    // them explicitly so corporate/sandbox proxies work.
    const proxyServer = process.env.HTTPS_PROXY ?? process.env.https_proxy;
    const context = await chromium.launchPersistentContext(profileDir, {
      headless: config.headless,
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
      proxy: proxyServer ? { server: proxyServer } : undefined,
      args: ["--disable-blink-features=AutomationControlled"],
    });
    context.setDefaultTimeout(20_000);
    context.on("close", () => {
      this.contexts.delete(provider);
      log.info(`Context for ${provider} closed`);
    });
    this.contexts.set(provider, context);
    return context;
  }

  async getContext(provider: string): Promise<BrowserContext> {
    if (config.cdpUrl) return this.getCdpContext(config.cdpUrl);
    const found = config.headless ? null : findBrowser(config.browser);
    if (!found) return this.launchContext(provider);
    // Both providers may ask at once: start the browser only one time.
    this.starting ??= this.startInstalled(found).finally(() => (this.starting = null));
    return this.getCdpContext(await this.starting);
  }

  /** Get (or create) OUR tab for this provider. Never reuses a user-opened tab. */
  async getPage(provider: string): Promise<Page> {
    const existing = this.pages.get(provider);
    if (existing && !existing.isClosed()) return existing;
    const context = await this.getContext(provider);
    const page = await context.newPage();
    this.pages.set(provider, page);
    return page;
  }

  /**
   * Run `fn` exclusively for this provider — calls queue up behind each other
   * so concurrent tool calls can't interleave keystrokes in one tab.
   * Different providers still run in parallel.
   */
  async withProvider<T>(provider: string, fn: (page: Page) => Promise<T>): Promise<T> {
    const prev = this.queues.get(provider) ?? Promise.resolve();
    const run = prev
      .catch(() => undefined) // one failed job must not poison the queue
      .then(async () => {
        const page = await this.getPage(provider);
        return fn(page);
      });
    this.queues.set(provider, run);
    return run;
  }

  async closeAll(): Promise<void> {
    // Close only tabs we opened.
    for (const [name, page] of this.pages) {
      if (!page.isClosed()) {
        await page.close().catch((err) => log.warn(`Error closing tab ${name}: ${String(err)}`));
      }
    }
    this.pages.clear();
    for (const [name, ctx] of this.contexts) {
      try {
        await ctx.close();
      } catch (err) {
        log.warn(`Error closing context ${name}: ${String(err)}`);
      }
    }
    this.contexts.clear();
    if (this.cdpBrowser) {
      // Disconnects from the user's browser; does not terminate it.
      await this.cdpBrowser.close().catch(() => undefined);
      this.cdpBrowser = null;
    }
  }
}

export const browserManager = new BrowserManager();
