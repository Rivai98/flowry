import { Minus, Monitor, Moon, Plus, RotateCcw, Settings2, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type ThemeChoice = "system" | "light" | "dark";

export interface DisplayPreferences {
  theme: ThemeChoice;
  zoom: number;
}

const preferenceKey = "flowery.display-preferences";
const zoomStops = [0.8, 0.9, 1, 1.1, 1.2, 1.3];

function readPreferences(): DisplayPreferences {
  try {
    const stored = localStorage.getItem(preferenceKey);
    if (stored) {
      const value = JSON.parse(stored) as { theme?: ThemeChoice; zoom?: number };
      return {
        theme: value.theme === "light" || value.theme === "dark" ? value.theme : "system",
        zoom: zoomStops.includes(value.zoom ?? 1) ? value.zoom! : 1,
      };
    }
  } catch { /* Browser storage can be unavailable; defaults remain usable. */ }
  return { theme: "system", zoom: 1 };
}

/** Persist and apply theme and interface zoom preferences on the document root. */
export function useDisplayPreferences(): [DisplayPreferences, (next: DisplayPreferences) => void] {
  const [preferences, setPreferences] = useState(readPreferences);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = preferences.theme;
    root.style.setProperty("--app-zoom", String(preferences.zoom));
    try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch { /* Keep the current session usable. */ }
  }, [preferences]);
  return [preferences, setPreferences];
}

/** Header disclosure for theme mode and interface zoom adjustments. */
export function DisplayControls({ value, onChange }: {
  value: DisplayPreferences;
  onChange: (next: DisplayPreferences) => void;
}) {
  const rootRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.contains(event.target)) root.open = false;
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !root.open) return;
      root.open = false;
      root.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  function updateZoom(direction: -1 | 1) {
    const foundIndex = zoomStops.indexOf(value.zoom);
    const index = foundIndex < 0 ? 2 : foundIndex;
    const nextZoom = zoomStops[Math.max(0, Math.min(zoomStops.length - 1, index + direction))] ?? 1;
    onChange({ ...value, zoom: nextZoom });
  }

  return (
    <details ref={rootRef} className="display-settings">
      <summary aria-label="إعدادات العرض" title="إعدادات العرض"><Settings2 size={19} aria-hidden="true" /></summary>
      <div className="display-settings-panel" aria-label="إعدادات العرض">
        <div className="display-setting-row">
          <label htmlFor="display-theme">المظهر</label>
          <span className="theme-choice">
            <span className="theme-icon" aria-hidden="true">{value.theme === "light" ? <Sun size={15} /> : value.theme === "dark" ? <Moon size={15} /> : <Monitor size={15} />}</span>
            <select id="display-theme" value={value.theme} onChange={(event) => onChange({ ...value, theme: event.target.value as ThemeChoice })} aria-label="المظهر">
              <option value="system">النظام</option>
              <option value="light">فاتح</option>
              <option value="dark">داكن</option>
            </select>
          </span>
        </div>
        <div className="display-setting-row display-zoom-row">
          <span>حجم الواجهة</span>
          <div className="zoom-controls" role="group" aria-label="حجم الواجهة">
            <button type="button" onClick={() => updateZoom(-1)} disabled={value.zoom === zoomStops[0]} aria-label="تصغير الواجهة" title="تصغير"><Minus size={15} aria-hidden="true" /></button>
            <output aria-live="polite" aria-label="حجم الواجهة">{Math.round(value.zoom * 100)}%</output>
            <button type="button" onClick={() => updateZoom(1)} disabled={value.zoom === zoomStops[zoomStops.length - 1]} aria-label="تكبير الواجهة" title="تكبير"><Plus size={15} aria-hidden="true" /></button>
            <button type="button" onClick={() => onChange({ ...value, zoom: 1 })} disabled={value.zoom === 1} aria-label="إعادة حجم الواجهة إلى ١٠٠٪" title="إعادة الضبط"><RotateCcw size={14} aria-hidden="true" /></button>
          </div>
        </div>
      </div>
    </details>
  );
}
