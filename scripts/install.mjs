#!/usr/bin/env node
/** Cross-platform installer: build, copy the skill, register the MCP server with Claude Code. Safe to re-run. */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// execSync goes through the shell, which is what finds npm.cmd / claude.cmd on Windows.
const run = (command) => execSync(command, { cwd: root, stdio: "inherit" });

run("npm install");
run("npm run build");

const skill = path.join(os.homedir(), ".claude", "skills", "divo-img");
fs.cpSync(path.join(root, "skill", "divo-img"), skill, { recursive: true });
console.log(`Skill installed: ${skill}`);

const server = path.join(root, "dist", "index.js");
try {
  execSync("claude mcp remove --scope user divo-img", { stdio: "ignore" });
} catch {
  // Not registered yet, or no claude CLI (the add below reports that).
}
try {
  run(`claude mcp add --scope user divo-img -- node "${server}"`);
} catch {
  console.log(`\nCould not register with the claude CLI. Add this server to your MCP client by hand:\n  node "${server}"`);
}

console.log(`\nNext: log in once ->  npm run login -- chatgpt\nThen restart Claude Code.`);
