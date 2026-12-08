import assert from "node:assert/strict";
import test from "node:test";
import {
  clearMatchingCode,
  extractScanCode,
  isCurrentScan,
} from "../src/shared/scanner/scannerCore.ts";
import {
  INVALID_RECEIPT_QUERY_ERROR,
  completeReceiptLookup,
  createInitialReceiptState,
  failInvalidReceiptQuery,
  failReceiptLookup,
  isCurrentReceiptRequest,
  parseReceiptQuery,
  startReceiptLookup,
} from "../src/features/checkout/receiptLookup.ts";

test("extractScanCode handles Enter/Tab terminators and guards", () => {
  const base = { active: true, disabled: false, repeat: false, isComposing: false };
  assert.equal(extractScanCode("  123456  ", "Enter", "Enter", base), "123456");
  assert.equal(extractScanCode("123456", "Tab", "Tab", base), "123456");
  assert.equal(extractScanCode("123456", "Tab", "Enter", base), null);
  assert.equal(extractScanCode("   ", "Enter", "Enter", base), null);
  assert.equal(extractScanCode("a".repeat(65), "Enter", "Enter", base), null);
  assert.equal(extractScanCode("123456", "Enter", "Enter", { ...base, repeat: true }), null);
  assert.equal(extractScanCode("123456", "Enter", "Enter", { ...base, isComposing: true }), null);
  assert.equal(extractScanCode("123456", "Enter", "Enter", { ...base, active: false }), null);
  assert.equal(extractScanCode("123456", "Enter", "Enter", { ...base, disabled: true }), null);
});

test("isCurrentScan and clearMatchingCode enforce generation and token guards", () => {
  assert.equal(isCurrentScan({ active: true, token: "t1", generation: 2 }, "t1", 2), true);
  assert.equal(isCurrentScan({ active: false, token: "t1", generation: 2 }, "t1", 2), false);
  assert.equal(isCurrentScan({ active: true, token: "t2", generation: 2 }, "t1", 2), false);
  assert.equal(isCurrentScan({ active: true, token: "t1", generation: 3 }, "t1", 2), false);

  assert.equal(clearMatchingCode("  123456 ", "123456"), "");
  assert.equal(clearMatchingCode("1234567", "123456"), "1234567");
});

test("parseReceiptQuery parses valid FL-prefixed and numeric IDs", () => {
  assert.equal(parseReceiptQuery("1"), 1);
  assert.equal(parseReceiptQuery("FL-00000001"), 1);
  assert.equal(parseReceiptQuery(" fl-0042 "), 42);
  assert.equal(parseReceiptQuery("0"), null);
  assert.equal(parseReceiptQuery("-5"), null);
  assert.equal(parseReceiptQuery("abc"), null);
  assert.equal(parseReceiptQuery(""), null);
});

test("receipt lookup clears stale receipt on pending, invalid query, failure, and reopen", () => {
  const sampleReceipt = { saleId: 1, reference: "FL-00000001" };

  // Reopen via header button starts with null; reopen via lastSale starts with lastSale
  assert.deepEqual(createInitialReceiptState(null), { receipt: null, pending: false, error: "" });
  assert.deepEqual(createInitialReceiptState(sampleReceipt), { receipt: sampleReceipt, pending: false, error: "" });

  // Starting a lookup clears any prior receipt while pending
  const pendingState = startReceiptLookup<typeof sampleReceipt>();
  assert.equal(pendingState.receipt, null);
  assert.equal(pendingState.pending, true);
  assert.equal(pendingState.error, "");

  // Invalid search clears any prior receipt
  const invalidState = failInvalidReceiptQuery<typeof sampleReceipt>();
  assert.equal(invalidState.receipt, null);
  assert.equal(invalidState.pending, false);
  assert.equal(invalidState.error, INVALID_RECEIPT_QUERY_ERROR);

  // Rejected search clears any prior receipt
  const rejectedState = failReceiptLookup<typeof sampleReceipt>("الإيصال ده مش موجود.");
  assert.equal(rejectedState.receipt, null);
  assert.equal(rejectedState.pending, false);
  assert.equal(rejectedState.error, "الإيصال ده مش موجود.");

  // Successful lookup sets receipt
  const foundState = completeReceiptLookup(sampleReceipt);
  assert.deepEqual(foundState, { receipt: sampleReceipt, pending: false, error: "" });

  // Session/request guard rejects stale responses after token or generation change
  assert.equal(isCurrentReceiptRequest("tok-1", 1, "tok-1", 1), true);
  assert.equal(isCurrentReceiptRequest("tok-2", 1, "tok-1", 1), false);
  assert.equal(isCurrentReceiptRequest("tok-1", 2, "tok-1", 1), false);
});
