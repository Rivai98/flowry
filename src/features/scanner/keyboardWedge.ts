import type { KeyboardEvent, KeyboardEventHandler } from "react";

export type ScanTerminator = "Enter" | "Tab";
export const MAX_SCAN_CODE_LENGTH = 64;

export type ScanInputDecision =
  | { type: "submit"; code: string }
  | { type: "invalid"; reason: "empty" | "tooLong" | "controlCharacter" };

export function prepareScanCode(value: string): ScanInputDecision {
  const code = value.trim();
  if (!code) return { type: "invalid", reason: "empty" };
  if (code.length > MAX_SCAN_CODE_LENGTH) return { type: "invalid", reason: "tooLong" };
  if (/[\u0000-\u001f\u007f-\u009f]/u.test(code)) return { type: "invalid", reason: "controlCharacter" };
  return { type: "submit", code };
}

export function handleScanKeyDown(
  event: Pick<KeyboardEvent<HTMLInputElement>, "key" | "repeat" | "nativeEvent" | "preventDefault">,
  value: string,
  terminator: ScanTerminator,
  onScan: (code: string) => void,
  onInvalid?: (reason: "empty" | "tooLong" | "controlCharacter") => void,
): void {
  if (event.repeat || event.nativeEvent.isComposing || event.key !== terminator) return;
  const decision = prepareScanCode(value);
  if (decision.type === "invalid") {
    if (decision.reason !== "empty") {
      event.preventDefault();
      onInvalid?.(decision.reason);
    }
    return;
  }
  event.preventDefault();
  onScan(decision.code);
}

export function scanKeyDownHandler(
  value: string,
  terminator: ScanTerminator,
  onScan: (code: string) => void,
  onInvalid?: (reason: "empty" | "tooLong" | "controlCharacter") => void,
): KeyboardEventHandler<HTMLInputElement> {
  return (event) => handleScanKeyDown(event, value, terminator, onScan, onInvalid);
}
