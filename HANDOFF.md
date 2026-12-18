# Handoff

State: first public version. MCP server (`src/`), Claude skill (`skill/divo-img/`), installer (`scripts/install.mjs`).

Decisions: fork of Pixel Bridge MCP (MIT, credited). Installed Chromium-based browsers only, dedicated profile, port 9333.

Not verified: a real run on macOS (only Windows was run); Gemini after the rename.

Next step: walk a full login and one image on macOS. CI file is parked in docs/ci.yml; move to .github/workflows/ with a token that has the `workflow` scope.
