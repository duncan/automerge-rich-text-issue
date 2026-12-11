// Runs repro.mjs against each version below, installed side by side under npm
// aliases (am-<version>) without touching package.json.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const VERSIONS = [
  "2.2.9", "3.0.0", "3.1.2", "3.2.6", "3.3.2", "3.4.1", "3.5.0", "3.6.0-alpha.0",
];

const missing = VERSIONS.filter((v) => !existsSync(`node_modules/am-${v}`));
if (missing.length) {
  execFileSync("npm", ["install", "--no-save", "--silent",
    ...missing.map((v) => `am-${v}@npm:@automerge/automerge@${v}`)], { stdio: "inherit" });
}

const summary = [];
for (const v of VERSIONS) {
  const r = spawnSync(process.execPath, ["repro.mjs", `am-${v}`], { encoding: "utf8" });
  process.stdout.write(r.stdout + r.stderr);
  console.log("-".repeat(72));
  const marks = [...r.stdout.matchAll(/^(PASS|FAIL) /gm)].map((m) => m[1]);
  summary.push(`${v.padEnd(15)} ${marks.join("  ")}`);
}
console.log(`\n${"version".padEnd(15)} 1     2     3     4`);
console.log(summary.join("\n"));
