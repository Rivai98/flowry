import { isTauri } from "@tauri-apps/api/core";
import { Flower2, LogOut, PackageOpen, Settings, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { SignIn } from "../features/auth/AuthPages";
import { authApi, authError } from "../features/auth/api";
import type { Session } from "../features/auth/api";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { CheckoutPage } from "../features/checkout/CheckoutPage";
import { LicenseGate } from "../features/licensing/LicenseGate";
import { DisplayControls, useDisplayPreferences } from "../features/settings/DisplayPreferences";
import type { DisplayPreferences } from "../features/settings/DisplayPreferences";
import { StoreSettings } from "../features/settings/StoreSettings";

type Page = "checkout" | "inventory" | "settings";

export function App() {
  const [preferences, setPreferences] = useDisplayPreferences();

  return isTauri() ? <LicenseGate>{(renewLicense) => <Store renewLicense={renewLicense} preferences={preferences} onPreferencesChange={setPreferences} />}</LicenseGate> : (
    <>
      <Header />
      <main className="workspace narrow"><section className="section-card"><h1>Flowery</h1><p>افتح تطبيق Flowery على Windows لتسجيل الدخول وإدارة المحل.</p></section></main>
    </>
  );
}

function Store({ renewLicense, preferences, onPreferencesChange }: {
  renewLicense?: () => void;
  preferences: DisplayPreferences;
  onPreferencesChange: (next: DisplayPreferences) => void;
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

function Header({ session, shopName = "", page, onPageChange, onLogout, loggingOut = false, preferences, onPreferencesChange }: {
  session?: Session;
  shopName?: string;
  page?: Page;
  onPageChange?: (page: Page) => void;
  onLogout?: () => void;
  loggingOut?: boolean;
  preferences?: DisplayPreferences;
  onPreferencesChange?: (next: DisplayPreferences) => void;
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
