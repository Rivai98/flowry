import "@fontsource-variable/cairo";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { StrictMode, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import "./issuer.css";

const devicePattern = /^[a-f0-9]{64}$/;

function Issuer() {
  const [keyName, setKeyName] = useState<string>();
  const [device, setDevice] = useState("");
  const [duration, setDuration] = useState("30");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const tokenField = useRef<HTMLTextAreaElement>(null);

  async function chooseKey() {
    setBusy(true);
    setError("");
    try {
      const chosen = await invoke<string | null>("choose_signing_key");
      if (chosen) {
        setKeyName(chosen);
        setToken("");
        setCopyStatus("");
      }
    } catch {
      setError("تعذّرت قراءة المفتاح الخاص. اختر ملف المفتاح الذي أنشأته أداة Flowery.");
    } finally {
      setBusy(false);
    }
  }

  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !keyName) return;
    setError("");
    setToken("");
    setCopyStatus("");
    const deviceId = device.trim();
    const days = Number(duration);
    if (!devicePattern.test(deviceId) || !Number.isSafeInteger(days) || days < 1) {
      setError("أدخل معرّف الجهاز كما يظهر في Flowery ومدة إصدار بالأيام.");
      return;
    }
    setBusy(true);
    try {
      setToken(await invoke<string>("issue_token", { deviceId, days }));
    } catch {
      setError("تعذّر إصدار الرخصة. تحقق من المفتاح ومعرّف الجهاز والمدة.");
    } finally {
      setBusy(false);
    }
  }

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token);
      setCopyStatus("تم نسخ الرمز.");
    } catch {
      tokenField.current?.select();
      setCopyStatus("اضغط Ctrl+C لنسخ الرمز المحدد.");
    }
  }

  if (!isTauri()) return <main>افتح أداة الإصدار على Windows.</main>;

  return (
    <main>
      <header>
        <span lang="en" dir="ltr">Flowery Issuer</span>
        <h1>إصدار رخصة</h1>
      </header>
      <section className="key-row" aria-label="مفتاح التوقيع">
        <div>
          <strong>المفتاح الخاص</strong>
          <p role="status">{keyName ? <bdi>{keyName}</bdi> : "اختر ملف مفتاح Flowery."}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void chooseKey()}>اختيار المفتاح</button>
      </section>
      <form method="post" onSubmit={issue}>
        <label htmlFor="device">معرّف الجهاز</label>
        <input
          id="device"
          name="device"
          dir="ltr"
          required
          maxLength={64}
          spellCheck={false}
          autoComplete="off"
          value={device}
          onChange={(event) => setDevice(event.target.value)}
        />
        <label htmlFor="duration">مدة الصلاحية بالأيام</label>
        <input
          id="duration"
          name="duration"
          type="number"
          dir="ltr"
          required
          min={1}
          step={1}
          value={duration}
          onChange={(event) => setDuration(event.target.value)}
        />
        <button className="primary" type="submit" disabled={busy || !keyName}>إصدار الرخصة</button>
      </form>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {token ? (
        <section className="token">
          <label htmlFor="signed-token">رمز التفعيل</label>
          <textarea id="signed-token" ref={tokenField} dir="ltr" rows={4} readOnly value={token} />
          <button type="button" onClick={() => void copyToken()}>نسخ الرمز</button>
          <p role="status">{copyStatus}</p>
        </section>
      ) : null}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Issuer />
  </StrictMode>,
);
