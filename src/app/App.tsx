import { isTauri } from "@tauri-apps/api/core";
import { ChevronDown, Flower2, LogOut, PackageOpen, Settings, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { CashierAccountSection, SignIn } from "../features/auth/AuthPages";
import { BackupSection, DailyReportSection } from "../features/administration/AdministrationPage";
import { authApi, authError } from "../features/auth/api";
import type { Session } from "../features/auth/api";
import { CatalogPage } from "../features/catalog/CatalogPage";
import { CheckoutPage } from "../features/checkout/CheckoutPage";
import { LicenseGate } from "../features/licensing/LicenseGate";

type Page = "checkout" | "inventory" | "settings";

export function App() {
  return isTauri() ? <LicenseGate>{(renewLicense) => <Store renewLicense={renewLicense} />}</LicenseGate> : (
    <>
      <Header />
      <main className="workspace narrow">
        <section className="section-card">
          <h1>Flowery</h1>
          <p>افتح تطبيق Flowery على Windows لتسجيل الدخول وإدارة المحل.</p>
        </section>
      </main>
    </>
  );
}

function Store({ renewLicense }: { renewLicense?: () => void }) {
  const [session, setSession] = useState<Session>();
  const [page, setPage] = useState<Page>("checkout");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [recoveryPath, setRecoveryPath] = useState("");
  const isOwner = session?.role === "owner";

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
    <Header>
      {session && <nav className="navigation" aria-label="أقسام المحل">
        <button className="nav-item" type="button" aria-current={page === "checkout" ? "page" : undefined} onClick={() => setPage("checkout")}>
          <ShoppingBag size={19} aria-hidden="true" /> البيع
        </button>
        <button className="nav-item" type="button" aria-current={page === "inventory" ? "page" : undefined} onClick={() => setPage("inventory")}>
          <PackageOpen size={19} aria-hidden="true" /> المخزون
        </button>
        {isOwner && <button className="nav-item" type="button" aria-current={page === "settings" ? "page" : undefined}
          onClick={() => setPage("settings")}>
          <Settings size={19} aria-hidden="true" /> الإعدادات
        </button>}
        <button className="nav-item" type="button" onClick={() => void logout()} disabled={loggingOut}>
          <LogOut size={19} aria-hidden="true" /> خروج
        </button>
      </nav>}
    </Header>
    {logoutError && <p className="workspace message error" role="alert">{logoutError}</p>}
    {recoveryPath && <div className="workspace narrow">
      <p className="message success" role="status">تمت الاستعادة. النسخة قبل الاستعادة في <bdi>{recoveryPath}</bdi>. سجل الدخول مرة تانية.</p>
    </div>}
    {!session ? <SignIn onLogin={(next) => {
      setPage("checkout");
      setRecoveryPath("");
      setSession(next);
    }} /> : <>
      <div hidden={page !== "checkout"}>
        <CheckoutPage token={session.token} isOwner={isOwner} active={page === "checkout"} />
      </div>
      {page === "inventory" && <CatalogPage token={session.token} isOwner={isOwner} />}
      {page === "settings" && isOwner &&
        <StoreSettings token={session.token} renewLicense={renewLicense} onRestore={(path) => {
          setRecoveryPath(path);
          setSession(undefined);
        }} />}
    </>}
  </>;
}

function StoreSettings({ token, renewLicense, onRestore }: {
  token: string;
  renewLicense?: () => void;
  onRestore: (recoveryPath: string) => void;
}) {
  return (
    <main className="workspace settings-workspace">
      <section className="page-heading"><h1>الإعدادات</h1></section>
      <SettingsDisclosure title="ملخص المبيعات"><DailyReportSection token={token} /></SettingsDisclosure>
      <SettingsDisclosure title="حسابات الكاشير"><CashierAccountSection token={token} /></SettingsDisclosure>
      <SettingsDisclosure title="النسخ الاحتياطي والاستعادة"><BackupSection token={token} onRestore={onRestore} /></SettingsDisclosure>
      {renewLicense && <SettingsDisclosure title="الرخصة">
        <button className="button secondary" type="button" onClick={renewLicense}>تجديد رخصة Flowery</button>
      </SettingsDisclosure>}
    </main>
  );
}

function SettingsDisclosure({ title, children }: { title: string; children: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  return <details className="section-card settings-disclosure" name="store-settings"
    onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
    <summary>{title}<ChevronDown size={18} aria-hidden="true" /></summary>
    <div className="settings-content">{opened && children}</div>
  </details>;
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="app-header">
        <div className="app-header-content">
          <div className="brand">
            <span className="brand-icon" aria-hidden="true"><Flower2 size={24} /></span>
            <span className="brand-name" lang="en" dir="ltr">Flowery</span>
          </div>
          {children}
        </div>
    </header>
  );
}
