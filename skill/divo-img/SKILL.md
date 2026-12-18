---
name: divo-img
description: |
  Generate or edit images through the user's own logged-in ChatGPT (or Gemini) web account with the
  divo-img MCP server, no API key. Lists every prompt first, generates one by one, saves into the
  project, inspects each result. Handles transparent backgrounds and reference images. Triggers:
  "generate images", "make an image", "I need images for the site", "/divo-img".
user-invocable: true
---

# divo-img

Web generation is slow (about 35-75 s per image), so plan all prompts first, then run them one at a time.
Tools: `mcp__divo-img__generate_image`, `mcp__divo-img__edit_image` (load with ToolSearch query `divo-img`
if deferred). Default provider: `chatgpt`.

## 0. Preconditions

`check_provider_session` with provider `chatgpt` must say `authenticated: true`. The server starts the
browser itself. If not authenticated, call `provider_login` and ask the user to log in in the window that
opens. Never touch passwords, CAPTCHA or MFA. If the `divo-img` tools do not exist in this session, tell
the user to restart Claude Code once.

## 1. Plan: write the prompt list FIRST

Before generating anything, build the full list and save it as `<project>/assets/image-prompts.md`
(or the project's existing assets dir, `public/images` / `src/assets`, follow what the repo already does).
Show the list to the user in the reply. Then continue straight into generation unless the list has more
than 10 images, in which case ask once before spending the time.

Read the project first (design tokens, palette, brand notes, the page sections that need art) so prompts match
the site.

One row per image:

| # | file | purpose / where used | aspect | transparent | reference | prompt |
|---|------|----------------------|--------|-------------|-----------|--------|

Prompt craft: one subject per image; state style, lighting, camera/composition, palette (use the
site's actual colours by hex or name), and what must NOT appear (text, logos, watermarks, extra hands).
Leave negative space where the layout puts copy. Ask for generous empty margin around isolated subjects.
Keep a shared "style line" across a set so the images match, and repeat it in every prompt.
For text inside images, avoid it unless essential; if essential, quote the exact string.

Aspect: ChatGPT web has no reliable ratio control. Say it in the prompt (`16:9 wide`, `square`, `tall 2:3`) and
verify dimensions afterwards; crop to the exact ratio with `imgtool.py fit` if needed.

File naming: kebab-case, descriptive (`hero-city-dusk.png`, `icon-shield-transparent.png`).

## 2. Generate one by one

Strictly sequential: one image, inspect it, then the next. Never fire several generations at once.

```text
generate_image { provider: "chatgpt", prompt, output_path: "./<assets>/<file>.png", aspect_ratio?, wait_seconds: 240 }
```

- `output_path` is resolved against the project's working directory. Existing files are not overwritten
  (a `-1`, `-2` suffix appears); pass `overwrite: true` only when deliberately replacing.
- If the call returns `status: running` with a `job_id`, poll `get_generation_status` (wait_seconds ~120).
  The job saves the file on its own when done.
- Check `capture_method`: `download` is the real file. `screenshot` is a degraded fallback: regenerate.

### Transparent background
Just say it in the prompt: end with `Transparent background.` ChatGPT returns a real RGBA PNG (verified).
Do NOT ask for a green screen. Always verify, because a model can still paint a fake checkerboard or white:

```bash
uv run "<this skill folder>/scripts/imgtool.py" info <file>
```

`<this skill folder>` is normally `~/.claude/skills/divo-img`; expand `~` to the full home path on Windows.

It must print `RGBA` with a substantial "fully clear" percentage. If it reports `alpha: none` or the picture shows a
checkerboard or solid backdrop, regenerate once with `Isolated on a transparent background (real alpha channel,
no checkerboard, no shadow on the background).` Last-resort fallback if it still fails: regenerate on one flat colour
and key it out with `imgtool.py cutout <in> <out> --key "#00FF00" --trim`.
Glass, smoke and other semi-transparent subjects may come back partly or fully opaque: inspect the edges over a dark
and a light background before accepting.
Output as PNG (or WebP if the site wants it, via `imgtool.py fit <in> <out.webp> --max-width 1600`).

### Reference images
When a row has a reference (style anchor, brand asset, earlier approved image, product photo), use `edit_image`:

```text
edit_image { provider: "chatgpt", input_image_path: "<reference>", instructions, output_path }
```

Write `instructions` as what to produce, and say how the reference is used, e.g. `Use the attached image ONLY as a
style reference (...). Create a NEW image of <subject> in exactly that style. Do not reproduce the reference.`
For identity-preserving edits say `Keep <the subject> unchanged; only change <x>.`
One reference per call. For several, combine them first:
`imgtool.py collage <out.png> <ref1> <ref2> ...` and say `the attached sheet shows N references, left to right: ...`.
Tip: after the first approved image of a set, reuse it as the reference for the rest so the set stays coherent.
(divo-img ignores the uploaded attachment itself when capturing, verified: the result is the new image.)

## 3. Inspect and decide (every image)

Open each saved file with Read and judge against its row: subject and composition, palette match, artifacts
(warped hands/faces, garbled text, melted edges), unwanted text/watermark/logo, aspect, transparency if needed,
room for copy. Then decide:

- **keep**: mark done.
- **edit**: small fixable issue and the composition is good: `edit_image` on that file with a targeted instruction.
- **regenerate**: re-prompt with the specific fix (state what was wrong). At most 2 retries per image, then keep
  the best attempt and flag it for the user.

Delete rejected attempts you created so the assets folder only holds keepers (only files this run produced).

## 4. Finish

Update `image-prompts.md`: add a `status` column (kept / edited / flagged) and the final path per row, and note
the prompt that actually worked. Then report: the final list with paths, anything flagged, and (for websites) the
suggested `width`/`height`/`alt` for each image. Do not wire images into code unless asked.

## Failure handling

- `not_authenticated`: call `provider_login`; the user logs in in the browser window.
- `refused`: ChatGPT replied with text instead of an image; read the reply, rephrase (policy-safe), retry.
- `timeout` / usage cap message: report the exact text; ask whether to wait or continue later.
- `ui_changed`: ChatGPT's page changed; fix the selectors in `src/providers/chatgpt.ts` of the divo-img repo,
  `npm run build` there, then restart Claude Code.
- Failure screenshots land in `~/.divo-img/logs/`.
