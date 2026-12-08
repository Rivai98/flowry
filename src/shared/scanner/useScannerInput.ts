import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { catalogApi } from "../../features/catalog/api";
import type { ExactCodeResolution } from "../../features/catalog/api";
import { clearMatchingCode, extractScanCode, isCurrentScan } from "./scannerCore";
import type { ScanTerminator } from "./scannerCore";

export type { ScanTerminator };

export interface UseScannerInputOptions {
  token: string;
  active?: boolean;
  disabled?: boolean;
  canScan?: () => boolean;
  onScanStart?: (code: string) => void;
  onClearCode?: (code: string) => void;
  onResolved: (result: ExactCodeResolution, helpers: { code: string; clearHandledCode: () => void }) => void;
  onError: (failure: unknown) => void;
  resolveCode?: (token: string, code: string) => Promise<ExactCodeResolution>;
}

/**
 * Shared keyboard-wedge barcode scanner hook with Enter/Tab terminator handling,
 * generation-based race guards, and focus management.
 */
export function useScannerInput({
  token,
  active = true,
  disabled = false,
  canScan,
  onScanStart,
  onClearCode,
  onResolved,
  onError,
  resolveCode = catalogApi.resolveCode,
}: UseScannerInputOptions) {
  const [query, setQuery] = useState("");
  const [terminator, setTerminator] = useState<ScanTerminator>("Enter");
  const [pendingScans, setPendingScans] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const scanGeneration = useRef(0);
  const pendingScansRef = useRef(0);
  const activeRef = useRef(active);
  const tokenRef = useRef(token);
  activeRef.current = active;
  tokenRef.current = token;

  const callbacksRef = useRef({ canScan, onScanStart, onClearCode, onResolved, onError, resolveCode });
  callbacksRef.current = { canScan, onScanStart, onClearCode, onResolved, onError, resolveCode };

  const invalidateScans = useCallback(() => {
    scanGeneration.current += 1;
    pendingScansRef.current = 0;
    setPendingScans(0);
  }, []);

  const focusInput = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    pendingScansRef.current = 0;
    setPendingScans(0);
    if (!active) {
      return;
    }
    const generation = ++scanGeneration.current;
    return () => {
      if (scanGeneration.current === generation) {
        scanGeneration.current += 1;
        pendingScansRef.current = 0;
      }
    };
  }, [token, active]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    const {
      canScan: checkCanScan,
      onScanStart: notifyStart,
      onClearCode: notifyClear,
      onResolved: notifyResolved,
      onError: notifyError,
      resolveCode: runResolve,
    } = callbacksRef.current;

    const scanDisabled = disabled || (checkCanScan ? !checkCanScan() : false);
    const code = extractScanCode(query, event.key, terminator, {
      active: activeRef.current,
      disabled: scanDisabled,
      repeat: event.repeat,
      isComposing: event.nativeEvent.isComposing,
    });
    if (!code) return;

    event.preventDefault();
    notifyStart?.(code);

    const generation = scanGeneration.current;
    const scanToken = token;
    pendingScansRef.current += 1;
    setPendingScans(pendingScansRef.current);

    void runResolve(scanToken, code).then((result) => {
      if (!isCurrentScan(
        { active: activeRef.current, token: tokenRef.current, generation: scanGeneration.current },
        scanToken,
        generation,
      )) {
        return;
      }
      const clearHandledCode = () => {
        setQuery((current) => clearMatchingCode(current, code));
        notifyClear?.(code);
      };
      notifyResolved(result, { code, clearHandledCode });
    }).catch((failure: unknown) => {
      if (isCurrentScan(
        { active: activeRef.current, token: tokenRef.current, generation: scanGeneration.current },
        scanToken,
        generation,
      )) {
        notifyError(failure);
      }
    }).finally(() => {
      if (generation !== scanGeneration.current) return;
      pendingScansRef.current = Math.max(0, pendingScansRef.current - 1);
      setPendingScans(pendingScansRef.current);
    });
  }, [disabled, query, terminator, token]);

  return {
    query,
    setQuery,
    terminator,
    setTerminator,
    pendingScans,
    pendingScansRef,
    inputRef,
    focusInput,
    invalidateScans,
    handleKeyDown,
  };
}
