# updateSpans inside changeAt diffs against the wrong text

A minimal reproduction for `@automerge/automerge`: `updateSpans` called inside `changeAt` diffs the new spans against the document's **current** text instead of the text at the heads `changeAt` was given. `updateText` in the same place diffs against the text at those heads and merges correctly.

When text was added after those heads, `updateSpans` throws `index N is out of bounds` (2.2.9 garbles the text instead). When text was deleted after them, it silently writes the deleted text back.

## Run it

```sh
npm install
npm run repro    # the pinned version, 3.5.0
npm run matrix   # 2.2.9 and 3.0.0 through 3.6.0-alpha.0
```

`repro.mjs` starts from `"Hello world"`, takes the heads (the version an editor was served), lands another change, then applies the editor's edit, `"Hello there world"`, with `changeAt` at the served heads:

| Case | Change since the served heads | Edit applied with | Expected | Actual (3.5.0) |
| --- | --- | --- | --- | --- |
| 1 | append `" and more typed later"` | `updateSpans` | `"Hello there world and more typed later"` | throws `RangeError: Cannot updateSpans: RangeError: index 12 is out of bounds` |
| 2 | delete `"world"` | `updateSpans` | `"Hello there "` | `"Hello there world"`: the deleted `"world"` comes back |
| 3 | append `" and more typed later"` | `updateText` | `"Hello there world and more typed later"` | as expected |
| 4 | delete `"world"` | `updateText` | `"Hello there "` | as expected |

The script exits 1 while any case fails.

## Versions

`npm run matrix` installs each version under an npm alias and runs the same script:

```
version         1     2     3     4
2.2.9           FAIL  FAIL  PASS  PASS
3.0.0           FAIL  FAIL  PASS  PASS
3.1.2           FAIL  FAIL  PASS  PASS
3.2.6           FAIL  FAIL  PASS  PASS
3.3.2           FAIL  FAIL  PASS  PASS
3.4.1           FAIL  FAIL  PASS  PASS
3.5.0           FAIL  FAIL  PASS  PASS
3.6.0-alpha.0   FAIL  FAIL  PASS  PASS
```

In 2.2.9, case 1 doesn't throw; it produces `"Hello there and more typed laterwd"`. In 3.0.0 the error reads `Cannot updateBlock`.

## Cause

In [`rust/automerge/src/text_diff.rs`](https://github.com/automerge/automerge/blob/53806588dbec4ac3536dbcaa4e48e36638519329/rust/automerge/src/text_diff.rs), `myers_diff` (behind `updateText`) reads the old text with `tx.read_at(doc)`, which honours the transaction's heads. `myers_block_diff` (behind `updateSpans`) reads it with `doc.read_current()`, and so does `apply_marks_diff` when it reads the existing marks. The diff is computed against the current text and its indexes are then applied at the old heads.

## Workaround

Apply the edit to a fork at the old heads and merge it back:

```js
const fork = A.clone(A.view(doc, heads));
const edited = A.change(fork, (d) => A.updateSpans(d, ["body"], spans));
doc = A.merge(doc, edited);
```
