import { useMemo, useState } from "react";
import { formatMoney, moneyInMinorUnits, moneyPattern } from "../../shared/format";
import "./day-close.css";

export type DayClosePreviewData = {
  businessDate: string;
  openingFloatMinor: number;
  grossSalesMinor: number;
  refundsMinor: number;
  expectedCashMinor: number;
  authorName?: string;
};

export type DayCloseSubmission = {
  countedCashMinor: number;
  varianceMinor: number;
  reason: string;
};

export type DayClosePreviewProps = {
  preview: DayClosePreviewData;
  onSubmit?: (submission: DayCloseSubmission) => void;
  disabled?: boolean;
};

export const dayCloseFixture: DayClosePreviewData = {
  businessDate: "2026-12-03",
  openingFloatMinor: 50000,
  grossSalesMinor: 250000,
  refundsMinor: 35000,
  expectedCashMinor: 265000,
  authorName: "صاحب المحل",
};

export function DayClosePreview({ preview, onSubmit, disabled = false }: DayClosePreviewProps) {
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState<DayCloseSubmission | null>(null);
  const [attempted, setAttempted] = useState(false);

  const countedMinor = useMemo(() => {
    if (!counted.trim() || !new RegExp(`^${moneyPattern}$`).test(counted.trim())) return null;
    return moneyInMinorUnits(counted.trim());
  }, [counted]);
  const varianceMinor = countedMinor === null ? null : countedMinor - preview.expectedCashMinor;
  const needsReason = varianceMinor !== null && varianceMinor !== 0;
  const valid = countedMinor !== null && countedMinor >= 0 && (!needsReason || reason.trim().length > 0);

  function submit() {
    setAttempted(true);
    if (!valid || countedMinor === null || varianceMinor === null) return;
    const next = { countedCashMinor: countedMinor, varianceMinor, reason: reason.trim() };
    setSubmitted(next);
    onSubmit?.(next);
  }

  return (
    <main className="workspace day-close" dir="rtl">
      <header className="page-heading">
        <div>
          <p className="eyebrow">إقفال اليوم</p>
          <h1>مراجعة النقد وإغلاق يوم العمل</h1>
          <p>راجع الحركة، أدخل العد الفعلي، ثم سجّل سبب أي فرق.</p>
        </div>
        <span className="day-close-date"><bdi>{preview.businessDate}</bdi></span>
      </header>

      <section className="section-card day-close-card" aria-labelledby="day-close-summary-title">
        <div className="day-close-card-heading">
          <div><h2 id="day-close-summary-title">ملخص اليوم</h2><p className="muted">الأرقام المعروضة من معاينة الحقائق المحقونة.</p></div>
          <span className="day-close-provisional">سياسة مؤقتة</span>
        </div>
        <dl className="day-close-summary">
          <SummaryRow label="رصيد البداية" value={preview.openingFloatMinor} />
          <SummaryRow label="إجمالي المبيعات" value={preview.grossSalesMinor} />
          <SummaryRow label="المرتجعات" value={preview.refundsMinor} />
          <SummaryRow label="النقد المتوقع" value={preview.expectedCashMinor} emphasis />
        </dl>
      </section>

      <section className="section-card day-close-card" aria-labelledby="day-close-count-title">
        <h2 id="day-close-count-title">العد الفعلي</h2>
        <p className="muted">أدخل قيمة غير سالبة بالجنيه. الصفر مسموح للدرج الفارغ.</p>
        <form className="stack-form day-close-form" onSubmit={(event) => { event.preventDefault(); submit(); }} noValidate>
          <label htmlFor="day-close-count">النقد المعدود بالجنيه
            <input id="day-close-count" name="countedCash" type="text" inputMode="decimal" dir="ltr"
              value={counted} onChange={(event) => { setCounted(event.target.value); setSubmitted(null); }}
              placeholder="2600.00" pattern={moneyPattern} aria-describedby="day-close-count-help" disabled={disabled} />
          </label>
          <p id="day-close-count-help" className="day-close-hint">المتوقع في المثال {formatMoney(preview.expectedCashMinor)}</p>

          {countedMinor === null && attempted && <p className="message error" role="alert">أدخل مبلغًا صالحًا غير سالب.</p>}
          {varianceMinor !== null && <div className={`day-close-variance ${varianceMinor === 0 ? "is-balanced" : "is-different"}`} role="status">
            <span>الفرق</span><strong dir="ltr">{varianceMinor > 0 ? "+" : ""}{formatMoney(varianceMinor)}</strong>
          </div>}
          {needsReason && <label htmlFor="day-close-reason">سبب الفرق
            <textarea id="day-close-reason" name="reason" rows={3} maxLength={240} value={reason}
              onChange={(event) => setReason(event.target.value)} disabled={disabled} required />
          </label>}
          {needsReason && attempted && !reason.trim() && <p className="message error" role="alert">اكتب سببًا قبل تسجيل فرق النقد.</p>}
          <button className="button primary" type="submit" disabled={disabled || !valid}>تسجيل إغلاق اليوم</button>
        </form>
        {submitted && <p className="message success" role="status">تم تجهيز معاينة الإغلاق بقيمة {formatMoney(submitted.countedCashMinor)} وفرق {formatMoney(submitted.varianceMinor)}.</p>}
      </section>
    </main>
  );
}

function SummaryRow({ label, value, emphasis = false }: { label: string; value: number; emphasis?: boolean }) {
  return <div className={emphasis ? "is-emphasis" : undefined}><dt>{label}</dt><dd dir="ltr">{formatMoney(value)}</dd></div>;
}
