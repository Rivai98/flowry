import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney } from "../../shared/format";
import { authError } from "../auth/api";

type DailyReport = { localDate: string; grossMinor: number; refundMinor: number; netMinor: number };
type RestoreReceipt = { recoveryPath: string };

const filters = [{ name: "Flowery SQLite", extensions: ["sqlite3"] }];

function today() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function operationError(failure: unknown) {
  if (failure && typeof failure === "object" && "auth" in failure) {
    return authError(failure.auth);
  }
  switch (failure) {
    case "invalid_date": return "اختار تاريخ صحيح.";
    case "invalid_path": return "اختار مكان صالح للملف.";
    case "destination_exists": return "فيه ملف بنفس الاسم. اختار اسم مختلف.";
    case "confirmation_required": return "أكد الاستعادة قبل تنفيذها.";
    case "invalid_backup": return "الملف غير صالح للاستعادة في النسخة دي من Flowery.";
    case "license_required": return "تفعيل Flowery مطلوب.";
    default: return "تعذّر تنفيذ العملية. راجع الملف والصلاحيات وحاول مرة تانية.";
  }
}

export function DailyReportSection({ token }: { token: string }) {
  const [selected, setSelected] = useState(today);
  const [run, setRun] = useState(() => ({ date: selected }));
  const [report, setReport] = useState<DailyReport>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    invoke<DailyReport>("reports_daily", { token, localDate: run.date }).then(
      (result) => { if (current) setReport(result); },
      (failure: unknown) => { if (current) setError(operationError(failure)); },
    );
    return () => { current = false; };
  }, [run, token]);

  return (
    <section>
      <form className="stack-form" aria-label="تقرير المبيعات اليومي" onSubmit={(event) => {
        event.preventDefault();
        setReport(undefined);
        setError("");
        setRun({ date: selected });
      }}>
        <label>تاريخ التقرير<input name="reportDate" type="date" required dir="ltr"
          value={selected} onChange={(event) => setSelected(event.target.value)} /></label>
        <button className="button primary" type="submit">عرض التقرير</button>
      </form>
      {error ? <p className="message error" role="alert">{error}</p> : report ? (
        <dl className="metrics" aria-live="polite">
          <div className="metric"><dt>إجمالي المبيعات</dt><dd>{formatMoney(report.grossMinor)}</dd></div>
          <div className="metric"><dt>المرتجعات</dt><dd>{formatMoney(report.refundMinor)}</dd></div>
          <div className="metric"><dt>صافي المبيعات</dt><dd>{formatMoney(report.netMinor)}</dd></div>
        </dl>
      ) : <p className="muted" role="status">جاري تحميل التقرير…</p>}
    </section>
  );
}

export function BackupSection({ token, onRestore }: { token: string; onRestore: (recoveryPath: string) => void }) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [exported, setExported] = useState("");
  const [source, setSource] = useState("");

  async function run(operation: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setExported("");
    try {
      await operation();
    } catch (failure) {
      setError(operationError(failure));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function createBackup() {
    void run(async () => {
      const path = await save({ defaultPath: `Flowery-${today()}.sqlite3`, filters });
      if (path) setExported(await invoke<string>("backup_create", { token, path }));
    });
  }

  function selectBackup() {
    void run(async () => {
      const picked = await open({ multiple: false, directory: false, filters });
      if (typeof picked === "string") setSource(picked);
    });
  }

  function restoreBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmed = new FormData(event.currentTarget).has("confirm");
    void run(async () => {
      const restored = await invoke<RestoreReceipt>("backup_restore", { token, path: source, confirmed });
      onRestore(restored.recoveryPath);
    });
  }

  return (
    <section>
      <div className="action-row">
        <button className="button primary" type="button" disabled={pending} onClick={createBackup}>حفظ نسخة احتياطية</button>
        <button className="button secondary" type="button" disabled={pending} onClick={selectBackup}>اختيار نسخة للاستعادة</button>
      </div>
      {exported && <p className="message success" role="status">تم حفظ النسخة في <bdi>{exported}</bdi></p>}
      {source && (
        <form className="stack-form" aria-label="استعادة نسخة احتياطية" key={source} onSubmit={restoreBackup}>
          <p>النسخة المختارة <bdi>{source}</bdi></p>
          <label className="confirm-checkbox"><input type="checkbox" name="confirm" required />
            أوافق على استبدال بيانات المحل بالنسخة المختارة.
          </label>
          <div className="action-row">
            <button className="button primary" type="submit" disabled={pending}>استعادة البيانات</button>
            <button className="button secondary" type="button" disabled={pending} onClick={() => setSource("")}>إلغاء</button>
          </div>
        </form>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
      {pending && <p className="muted" role="status">العملية قيد التنفيذ…</p>}
    </section>
  );
}
