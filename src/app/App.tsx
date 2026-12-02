import { isTauri } from "@tauri-apps/api/core";
import { ChevronDown, Flower2, LogOut, Minus, PackageOpen, Plus, RotateCcw, Settings, Settings2, ShoppingBag, Sun, Moon, Monitor } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CashierAccountSection, SignIn } from "../features/auth/AuthPages";
import { BackupSection, DailyReportSection } from "../features/administration/AdministrationPage";
import { authApi, authError } from "../features/auth/api";
import type { Session } from "../features/auth/api";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { CheckoutPage } from "../features/checkout/CheckoutPage";
import { LicenseGate } from "../features/licensing/LicenseGate";

type Page = "checkout" | "inventory" | "settings";
type ThemeChoice = "system" | "light" | "dark";
const preferenceKey = "flowery.display-preferences";
const zoomStops = [0.8, 0.9, 1, 1.1, 1.2, 1.3];

function readPreferences(): { theme: ThemeChoice; zoom: number } {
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

export function App() {
  const [preferences, setPreferences] = useState(readPreferences);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = preferences.theme;
    root.style.setProperty("--app-zoom", String(preferences.zoom));
    try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch { /* Keep the current session usable. */ }
  }, [preferences]);

  return isTauri() ? <LicenseGate>{(renewLicense) => <Store renewLicense={renewLicense} preferences={preferences} onPreferencesChange={setPreferences} />}</LicenseGate> : (
    <>
      <Header />
      <main className="workspace narrow"><section className="section-card"><h1>Flowery</h1><p>افتح تطبيق Flowery على Windows لتسجيل الدخول وإدارة المحل.</p></section></main>
    </>
  );
}

function Store({ renewLicense, preferences, onPreferencesChange }: {
  renewLicense?: () => void;
  preferences: { theme: ThemeChoice; zoom: number };
  onPreferencesChange: (next: { theme: ThemeChoice; zoom: number }) => void;
}) {
  const [session, setSession] = useState<Session>();
  const [shopName, setShopName] = useState("Flowery");
  const [page, setPage] = useState<Page>("checkout");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [recoveryPath, setRecoveryPath] = useState("");
  const isOwner = session?.role === "owner";

  useEffect(() => {
    if (!session) { setShopName("Flowery"); return; }
    let active = true;
    authApi.getShopName(session.token).then(
      (name) => { if (active) setShopName(name.trim() || "Flowery"); },
      () => { if (active) setShopName("Flowery"); },
    );
    return () => { active = false; };
  }, [session]);

  async function logout() {
    if (!session || loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await authApi.logout(session.token);
      setSession(undefined);
    } catch (failure) {
      setLogoutError(authError(failure));
    } finally {
      setLoggingOut(false);
    }
  }

  return <>
    <Header session={session} shopName={shopName} page={page} onPageChange={setPage} onLogout={() => void logout()} loggingOut={loggingOut}
      preferences={preferences} onPreferencesChange={onPreferencesChange} />
    {logoutError && <p className="workspace message error" role="alert">{logoutError}</p>}
    {recoveryPath && <div className="workspace narrow"><p className="message success" role="status">تمت الاستعادة. النسخة قبل الاستعادة في <bdi>{recoveryPath}</bdi>. سجل الدخول مرة تانية.</p></div>}
    {!session ? <SignIn onLogin={(next) => {
      setPage("checkout");
      setRecoveryPath("");
      setSession(next);
    }} /> : <>
      <div hidden={page !== "checkout"}><CheckoutPage token={session.token} isOwner={isOwner} active={page === "checkout"} onNavigateInventory={() => setPage("inventory")} /></div>
      {page === "inventory" && <CatalogPage token={session.token} isOwner={isOwner} />}
      {page === "settings" && isOwner && <StoreSettings token={session.token} shopName={shopName} onShopNameChange={setShopName} renewLicense={renewLicense} onRestore={(path) => {
        setRecoveryPath(path);
        setSession(undefined);
      }} />}
    </>}
  </>;
}

function StoreSettings({ token, shopName, onShopNameChange, renewLicense, onRestore }: {
  token: string;
  shopName: string;
  onShopNameChange: (name: string) => void;
  renewLicense?: () => void;
  onRestore: (recoveryPath: string) => void;
}) {
  return (
    <main className="workspace settings-workspace">
      <section className="page-heading"><div><p className="eyebrow">إدارة المحل</p><h1>الإعدادات</h1><p>تخصيص هوية المحل والتقارير والحسابات والنسخ الاحتياطي</p></div></section>
      <StoreIdentitySetting token={token} value={shopName} onChange={onShopNameChange} />
      <SettingsDisclosure title="ملخص المبيعات"><DailyReportSection token={token} /></SettingsDisclosure>
      <SettingsDisclosure title="حسابات الكاشير"><CashierAccountSection token={token} /></SettingsDisclosure>
      <SettingsDisclosure title="النسخ الاحتياطي والاستعادة"><BackupSection token={token} onRestore={onRestore} /></SettingsDisclosure>
      {renewLicense && <SettingsDisclosure title="الرخصة"><p className="muted">جدد رخصة التشغيل المحلية باستخدام رمز التفعيل الجديد الخاص بهذا الجهاز.</p><div className="action-row"><button className="button secondary" type="button" onClick={renewLicense}>تجديد رخصة Flowery</button></div></SettingsDisclosure>}
    </main>
  );
}

