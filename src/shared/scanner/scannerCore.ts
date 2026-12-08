export type ScanTerminator = "Enter" | "Tab";

export interface ScanGuardState {
  active: boolean;
  token: string;
  generation: number;
}

export interface ScanKeyOptions {
  active: boolean;
  disabled: boolean;
  repeat: boolean;
  isComposing: boolean;
}

/**
 * Validates keyboard-wedge scan input and returns the trimmed barcode/SKU if ready to resolve.
 */
export function extractScanCode(
  query: string,
  key: string,
  terminator: ScanTerminator,
  options: ScanKeyOptions,
): string | null {
  if (!options.active || options.disabled || options.repeat || options.isComposing || key !== terminator) {
    return null;
  }
  const code = query.trim();
  if (!code || code.length > 64) {
    return null;
  }
  return code;
}

/**
 * Ensures an in-flight scan resolution still belongs to the active view, session token, and generation.
 */
export function isCurrentScan(
  state: ScanGuardState,
  capturedToken: string,
  capturedGeneration: number,
): boolean {
  return state.active && state.token === capturedToken && state.generation === capturedGeneration;
}

/**
 * Clears the input value only if it still matches the code handled by the scan.
 */
export function clearMatchingCode(current: string, code: string): string {
  return current.trim() === code ? "" : current;
}
