export interface ReceiptLookupState<T> {
  receipt: T | null;
  pending: boolean;
  error: string;
}

export const INVALID_RECEIPT_QUERY_ERROR = "رقم الإيصال غير صحيح. اكتب رقم مثل 1 أو FL-00000001.";

/**
 * Parses a numeric or FL-prefixed receipt reference into a positive safe integer sale ID.
 */
export function parseReceiptQuery(raw: string): number | null {
  const match = /^(?:FL-)?0*([1-9][0-9]*)$/i.exec(raw.trim());
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function createInitialReceiptState<T>(initialReceipt: T | null = null): ReceiptLookupState<T> {
  return {
    receipt: initialReceipt,
    pending: false,
    error: "",
  };
}

export function startReceiptLookup<T>(): ReceiptLookupState<T> {
  return {
    receipt: null,
    pending: true,
    error: "",
  };
}

export function failInvalidReceiptQuery<T>(): ReceiptLookupState<T> {
  return {
    receipt: null,
    pending: false,
    error: INVALID_RECEIPT_QUERY_ERROR,
  };
}

export function completeReceiptLookup<T>(receipt: T): ReceiptLookupState<T> {
  return {
    receipt,
    pending: false,
    error: "",
  };
}

export function failReceiptLookup<T>(error: string): ReceiptLookupState<T> {
  return {
    receipt: null,
    pending: false,
    error,
  };
}

/**
 * Ensures an in-flight receipt lookup or void response matches the current session token and generation.
 */
export function isCurrentReceiptRequest(
  currentToken: string,
  currentGeneration: number,
  capturedToken: string,
  capturedGeneration: number,
): boolean {
  return currentToken === capturedToken && currentGeneration === capturedGeneration;
}
