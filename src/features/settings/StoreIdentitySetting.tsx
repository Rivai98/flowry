import { useState } from "react";
import type { FormEvent } from "react";
import { authApi, authError } from "../auth/api";

/** Owner form for persisting the store's display name. */
export function StoreIdentitySetting({ token, value, onChange }: {
  token: string;
  value: string;
  onChange: (name: string) => void;
}) {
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
    } catch (failure) {
      setError(authError(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="section-card identity-settings">
      <h2>هوية المحل</h2>
      <p className="muted">الاسم ده بيظهر في الشريط العلوي وبيتحفظ مع بيانات المحل.</p>
      <form className="stack-form" onSubmit={save}>
        <label htmlFor="shop-name-setting">اسم المحل<input key={value} id="shop-name-setting" name="shopName" defaultValue={value} maxLength={80} autoComplete="organization" /></label>
        {error && <p className="message error" role="alert">{error}</p>}
        {notice && <p className="message success" role="status">{notice}</p>}
        <button className="button primary" type="submit" disabled={pending}>{pending ? "جاري الحفظ…" : "حفظ الاسم"}</button>
      </form>
    </section>
  );
}
