#!/usr/bin/env node
// Compare the rebuilt Reddit webview with the Git index (the checkout in CI).
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
execFileSync(process.execPath, ["scripts/build-devvit.mjs"], { cwd: root, stdio: "inherit" });
const tracked = spawnSync("git", ["diff", "--exit-code", "--name-only", "--", "apps/devvit/webroot"], {
  cwd: root, stdio: "inherit",
});
const untracked = execFileSync("git", ["ls-files", "--others", "--", "apps/devvit/webroot"], {
  cwd: root, encoding: "utf8",
});
if (tracked.status !== 0 || untracked.trim()) {
  if (untracked.trim()) console.error(untracked.trim());
  console.error("Devvit webroot is stale. Review and stage the output of npm run build:devvit.");
  process.exit(1);
}
console.log("Devvit webroot matches the reviewed Git index.");
