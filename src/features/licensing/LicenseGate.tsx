import { invoke } from "@tauri-apps/api/core";
import { Flower2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import "./license.css";

const issueText = {
  trust_unavailable: "نسخة التطبيق تحتاج مفتاح التحقق من الرخصة. تواصل مع الدعم.",
  device_unavailable: "تعذّر تحديد معرّف الجهاز. تواصل مع الدعم.",
  clock_unavailable: "تعذّرت قراءة ساعة الجهاز. راجع إعدادات التاريخ والوقت.",
  missing: "أرسل معرّف الجهاز للدعم، ثم ألصق رمز التفعيل الذي تستلمه.",
  invalid: "رمز التفعيل غير صالح لبرنامج Flowery.",
  wrong_device: "الرخصة مرتبطة بجهاز مختلف.",
  not_yet_valid: "الرخصة لم تبدأ بعد. راجع تاريخ الجهاز ووقته.",
  expired: "انتهت رخصة Flowery. اطلب رمز تجديد وأدخله هنا.",
  storage_unavailable: "تعذّر الوصول إلى ملف الرخصة. تحقق من صلاحيات التطبيق.",
};

type ActivationIssue = keyof typeof issueText;
type LicenseStatus = {
  active: boolean;
  deviceId: string | null;
  expiresAt: number | null;
  issue: ActivationIssue | null;
};

export function LicenseGate({ children }: { children: (renewLicense?: () => void) => ReactNode }) {
  const [status, setStatus] = useState<LicenseStatus>();
  const [statusFailed, setStatusFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [replacing, setReplacing] = useState(false);
  const expiresAt = status?.expiresAt;

  useEffect(() => {
    let stopped = false;
    async function checkStatus() {
      try {
        const next = await invoke<LicenseStatus>("license_status");
        if (!stopped) {
          setStatus(next);
          setStatusFailed(false);
        }
      } catch {
        if (!stopped) setStatusFailed(true);
      }
    }

    void checkStatus();
    const interval = expiresAt ? window.setInterval(checkStatus, 30_000) : undefined;
    return () => {
      stopped = true;
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [expiresAt, retry]);

  if (statusFailed) {
    return (
      <main className="license-shell">
        <section className="license-card" aria-labelledby="license-heading">
          <h1 id="license-heading">تفعيل Flowery</h1>
          <p role="alert">تعذّر التحقق من حالة الرخصة.</p>
          <button className="button secondary" type="button" onClick={() => setRetry((count) => count + 1)}>
            إعادة المحاولة
          </button>
        </section>
      </main>
    );
  }
  if (!status) return <p className="license-loading" role="status">جارٍ التحقق من الرخصة…</p>;
  if (status.active) {
    if (!status.expiresAt) return children();
    return (
      <>
        <div hidden={replacing}>{children(() => setReplacing(true))}</div>
        {replacing && (
          <ActivationForm
            status={status}
            onCancel={() => setReplacing(false)}
            onActivated={(next) => {
              setStatus(next);
              setReplacing(false);
            }}
          />
        )}
      </>
    );
  }
  return (
    <ActivationForm
      status={status}
      onActivated={(next) => {
        setStatus(next);
        setReplacing(false);
      }}
    />
  );
}

function ActivationForm({ status, onActivated, onCancel }: {
  status: LicenseStatus;
  onActivated: (status: LicenseStatus) => void;
  onCancel?: () => void;
}) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<ActivationIssue | null>(null);
  const canActivate = status.deviceId !== null && status.issue !== "trust_unavailable";
  const title = onCancel ? "تجديد رخصة Flowery" : "تفعيل Flowery";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canActivate) return;
    const trimmedToken = token.trim();
    if (!trimmedToken || trimmedToken.length > 1024) {
      setIssue("invalid");
      return;
    }
    setBusy(true);
    setIssue(null);
    try {
      onActivated(await invoke<LicenseStatus>("activate_license", { token: trimmedToken }));
    } catch (error) {
      setIssue(
        typeof error === "string" && Object.hasOwn(issueText, error)
          ? (error as ActivationIssue)
          : "storage_unavailable",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="license-shell">
      <section className="license-card" aria-labelledby="license-heading">
        <div className="license-brand">
          <span className="license-brand-mark" aria-hidden="true"><Flower2 size={24} strokeWidth={1.8} /></span>
          <div>
            <h1 id="license-heading">{title}</h1>
            <p lang="en" dir="ltr">Flowery</p>
          </div>
        </div>
        {status.issue ? <p>{issueText[status.issue]}</p> : null}
        {onCancel ? <p>ألصق رمز التجديد الصادر لهذا الجهاز.</p> : null}
        {status.deviceId ? (
          <div className="license-field">
            <label htmlFor="license-device">معرّف الجهاز</label>
            <input id="license-device" dir="ltr" readOnly value={status.deviceId} />
          </div>
        ) : null}
        {canActivate ? (
          <form className="license-form" method="post" onSubmit={submit}>
            <div className="license-field">
              <label htmlFor="license-token">رمز التفعيل (مطلوب)</label>
              <textarea
                id="license-token"
                name="token"
                dir="ltr"
                rows={4}
                maxLength={1024}
                required
                spellCheck={false}
                autoComplete="off"
                value={token}
                readOnly={busy}
                aria-invalid={issue !== null}
                aria-describedby={issue ? "license-error" : undefined}
                onChange={(event) => {
                  setToken(event.target.value);
                  setIssue(null);
                }}
              />
            </div>
            {issue ? <p id="license-error" className="license-error" role="alert">{issueText[issue]}</p> : null}
            <div className="license-actions">
              <button className="button primary" type="submit" disabled={busy}>
                {busy ? "جارٍ التفعيل…" : onCancel ? "حفظ التجديد" : "تفعيل الرخصة"}
              </button>
              {onCancel ? (
                <button className="button secondary" type="button" disabled={busy} onClick={onCancel}>
                  الرجوع للمحل
                </button>
              ) : null}
            </div>
          </form>
        ) : null}
      </section>
    </main>
  );
}