function StoreIdentitySetting({ token, value, onChange }: { token: string; value: string; onChange: (name: string) => void }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setNotice("");
    setError("");
    try {
      const saved = await authApi.setShopName(token, String(data.get("shopName") ?? ""));
      onChange(saved);
      setNotice("تم حفظ اسم المحل.");
    } catch (failure) { setError(authError(failure)); }
    finally { setPending(false); }
  }
  return <section className="section-card identity-settings">
    <h2>هوية المحل</h2>
    <p className="muted">الاسم ده بيظهر في الشريط العلوي وبيتحفظ مع بيانات المحل.</p>
    <form className="stack-form" onSubmit={save}>
      <label htmlFor="shop-name-setting">اسم المحل<input key={value} id="shop-name-setting" name="shopName" defaultValue={value} maxLength={80} autoComplete="organization" /></label>
      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}
      <button className="button primary" type="submit" disabled={pending}>{pending ? "جاري الحفظ…" : "حفظ الاسم"}</button>
    </form>
  </section>;
}

function SettingsDisclosure({ title, children }: { title: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  return <details className="section-card settings-disclosure" name="store-settings" onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
    <summary>{title}<ChevronDown size={18} aria-hidden="true" /></summary>
    <div className="settings-content">{opened && children}</div>
  </details>;
}

function Header({ session, shopName = "", page, onPageChange, onLogout, loggingOut = false, preferences, onPreferencesChange }: {
  session?: Session;
  shopName?: string;
  page?: Page;
  onPageChange?: (page: Page) => void;
  onLogout?: () => void;
  loggingOut?: boolean;
  preferences?: { theme: ThemeChoice; zoom: number };
  onPreferencesChange?: (next: { theme: ThemeChoice; zoom: number }) => void;
}) {
  const canDisplay = preferences !== undefined && onPreferencesChange !== undefined;
  return (
    <header className="app-header">
      <div className="app-header-content">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true"><Flower2 size={25} strokeWidth={1.8} /></span>
          <span className="brand-copy"><span className="brand-name" lang="en" dir="ltr">Flowery</span>
            {session && <strong className="shop-name" title={shopName}>{shopName || "Flowery"}</strong>}
          </span>
        </div>
        {session && <nav className="navigation" aria-label="أقسام المحل">
          <button className="nav-item" type="button" aria-current={page === "checkout" ? "page" : undefined} onClick={() => onPageChange?.("checkout")}><ShoppingBag size={17} aria-hidden="true" /> البيع</button>
          <button className="nav-item" type="button" aria-current={page === "inventory" ? "page" : undefined} onClick={() => onPageChange?.("inventory")}><PackageOpen size={17} aria-hidden="true" /> المخزون</button>
          {session.role === "owner" && <button className="nav-item" type="button" aria-current={page === "settings" ? "page" : undefined} onClick={() => onPageChange?.("settings")}><Settings size={17} aria-hidden="true" /> الإعدادات</button>}
        </nav>}
        <div className="header-tools">
          {canDisplay && <DisplayControls value={preferences} onChange={onPreferencesChange} />}
          {session && <div className={`identity-pill ${session.role === "owner" ? "is-owner" : "is-cashier"}`} title={`${session.username} · ${session.role === "owner" ? "صاحب المحل" : "كاشير"}`}>
            <span className="identity-avatar" aria-hidden="true">{session.username.slice(0, 1).toLocaleUpperCase()}</span>
            <span className="identity-copy"><strong>{session.username}</strong><small>{session.role === "owner" ? "صاحب المحل" : "كاشير"}</small></span>
          </div>}
          {session && <button className="logout-button" type="button" onClick={onLogout} disabled={loggingOut} title="تسجيل الخروج" aria-label="تسجيل الخروج"><LogOut size={17} aria-hidden="true" /></button>}
        </div>
      </div>
    </header>
  );
}

function DisplayControls({ value, onChange }: { value: { theme: ThemeChoice; zoom: number }; onChange: (next: { theme: ThemeChoice; zoom: number }) => void }) {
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
  return <details ref={rootRef} className="display-settings">
    <summary aria-label="إعدادات العرض" title="إعدادات العرض"><Settings2 size={19} aria-hidden="true" /></summary>
    <div className="display-settings-panel" aria-label="إعدادات العرض">
      <div className="display-setting-row">
        <label htmlFor="display-theme">المظهر</label>
        <span className="theme-choice"><span className="theme-icon" aria-hidden="true">{value.theme === "light" ? <Sun size={15} /> : value.theme === "dark" ? <Moon size={15} /> : <Monitor size={15} />}</span>
          <select id="display-theme" value={value.theme} onChange={(event) => onChange({ ...value, theme: event.target.value as ThemeChoice })} aria-label="المظهر">
            <option value="system">النظام</option><option value="light">فاتح</option><option value="dark">داكن</option>
          </select></span>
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
  </details>;
}
