// updateSpans inside changeAt diffs against the document's current text,
// not the text at the heads changeAt was given. updateText does not.
//
// Usage: node repro.mjs [package-name]
// The package name defaults to @automerge/automerge; matrix.mjs passes npm
// aliases such as am-3.5.0 to run the same repro against other versions.
import { readFileSync } from "node:fs";

const pkg = process.argv[2] ?? "@automerge/automerge";
const mod = await import(pkg);
// 2.x keeps splice, updateText and updateSpans in the `next` API.
const A = mod.splice ? mod : mod.next;
const { version } = JSON.parse(
  readFileSync(new URL(`./node_modules/${pkg}/package.json`, import.meta.url)),
);
console.log(`@automerge/automerge ${version}\n`);

// "Hello world" is served to an editor at `served`. The editor changes it to
// "Hello there world". Meanwhile another change lands on the document. The
// edit is applied at `served` so it merges with that change.
const EDIT = [{ type: "text", value: "Hello there world" }];

function base() {
  let d = A.from({ body: "" });
  d = A.change(d, (x) => A.splice(x, ["body"], 0, 0, "Hello world"));
  return d;
}

function run(name, concurrent, apply, expected) {
  let d = base();
  const served = A.getHeads(d);
  d = A.change(d, concurrent);
  let actual;
  try {
    ({ newDoc: d } = A.changeAt(d, served, apply));
    actual = JSON.stringify(A.spans(d, ["body"]).map((s) => s.value ?? `<${s.type}>`).join(""));
  } catch (e) {
    actual = `throws ${e.constructor.name}: ${e.message}`;
  }
  const ok = actual === JSON.stringify(expected);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  console.log(`      expected ${JSON.stringify(expected)}`);
  console.log(`      actual   ${actual}\n`);
  return ok;
}

const append = (x) => A.splice(x, ["body"], 11, 0, " and more typed later");
const del = (x) => A.splice(x, ["body"], 6, 5, ""); // "Hello world" -> "Hello "
const spans = (x) => A.updateSpans(x, ["body"], EDIT);
const text = (x) => A.updateText(x, ["body"], "Hello there world");

const results = [
  run("1. updateSpans at old heads, text appended since", append, spans,
      "Hello there world and more typed later"),
  run("2. updateSpans at old heads, text deleted since", del, spans,
      "Hello there "),
  run("3. updateText  at old heads, text appended since (control)", append, text,
      "Hello there world and more typed later"),
  run("4. updateText  at old heads, text deleted since (control)", del, text,
      "Hello there "),
];

process.exitCode = results.every(Boolean) ? 0 : 1;
