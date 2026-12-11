# updateSpans inside changeAt diffs against the current text, not the text at the given heads

## Summary

`updateSpans` called inside `changeAt` diffs the new spans against the document's current text instead of the text at the heads passed to `changeAt`. `updateText` in the same place diffs against the text at those heads and merges correctly.

- When text was **added** after those heads, `updateSpans` throws `RangeError: Cannot updateSpans: RangeError: index 12 is out of bounds`.
- When text was **deleted** after those heads, `updateSpans` succeeds and silently writes the deleted text back.

We hit this applying an editor's edit at the version it was served, so it merges with changes that landed since.

## Versions

`@automerge/automerge` 2.2.9, 3.0.0, 3.1.2, 3.2.6, 3.3.2, 3.4.1, 3.5.0 and 3.6.0-alpha.0, on Node 26. Every version fails both cases. 2.2.9 (through `next`) garbles the text instead of throwing in the first case: `"Hello there and more typed laterwd"`.

## Reproduction

```js
import * as A from "@automerge/automerge"; // 3.5.0

function setup(concurrent) {
  let doc = A.from({ body: "" });
  doc = A.change(doc, (d) => A.splice(d, ["body"], 0, 0, "Hello world"));
  const heads = A.getHeads(doc);
  doc = A.change(doc, concurrent);
  return { doc, heads };
}
const edit = [{ type: "text", value: "Hello there world" }];

// 1. Text appended after the heads
let { doc, heads } = setup((d) => A.splice(d, ["body"], 11, 0, " and more typed later"));
A.changeAt(doc, heads, (d) => A.updateSpans(d, ["body"], edit));
// Expected: "Hello there world and more typed later"
// Actual:   RangeError: Cannot updateSpans: RangeError: index 12 is out of bounds

// 2. Text deleted after the heads
({ doc, heads } = setup((d) => A.splice(d, ["body"], 6, 5, ""))); // "Hello world" -> "Hello "
doc = A.changeAt(doc, heads, (d) => A.updateSpans(d, ["body"], edit)).newDoc;
console.log(doc.body);
// Expected: "Hello there "
// Actual:   "Hello there world" (the deleted "world" is back)
```

Replacing `A.updateSpans(d, ["body"], edit)` with `A.updateText(d, ["body"], "Hello there world")` gives the expected result in both cases.

A runnable version with a matrix across versions: <link to repro repo>

## Cause

In `rust/automerge/src/text_diff.rs`, `myers_diff` (behind `updateText`) reads the old text with [`tx.read_at(doc)`](https://github.com/automerge/automerge/blob/53806588dbec4ac3536dbcaa4e48e36638519329/rust/automerge/src/text_diff.rs#L23), which honours the transaction's heads. `myers_block_diff` (behind `updateSpans`) reads it with [`doc.read_current()`](https://github.com/automerge/automerge/blob/53806588dbec4ac3536dbcaa4e48e36638519329/rust/automerge/src/text_diff.rs#L146), and `apply_marks_diff` reads the existing marks the same way ([L202](https://github.com/automerge/automerge/blob/53806588dbec4ac3536dbcaa4e48e36638519329/rust/automerge/src/text_diff.rs#L202), [L232](https://github.com/automerge/automerge/blob/53806588dbec4ac3536dbcaa4e48e36638519329/rust/automerge/src/text_diff.rs#L232)). The diff is computed against the current text, and its indexes are then applied at the old heads. Reading both with `tx.read_at(doc)` matches what `updateText` does; we haven't built and tested that change.

## Workaround

Edit a fork at the old heads and merge it back, which gives the expected result in both cases:

```js
const fork = A.clone(A.view(doc, heads));
doc = A.merge(doc, A.change(fork, (d) => A.updateSpans(d, ["body"], edit)));
```
