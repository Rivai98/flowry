import assert from "node:assert/strict";
import test from "node:test";
import { handleScanKeyDown } from "./keyboardWedge.ts";
import { ScanRequestGuard } from "./scanRequestGuard.ts";

function captureKeyDown({ key, terminator = "Enter", value = " 00123 ", isComposing = false, repeat = false }) {
  const actions = [];
  handleScanKeyDown(
    { key, repeat, nativeEvent: { isComposing }, preventDefault: () => actions.push("preventDefault") },
    value,
    terminator,
    (code) => actions.push(["scan", code]),
    (reason) => actions.push(["invalid", reason]),
  );
  return actions;
}

for (const [terminator, otherTerminator] of [["Enter", "Tab"], ["Tab", "Enter"]]) {
  test(terminator + " submits only when configured and preserves leading zeros", () => {
    assert.deepEqual(captureKeyDown({ key: otherTerminator, terminator }), []);
    assert.deepEqual(captureKeyDown({ key: terminator, terminator }), ["preventDefault", ["scan", "00123"]]);
  });
}

test("an empty Tab scan leaves focus traversal available", () => {
  assert.deepEqual(captureKeyDown({ key: "Tab", terminator: "Tab", value: " " }), []);
});

for (const [scenario, options] of [
  ["IME composition", { isComposing: true }],
  ["key repeat", { repeat: true }],
]) {
  test(scenario + " leaves the configured terminator available", () => {
    assert.deepEqual(captureKeyDown({ key: "Enter", ...options }), []);
  });
}

for (const [label, value] of [
  ["NUL", "ABC\u0000DEF"],
  ["newline", "ABC\nDEF"],
  ["DEL", "ABC\u007fDEF"],
  ["C1 control", "ABC\u0085DEF"],
]) {
  test("a scan containing " + label + " reports an invalid payload", () => {
    assert.deepEqual(captureKeyDown({ key: "Enter", value }), ["preventDefault", ["invalid", "controlCharacter"]]);
  });
}

test("a newer lookup owns the result when an older lookup completes", () => {
  const guard = new ScanRequestGuard();
  const older = guard.begin();
  const newer = guard.begin();

  assert.equal(guard.isCurrent(newer), true);
  assert.equal(guard.isCurrent(older), false);
});

test("changing context invalidates a pending lookup and allows a fresh lookup", () => {
  const guard = new ScanRequestGuard();
  const pending = guard.begin();

  guard.invalidate();
  assert.equal(guard.isCurrent(pending), false);

  const fresh = guard.begin();
  assert.equal(guard.isCurrent(fresh), true);
  assert.equal(guard.isCurrent(pending), false);
});
