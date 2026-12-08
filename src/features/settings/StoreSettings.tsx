import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { BackupSection, DailyReportSection } from "../administration/AdministrationPage";
import { CashierAccountSection } from "../auth/AuthPages";
import { StoreIdentitySetting } from "./StoreIdentitySetting";

/** Owner settings workspace delegating identity, reports, accounts, backup, and license renewal. */
export function StoreSettings({ token, shopName, onShopNameChange, renewLicense, onRestore }: {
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

function SettingsDisclosure({ title, children }: { title: string; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="section-card settings-disclosure" name="store-settings" onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary>{title}<ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="settings-content">{opened && children}</div>
    </details>
  );
}
