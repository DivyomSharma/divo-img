# divo-img

An MCP server plus a Claude skill that generate images through **your own logged-in ChatGPT (or Gemini) web account**. No API key. Windows and macOS.

The server opens a browser, types your prompt into the website, downloads the real image and saves it in your project. About 35-75 seconds per image.

## Install

Needs Node 18+, git, and [Claude Code](https://claude.com/claude-code). The skill's image helper also needs [uv](https://docs.astral.sh/uv/).

Same commands on Windows (PowerShell) and macOS (Terminal):

```bash
git clone https://github.com/DivyomSharma/divo-img
cd divo-img
node scripts/install.mjs
npm run login -- chatgpt
```

Log in yourself in the window that opens (once), then restart Claude Code. Keep the cloned folder: Claude runs the server from it.

Ask Claude: "use divo-img to make a hero image for this page".

## Browsers

Auto-detected in this order: Chrome, Edge, Brave, Vivaldi, Opera, Opera GX, Chromium. If none is found, run `npx playwright install chromium` to use Playwright's own.

To choose one, set `DIVO_IMG_BROWSER` to `chrome`, `edge`, `brave`, `vivaldi`, `opera`, `opera-gx`, `chromium`, `bundled`, or the full path of another Chromium-based browser:

```bash
claude mcp remove --scope user divo-img
claude mcp add --scope user -e DIVO_IMG_BROWSER=brave divo-img -- node /full/path/divo-img/dist/index.js
```

Set the same variable when you run `npm run login`, so you log into the same browser. Firefox and Safari are **not** supported.

It never uses your everyday profile. It makes a separate one under `~/.divo-img/profiles/`.

| Variable | Default | Meaning |
|---|---|---|
| `DIVO_IMG_BROWSER` | auto | browser name, path, or `bundled` |
| `DIVO_IMG_CDP_PORT` | `9333` | local debugging port for the browser it starts |
| `DIVO_IMG_CDP_URL` | unset | attach to a browser you started yourself |
| `DIVO_IMG_HOME` | `~/.divo-img` | profiles and logs |

## Other MCP clients

Run `node /full/path/divo-img/dist/index.js` as a stdio server. Tools: `generate_image`, `edit_image`, `generate_with_both`, `get_generation_status`, `download_generated_image`, `check_provider_session`, `provider_login`.

## Problems

- **Not authenticated:** run `npm run login -- chatgpt` again.
- **Port never answered:** close the divo-img browser window and retry, or pick another browser.
- **The website changed:** fix selectors in `src/providers/chatgpt.ts`, then `npm run build`. Screenshots of failures are in `~/.divo-img/logs/`.

## Read before using

- Automating the ChatGPT or Gemini websites may breach their terms. Your account could be limited or banned. Use the official APIs if that matters.
- The browser it starts has a debugging port bound to your machine only. Any program running on your computer can control that browser while it is open. Close it when you are done if that worries you.
- Never share your `~/.divo-img` folder: it holds your logins.

## Credit

Based on [Pixel Bridge MCP](https://github.com/Mrshahidali420/pixel-bridge-mcp) by Shahid Ali, MIT licence.
