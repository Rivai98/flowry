import { Banknote, Minus, Plus, ReceiptText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney, formatQuantity, moneyInMinorUnits, moneyPattern } from "../../shared/format";
import { ScannerInput } from "../../shared/scanner/ScannerInput";
import { useScannerInput } from "../../shared/scanner/useScannerInput";
import { catalogApi, catalogError } from "../catalog/api";
import type { CatalogItem } from "../catalog/api";
import { checkoutApi, checkoutError } from "./api";
import type { Receipt } from "./api";
import { ReceiptDialog } from "./ReceiptDialog";

type Cart = Record<number, number>;

export function CheckoutPage({ token, isOwner, active, onNavigateInventory }: {
  token: string;
  isOwner: boolean;
  active: boolean;
  onNavigateInventory?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [cart, setCart] = useState<Cart>({});
  const [scanNotice, setScanNotice] = useState("");
  const [tender, setTender] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState(false);
  const [lastSale, setLastSale] = useState<Receipt | null>(null);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const [dialogReceipt, setDialogReceipt] = useState<Receipt | null>(null);
  const busy = useRef(false);
  const cartRef = useRef<Cart>({});
  const attempt = useRef<{ signature: string; requestId: string } | null>(null);

  const {
    query,
    setQuery,
    terminator,
    setTerminator,
    pendingScans,
    pendingScansRef,
    inputRef: searchInputRef,
    focusInput,
    invalidateScans,
    handleKeyDown: handleScanKeyDown,
  } = useScannerInput({
    token,
    active,
    disabled: pending,
    canScan: () => !busy.current,
    onScanStart: () => setScanNotice(""),
    onResolved: (result, { clearHandledCode }) => {
      if (result.status === "missing") {
        setScanNotice("لا يوجد صنف مطابق لهذا الكود. يمكنك متابعة البحث بالاسم أو مراجعة الكود.");
        return;
      }
      if (result.status === "ambiguous") {
        clearHandledCode();
        setScanNotice("الكود مرتبط بأكثر من صنف. راجع الأكواد قبل البيع.");
        return;
      }
      if (result.status === "archived" || !result.item) {
        clearHandledCode();
        setScanNotice("هذا الصنف مؤرشف ولا يمكن إضافته للبيع.");
        return;
      }
      clearHandledCode();
      const item = result.item;
      setItems((current) => current.some((entry) => entry.id === item.id)
        ? current.map((entry) => entry.id === item.id ? item : entry)
        : [...current, item]);
      const quantity = cartRef.current[item.id] ?? 0;
      if (quantity >= item.stockQuantity) {
        setScanNotice("وصلت للكمية المتاحة من هذا الصنف.");
        return;
      }
      const next = { ...cartRef.current, [item.id]: quantity + 1 };
      cartRef.current = next;
      setCart(next);
      setLastSale(null);
      setScanNotice(`تمت إضافة ${item.name}${item.label ? ` · ${item.label}` : ""} إلى السلة.`);
    },
    onError: (failure) => setScanNotice(catalogError(failure)),
  });

  useEffect(() => {
    invalidateScans();
    if (!active) {
      return;
    }
    let current = true;
    catalogApi.list(token, false).then(
      (catalog) => {
        if (!current) return;
        setItems(catalog.filter((item) => !item.archived));
        setLoading(false);
      },
      (failure: unknown) => { if (current) setError(checkoutError(failure)); },
    );
    return () => {
      current = false;
      invalidateScans();
    };
  }, [token, reload, active, invalidateScans]);

  useEffect(() => {
    if (active && !loading && !receiptsOpen) {
      focusInput();
    }
  }, [active, loading, receiptsOpen, focusInput]);

  const cartItems = items.flatMap((item) => {
    const quantity = cart[item.id] ?? 0;
    return quantity > 0 ? [{ ...item, quantity }] : [];
  });
  const total = cartItems.reduce((sum, item) => sum + item.priceMinor * item.quantity, 0);
  const trimmedTender = tender.trim();
  const tenderValid = trimmedTender !== "" && new RegExp(`^${moneyPattern}$`).test(trimmedTender);
  const tenderPreviewMinor = tenderValid ? moneyInMinorUnits(trimmedTender) : null;
  const search = query.trim().toLocaleLowerCase("ar-EG");
  const matches = items.filter((item) => [item.name, item.brand, item.label, item.sku, item.barcode]
    .some((value) => value?.toLocaleLowerCase("ar-EG").includes(search)));

  async function run(operation: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(checkoutError(failure));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function changeQuantity(item: CatalogItem, change: number) {
    const quantity = (cartRef.current[item.id] ?? 0) + change;
    if (quantity < 0 || quantity > item.stockQuantity) return;
    if (change > 0) setLastSale(null);
    const next = { ...cartRef.current, [item.id]: quantity };
    cartRef.current = next;
    setCart(next);
  }

  function sell(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingScansRef.current > 0 || busy.current) return;
    if (tenderPreviewMinor === null) {
      setError("راجع المبلغ المدفوع وحاول مرة تانية.");
      return;
    }
    const tenderMinor = tenderPreviewMinor;
    const lines = cartItems.map(({ id, quantity }) => ({ variantId: id, quantity }));
    const signature = JSON.stringify({ tenderMinor, lines });
    void run(async () => {
      if (attempt.current?.signature !== signature) {
        attempt.current = { signature, requestId: crypto.randomUUID() };
      }
      const sold = await checkoutApi.completeSale(token, { requestId: attempt.current.requestId, tenderMinor, lines });
      attempt.current = null;
      setLastSale(sold);
      cartRef.current = {};
      setCart({});
      setTender("");
      setReload((value) => value + 1);
      focusInput();
    });
  }

  return (
    <main id="sales" className="workspace">
      <section className="page-heading">
        <div><h1>البيع</h1><p>اختار الصنف وراجع السلة قبل التحصيل</p></div>
        <button className="button secondary" type="button" disabled={pending} onClick={() => {
          setError("");
          setDialogReceipt(null);
          setReceiptsOpen(true);
        }}><ReceiptText size={18} aria-hidden="true" /> الإيصالات</button>
      </section>
      {error && !receiptsOpen && <p role="alert" className="message error">{error}</p>}
      {loading && (error
        ? <button className="button secondary" type="button" onClick={() => {
          setError("");
          setReload((value) => value + 1);
        }}>إعادة المحاولة</button>
        : <p role="status">جاري تحميل الأصناف…</p>)}
      {lastSale && <div className="message success sale-status">
        <p role="status">تم تسجيل البيع <bdi>{lastSale.reference}</bdi> · الإجمالي {formatMoney(lastSale.totalMinor)} · المدفوع {formatMoney(lastSale.tenderMinor)} · الباقي {formatMoney(lastSale.changeMinor)}</p>
        <div className="sale-status-actions">
          <button className="button quiet" type="button" disabled={pending} onClick={() => {
            setError("");
            setDialogReceipt(lastSale);
            setReceiptsOpen(true);
          }}>عرض الإيصال</button>
          <button className="button quiet" type="button" disabled={pending} onClick={() => {
            setLastSale(null);
            focusInput();
          }}>بيع جديد</button>
        </div>
      </div>}
      {!loading && (
          <div className="checkout-grid">
            <section className="section-card">
              <h2>الأصناف</h2>
              <ScannerInput
                inputId="checkout-search"
                inputName="query"
                containerClassName="checkout-toolbar"
                searchClassName="catalog-search checkout-search"
                inputRef={searchInputRef}
                query={query}
                terminator={terminator}
                onQueryChange={setQuery}
                onTerminatorChange={setTerminator}
                onKeyDown={handleScanKeyDown}
              />
              {scanNotice && <p className="message" role="status">{scanNotice}</p>}
              {items.length === 0 ? (
                <div className="empty-state-inline">
                  <p className="muted">لا توجد أصناف متاحة للبيع بعد.</p>
                  {isOwner && onNavigateInventory
                    ? <button type="button" className="button secondary" onClick={onNavigateInventory}>إضافة صنف من المخزون</button>
                    : <p className="muted">اطلب من صاحب المحل إضافة الأصناف أولًا.</p>}
                </div>
              ) : matches.length === 0 ? <p className="muted">مفيش أصناف مطابقة.</p> : <ul className="checkout-list">
                {matches.map((item) => {
                  const outOfStock = item.stockQuantity <= 0;
                  return (
                  <li key={item.id} className={outOfStock ? "is-out-of-stock" : undefined}>
                    <div>
                      <strong><bdi>{item.name}</bdi>{item.label && <> · <bdi>{item.label}</bdi></>}</strong>
                      <small><bdi>{item.sku}</bdi> · {formatMoney(item.priceMinor)} · {outOfStock ? <span className="stock-empty-badge">نفد المخزون</span> : <>المتاح {formatQuantity(item.stockQuantity)}</>}</small>
                    </div>
                    <button type="button" className="button secondary" aria-label={`إضافة ${item.name} للسلة`}
                      disabled={pending || (cart[item.id] ?? 0) >= item.stockQuantity} onClick={() => changeQuantity(item, 1)}>
                      <Plus size={17} aria-hidden="true" /> إضافة
                    </button>
                  </li>
                  );
                })}
              </ul>}
            </section>
            <section className="section-card sale-cart">
              <h2 id="cart-title">سلة البيع</h2>
              {cartItems.length === 0 ? <p className="muted">ضيف صنف عشان تبدأ البيع.</p> : <ul className="checkout-list">
                {cartItems.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong><bdi>{item.name}</bdi>{item.label && <> · <bdi>{item.label}</bdi></>}</strong>
                      <small>{formatMoney(item.priceMinor * item.quantity)}</small>
                    </div>
                    <div className="quantity-controls">
                      <button type="button" className="button secondary icon-button" aria-label={`تقليل كمية ${item.name}`}
                        onClick={() => changeQuantity(item, -1)} disabled={pending}><Minus size={16} /></button>
                      <span>{formatQuantity(item.quantity)}</span>
                      <button type="button" className="button secondary icon-button" aria-label={`زيادة كمية ${item.name}`}
                        onClick={() => changeQuantity(item, 1)} disabled={pending || item.quantity >= item.stockQuantity}><Plus size={16} /></button>
                    </div>
                  </li>
                ))}
              </ul>}
              <p className="cart-total"><strong>الإجمالي</strong><strong>{formatMoney(total)}</strong></p>
              <form className="stack-form" aria-labelledby="cart-title" onSubmit={sell}>
                <MoneyInput label="المدفوع نقدًا بالجنيه" value={tender} onChange={setTender} />
                {cartItems.length > 0 && tenderPreviewMinor !== null && (
                  tenderPreviewMinor >= total
                    ? <p className="tender-preview is-change" role="status">الباقي للعميل: <strong>{formatMoney(tenderPreviewMinor - total)}</strong></p>
                    : <p className="tender-preview is-short">المتبقي لإتمام الدفع: <strong>{formatMoney(total - tenderPreviewMinor)}</strong></p>
                )}
                <button className="button primary" type="submit" disabled={pending || pendingScans > 0 || cartItems.length === 0}>
                  <Banknote size={19} aria-hidden="true" /> تسجيل البيع
                </button>
              </form>
            </section>
          </div>
      )}
      {receiptsOpen && (
        <ReceiptDialog
          token={token}
          isOwner={isOwner}
          initialReceipt={dialogReceipt}
          onClose={() => {
            setReceiptsOpen(false);
            setDialogReceipt(null);
          }}
          onVoided={(saleId) => {
            setLastSale((previous) => previous?.saleId === saleId ? null : previous);
            setReload((value) => value + 1);
          }}
        />
      )}
    </main>
  );
}

function MoneyInput({ label, value, onChange }: {
  label: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  return <label>{label}
    <input name="amount" type="text" inputMode="decimal" dir="ltr" required pattern={moneyPattern}
      placeholder="0.00" value={value} onChange={onChange && ((event) => onChange(event.target.value))} />
  </label>;
}
