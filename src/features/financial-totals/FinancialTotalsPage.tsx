import { AlertCircle, Calendar, RefreshCw, RotateCcw, TrendingUp, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney } from "../../shared/format";
import {
  financialTotalsApi,
  financialTotalsError,
  isCanonicalDate,
  todayLocalDate,
} from "./api";
import type { DailyReport } from "./api";

type ReportState =
  | { status: "loading"; date: string }
  | { status: "ready"; report: DailyReport }
  | { status: "error"; date: string; message: string };

export function FinancialTotalsPage({ token }: { token: string }) {
  const initialDate = todayLocalDate();
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [query, setQuery] = useState(() => ({ date: initialDate, attempt: 0 }));
  const [state, setState] = useState<ReportState>(() => ({
    status: "loading",
    date: initialDate,
  }));
  const requestVersion = useRef(0);

  useEffect(() => {
    const trimmedDate = query.date.trim();
    if (!isCanonicalDate(trimmedDate)) {
      requestVersion.current += 1;
      setState({
        status: "error",
        date: trimmedDate,
        message: "اختار تاريخ صحيح.",
      });
      return;
    }

    const version = ++requestVersion.current;
    let active = true;
    setState({ status: "loading", date: trimmedDate });

    financialTotalsApi.daily(token, trimmedDate).then(
      (report) => {
        if (!active || version !== requestVersion.current) return;
        setState({ status: "ready", report });
      },
      (failure: unknown) => {
        if (!active || version !== requestVersion.current) return;
        setState({
          status: "error",
          date: trimmedDate,
          message: financialTotalsError(failure),
        });
      },
    );

    return () => {
      active = false;
    };
  }, [token, query]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = selectedDate.trim();
    if (!isCanonicalDate(trimmed)) {
      requestVersion.current += 1;
      setState({
        status: "error",
        date: trimmed,
        message: "اختار تاريخ صحيح.",
      });
      return;
    }
    setQuery((prev) => ({ date: trimmed, attempt: prev.attempt + 1 }));
  }

  function handleToday() {
    const currentToday = todayLocalDate();
    setSelectedDate(currentToday);
    setQuery((prev) => ({ date: currentToday, attempt: prev.attempt + 1 }));
  }

  function handleRetry() {
    const targetDate = isCanonicalDate(selectedDate.trim())
      ? selectedDate.trim()
      : query.date;
    setQuery((prev) => ({ date: targetDate, attempt: prev.attempt + 1 }));
  }

  const isLoading = state.status === "loading";
  const isEmpty =
    state.status === "ready" &&
    state.report.grossMinor === 0 &&
    state.report.refundMinor === 0 &&
    state.report.netMinor === 0;
  const isNegativeNet = state.status === "ready" && state.report.netMinor < 0;

  return (
    <main className="workspace" dir="rtl" aria-labelledby="financial-totals-title">
      <section className="page-heading">
        <div>
          <p className="eyebrow">التقارير المالية</p>
          <h1 id="financial-totals-title">الإجماليات المالية اليومية</h1>
          <p>مراجعة إجمالي المبيعات والمرتجعات وصافي المبيعات حسب تاريخ العمل</p>
        </div>
      </section>

      <section className="section-card">
        <form
          className="stack-form"
          aria-label="اختيار تاريخ التقرير المالي"
          onSubmit={handleSubmit}
          noValidate
        >
          <label>
            <span>تاريخ العمل</span>
            <input
              name="reportDate"
              type="date"
              required
              dir="ltr"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </label>
          <div className="action-row">
            <button className="button primary" type="submit" disabled={isLoading}>
              <Calendar size={16} aria-hidden="true" />
              <span>عرض التقرير</span>
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={handleToday}
              disabled={isLoading}
            >
              <span>تاريخ اليوم</span>
            </button>
          </div>
        </form>
      </section>

      <section className="section-card" aria-live="polite" aria-busy={isLoading}>
        {state.status === "loading" && (
          <p className="muted" role="status">
            جاري تحميل التقرير المالي ليوم{" "}
            <bdi dir="ltr">{state.date}</bdi>…
          </p>
        )}

        {state.status === "error" && (
          <div className="message error" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ display: "inline", verticalAlign: "text-bottom", marginInlineEnd: "0.4rem" }} />
            <span>{state.message}</span>
            <button
              className="button secondary"
              type="button"
              onClick={handleRetry}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        )}

        {state.status === "ready" && (
          <>
            <div className="page-heading" style={{ marginBlockEnd: "0.75rem" }}>
              <div>
                <h2>
                  ملخص يوم <bdi dir="ltr">{state.report.localDate}</bdi>
                </h2>
                <p>القيم محسوبة حسب تاريخ تنفيذ كل عملية بيع أو مرتجع.</p>
              </div>
            </div>

            {isEmpty && (
              <div className="empty-state-inline" role="status" style={{ marginBlockEnd: "0.95rem" }}>
                <p className="muted">لا توجد مبيعات أو مرتجعات مسجلة في هذا التاريخ.</p>
              </div>
            )}

            <dl className="metrics">
              <div className="metric">
                <dt>
                  <TrendingUp size={16} aria-hidden="true" />
                  <span>إجمالي المبيعات</span>
                </dt>
                <dd>{formatMoney(state.report.grossMinor)}</dd>
              </div>

              <div className="metric">
                <dt>
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>المرتجعات</span>
                </dt>
                <dd>{formatMoney(state.report.refundMinor)}</dd>
              </div>

              <div className="metric">
                <dt>
                  <Wallet size={16} aria-hidden="true" />
                  <span>صافي المبيعات</span>
                </dt>
                <dd style={isNegativeNet ? { color: "var(--danger-ink)" } : undefined}>
                  {formatMoney(state.report.netMinor)}
                </dd>
              </div>
            </dl>
          </>
        )}
      </section>
    </main>
  );
}
