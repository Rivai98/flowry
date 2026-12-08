import { Search } from "lucide-react";
import type { KeyboardEvent, RefObject } from "react";
import type { ScanTerminator } from "./scannerCore";

export interface ScannerInputProps {
  inputId: string;
  inputName?: string;
  placeholder?: string;
  containerClassName: string;
  searchClassName: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  query: string;
  terminator: ScanTerminator;
  onQueryChange: (value: string) => void;
  onTerminatorChange: (value: ScanTerminator) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * Shared search and keyboard-wedge barcode scanner input with Enter/Tab terminator selector.
 */
export function ScannerInput({
  inputId,
  inputName,
  placeholder = "ابحث بالاسم أو امسح الكود",
  containerClassName,
  searchClassName,
  inputRef,
  query,
  terminator,
  onQueryChange,
  onTerminatorChange,
  onKeyDown,
}: ScannerInputProps) {
  return (
    <div className={containerClassName}>
      <search className={searchClassName}>
        <Search size={18} aria-hidden="true" />
        <label htmlFor={inputId} className="visually-hidden">{placeholder}</label>
        <input
          ref={inputRef}
          id={inputId}
          name={inputName}
          type="search"
          maxLength={120}
          placeholder={placeholder}
          autoComplete="off"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </search>
      <label className="scan-terminator">
        نهاية المسح
        <select
          aria-label="إنهاء المسح بزر"
          value={terminator}
          onChange={(event) => onTerminatorChange(event.target.value as ScanTerminator)}
        >
          <option value="Enter">Enter</option>
          <option value="Tab">Tab</option>
        </select>
      </label>
    </div>
  );
}
