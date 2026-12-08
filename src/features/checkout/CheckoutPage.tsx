import { ScrollArea } from "../../shared/ScrollArea";
import { Banknote, Minus, Plus, ReceiptText, Search, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { formatMoney, formatQuantity, moneyInMinorUnits, moneyPattern } from "../../shared/format";
import { catalogApi, catalogError } from "../catalog/api";
import type { CatalogItem } from "../catalog/api";
import { VariantThumbnail } from "../catalog/CatalogImages";
import { checkoutApi, checkoutError } from "./api";
import type { Receipt } from "./api";
import { ReceiptsDialog } from "./ReceiptsDialog";

type DraftLine = { item: CatalogItem; quantity: number; correctionLimit: number | null };
type Cart = Record<number, DraftLine>;
type CatalogState = { status: "loading" | "ready" } | { status: "failed"; message: string };

function refreshLine(line: DraftLine, item?: CatalogItem): DraftLine {
  const available = item?.stockQuantity ?? 0;
  // Keep a required correction until the operator resolves it.
  const limit = Math.min(available, line.correctionLimit ?? available);
  return { ...line, item: item ?? line.item, correctionLimit: line.quantity > limit ? limit : null };
}

export function CheckoutPage({ token, isOwner, active, onNavigateInventory }: {
  token: string;
  isOwner: boolean;
  active: boolean;
  onNavigateInventory?: () => void;
}) {
  const [catalog, setCatalog] = useState<CatalogState>({ status: "loading" });
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [cart, setCart] = useState<Cart>({});
  const [query, setQuery] = useState("");
  const [terminator, setTerminator] = useState<"Enter" | "Tab">("Enter");
  const [scanNotice, setScanNotice] = useState("");
  const [tender, setTender] = useState("");
  const [saleError, setSaleError] = useState("");
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState(false);
  const [receiptSession, setReceiptSession] = useState<{ initialReceipt: Receipt | null } | null>(null);
  const [lastSale, setLastSale] = useState<Receipt | null>(null);
  const [pendingScans, setPendingScans] = useState(0);
  const busy = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<Cart>({});
  const scanGeneration = useRef(0);
  const pendingScansRef = useRef(0);
  const activeRef = useRef(active);
  const tokenRef = useRef(token);
  activeRef.current = active;
  tokenRef.current = token;
  const attempt = useRef<{ signature: string; requestId: string } | null>(null);

  useLayoutEffect(() => {
    setReceiptSession(null);
  }, [active, token]);

  // Invalidate the previous catalog before the reactivated screen can accept input.
  useLayoutEffect(() => {
    pendingScansRef.current = 0;
    setPendingScans(0);
    setScanNotice("");
    setCatalog({ status: "loading" });
    if (!active) return;

    const generation = ++scanGeneration.current;
    catalogApi.list(token, false).then(
      (result) => {
        if (generation !== scanGeneration.current) return;
        const available = result.filter((item) => !item.archived);
        const byId = new Map(available.map((item) => [item.id, item]));
        const next = Object.fromEntries(Object.values(cartRef.current).map((line) =>
          [line.item.id, refreshLine(line, byId.get(line.item.id))],
        ));
        cartRef.current = next;
        setCart(next);
        setItems(available);
        setCatalog({ status: "ready" });
      },
      (failure: unknown) => {
        if (generation === scanGeneration.current) {
          setCatalog({ status: "failed", message: catalogError(failure) });
        }
      },
    );
    return () => { scanGeneration.current += 1; };
  }, [token, reload, active]);

  const catalogReady = active && catalog.status === "ready";
  useEffect(() => {
    if (catalogReady && !receiptSession) searchInputRef.current?.focus();
  }, [catalogReady, receiptSession]);

  const cartItems = Object.values(cart);
  const hasInvalidLine = cartItems.some((line) => line.correctionLimit !== null);
  const total = cartItems.reduce((sum, { item, quantity }) => sum + item.priceMinor * quantity, 0);
  const trimmedTender = tender.trim();
  const tenderValid = trimmedTender !== "" && new RegExp(`^${moneyPattern}$`).test(trimmedTender);
  const tenderPreviewMinor = tenderValid ? moneyInMinorUnits(trimmedTender) : null;
  const search = query.trim().toLocaleLowerCase("ar-EG");
  const matches = items.filter((item) => [item.name, item.brand, item.label, item.sku, item.barcode]
    .some((value) => value?.toLocaleLowerCase("ar-EG").includes(search)));
  const productGroups = Array.from(matches.reduce((groups, item) => {
    const key = item.productId != null && item.productId > 0 ? `product:${item.productId}` : `variant:${item.id}`;
    const group = groups.get(key) ?? { key, name: item.name, brand: item.brand, imageType: item.imageType, imageData: item.imageData, items: [] as CatalogItem[] };
    group.items.push(item);
    groups.set(key, group);
    return groups;
  }, new Map<string, { key: string; name: string; brand: string; imageType?: CatalogItem["imageType"]; imageData?: string | null; items: CatalogItem[] }>()).values());

  async function runSale(operation: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setSaleError("");
    try {
      await operation();
    } catch (failure) {
      setSaleError(checkoutError(failure));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function changeQuantity(item: CatalogItem, change: number) {
    if (!active || busy.current) return;
    const previous = cartRef.current[item.id];
    const quantity = (previous?.quantity ?? 0) + change;
    const limit = previous?.correctionLimit ?? null;
    if (quantity < 0 || (change > 0 && (!catalogReady || limit !== null || quantity > item.stockQuantity))) return;

    const next = { ...cartRef.current };
    if (quantity === 0) {
      delete next[item.id];
    } else {
      next[item.id] = { item, quantity, correctionLimit: limit !== null && quantity > limit ? limit : null };
    }
    cartRef.current = next;
    setCart(next);
    if (change > 0) setLastSale(null);
  }

  function handleScanKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!catalogReady || pending || busy.current || event.repeat || event.nativeEvent.isComposing || event.key !== terminator) return;
    const code = query.trim();
    if (!code || code.length > 64) return;
    event.preventDefault();
    setScanNotice("");
    const generation = scanGeneration.current;
    const scanToken = token;
    pendingScansRef.current += 1;
    setPendingScans(pendingScansRef.current);
    void catalogApi.resolveCode(scanToken, code, false).then((result) => {
      if (!activeRef.current || tokenRef.current !== scanToken || generation !== scanGeneration.current) return;
      const clearHandledCode = () => setQuery((current) => current.trim() === code ? "" : current);
      if (result.status === "missing") {
        setScanNotice("لا يوجد صنف مطابق لهذا الكود. يمكنك متابعة البحث بالاسم أو مراجعة الكود.");
        return;
      }
      if (result.status === "ambiguous") {
        clearHandledCode();
        setScanNotice("الكود مرتبط بأكثر من صنف. راجع الأكواد قبل البيع.");
        return;
      }
      if (result.status === "archived" || !result.item || result.item.archived) {
        clearHandledCode();
        setScanNotice("هذا الصنف مؤرشف ولا يمكن إضافته للبيع.");
        return;
      }
      clearHandledCode();
      const item = result.item;
      setItems((current) => current.some((entry) => entry.id === item.id)
        ? current.map((entry) => entry.id === item.id ? item : entry)
        : [...current, item]);
      const previous = cartRef.current[item.id];
      if (previous) {
        const refreshed = refreshLine(previous, item);
        const next = { ...cartRef.current, [item.id]: refreshed };
        cartRef.current = next;
        setCart(next);
        if (refreshed.correctionLimit !== null) {
          setScanNotice("راجع كمية هذا الصنف في السلة أولًا.");
          return;
        }
      }
      if ((previous?.quantity ?? 0) >= item.stockQuantity) {
        setScanNotice("وصلت للكمية المتاحة من هذا الصنف.");
        return;
      }
      changeQuantity(item, 1);
      setScanNotice(`تمت إضافة ${item.name}${item.label ? ` · ${item.label}` : ""} إلى السلة.`);
    }).catch((failure: unknown) => {
      if (activeRef.current && tokenRef.current === scanToken && generation === scanGeneration.current) setScanNotice(catalogError(failure));
    }).finally(() => {
      if (generation !== scanGeneration.current) return;
      pendingScansRef.current = Math.max(0, pendingScansRef.current - 1);
      setPendingScans(pendingScansRef.current);
    });
  }

  function sell(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!catalogReady || hasInvalidLine || cartItems.length === 0 || pendingScansRef.current > 0 || busy.current) return;
    if (tenderPreviewMinor === null) {
      setSaleError("راجع المبلغ المدفوع وحاول مرة تانية.");
      return;
    }
    const tenderMinor = tenderPreviewMinor;
    const lines = cartItems.map(({ item, quantity }) => ({ variantId: item.id, quantity }))
      .sort((left, right) => left.variantId - right.variantId);
    const signature = JSON.stringify({ tenderMinor, lines });
    void runSale(async () => {
      if (attempt.current?.signature !== signature) {
        attempt.current = { signature, requestId: crypto.randomUUID() };
      }
      const sold = await checkoutApi.completeSale(token, { requestId: attempt.current.requestId, tenderMinor, lines })
        .catch((failure: unknown) => {
          if (failure === "unknown_variant" || failure === "insufficient_stock" || failure === "insufficient_tender") {
            setReload((value) => value + 1);
          }
          throw failure;
        });
      attempt.current = null;
      setLastSale(sold);
      cartRef.current = {};
      setCart({});
      setTender("");
      setReload((value) => value + 1);
    });
  }

  function handleVoided(receipt: Receipt) {
    setLastSale((previous) => previous?.saleId === receipt.saleId ? null : previous);
    setReload((value) => value + 1);
  }

  return (
    <main id="sales" className="workspace">
      <section className="page-heading">
        <div><h1>البيع</h1><p>اختار الصنف وراجع السلة قبل التحصيل</p></div>
        <button className="button secondary" type="button" disabled={pending} onClick={() => setReceiptSession({ initialReceipt: null })}><ReceiptText size={18} aria-hidden="true" /> الإيصالات</button>
      </section>
      {saleError && <p role="alert" className="message error">{saleError}</p>}
      {catalog.status === "loading" && <p role="status">جاري تحميل الأصناف…</p>}
      {catalog.status === "failed" && <>
        <p role="alert" className="message error">{catalog.message}</p>
        <button className="button secondary" type="button" onClick={() => setReload((value) => value + 1)}>إعادة المحاولة</button>
      </>}
      {lastSale && <div className="message success sale-status">
        <p role="status">تم تسجيل البيع <bdi>{lastSale.reference}</bdi> · الإجمالي {formatMoney(lastSale.totalMinor)} · المدفوع {formatMoney(lastSale.tenderMinor)} · الباقي {formatMoney(lastSale.changeMinor)}</p>
        <div className="sale-status-actions">
          <button className="button quiet" type="button" disabled={pending} onClick={() => setReceiptSession({ initialReceipt: lastSale })}>عرض الإيصال</button>
          <button className="button quiet" type="button" disabled={pending} onClick={() => {
            setLastSale(null);
            searchInputRef.current?.focus();
          }}>بيع جديد</button>
        </div>
      </div>}
      <div className="checkout-grid">
        {catalogReady && <section className="section-card">
          <h2 id="checkout-items-title">الأصناف</h2>
          <div className="checkout-toolbar">
            <search className="catalog-search checkout-search">
              <Search size={18} aria-hidden="true" />
              <label htmlFor="checkout-search" className="visually-hidden">ابحث بالاسم أو امسح الكود</label>
              <input ref={searchInputRef} id="checkout-search" name="query" type="search" maxLength={120} placeholder="ابحث بالاسم أو امسح الكود"
                value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={handleScanKeyDown} />
            </search>
            <label className="scan-terminator">نهاية المسح<select aria-label="إنهاء المسح بزر" value={terminator} onChange={(event) => setTerminator(event.target.value as "Enter" | "Tab")}><option value="Enter">Enter</option><option value="Tab">Tab</option></select></label>
          </div>
          {scanNotice && <p className="message" role="status">{scanNotice}</p>}
          {items.length === 0 ? (
            <div className="empty-state-inline">
              <p className="muted">لا توجد أصناف متاحة للبيع بعد.</p>
              {isOwner && onNavigateInventory
                ? <button type="button" className="button secondary" onClick={onNavigateInventory}>إضافة صنف من المخزون</button>
                : <p className="muted">اطلب من صاحب المحل إضافة الأصناف أولًا.</p>}
            </div>
          ) : matches.length === 0 ? <p className="muted">مفيش أصناف مطابقة.</p> : <ScrollArea className="checkout-products" role="region" aria-labelledby="checkout-items-title">
            {productGroups.map((group) => (
              <section className="checkout-product-group" key={group.key} aria-label={group.name}>
                <header className="checkout-product-heading">
                  <VariantThumbnail imageType={group.imageType} imageData={group.imageData} lazy />
                  <h3><bdi>{group.name}</bdi></h3>
                  {group.brand && <small><bdi>{group.brand}</bdi></small>}
                </header>
                <ul className="checkout-list">
                  {group.items.map((item) => {
                    const availableQuantity = item.stockQuantity - (cart[item.id]?.quantity ?? 0);
                    const outOfStock = availableQuantity <= 0;
                    return (
                      <li key={item.id} className={outOfStock ? "checkout-variant-row is-out-of-stock" : "checkout-variant-row"}>
                        <div className="checkout-item">
                          <div>
                            <strong>{item.label ? <bdi>{item.label}</bdi> : <bdi>{item.name}</bdi>}</strong>
                            <small className="checkout-variant-meta">
                              <bdi className="checkout-variant-sku">{item.sku}</bdi>
                              <span aria-hidden="true">·</span>
                              {outOfStock ? <span className="stock-empty-badge">نفد المخزون</span> : <span className="checkout-variant-stock">المتاح {formatQuantity(availableQuantity)}</span>}
                            </small>
                          </div>
                        </div>
                        <div className="checkout-variant-actions">
                          <strong className="checkout-variant-price"><bdi>{formatMoney(item.priceMinor)}</bdi></strong>
                          <button type="button" className="button secondary" aria-label={`إضافة ${item.name}${item.label ? ` ${item.label}` : ""} للسلة`}
                            disabled={pending || cart[item.id]?.correctionLimit != null || (cart[item.id]?.quantity ?? 0) >= item.stockQuantity} onClick={() => changeQuantity(item, 1)}>
                            <Plus size={17} aria-hidden="true" /> إضافة
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </ScrollArea>}
        </section>}
        <section className="section-card sale-cart">
          <h2 id="cart-title">سلة البيع</h2>
          {cartItems.length === 0 ? <p className="muted">ضيف صنف عشان تبدأ البيع.</p> : <ScrollArea as="ul" className="checkout-list" aria-labelledby="cart-title">
            {cartItems.map(({ item, quantity, correctionLimit }) => (
              <li key={item.id} className="cart-line">
                <div className="cart-line-heading">
                  <div>
                    <strong><bdi>{item.name}</bdi>{item.label && <> · <bdi>{item.label}</bdi></>}</strong>
                    <small><bdi>{item.sku}</bdi></small>
                    {correctionLimit !== null && <small className="message error">
                      {correctionLimit === 0 ? "الصنف غير متاح للبيع. احذفه من السلة." : <>قلّل الكمية إلى {formatQuantity(correctionLimit)} أو احذف الصنف.</>}
                    </small>}
                  </div>
                </div>
                <div className="cart-line-footer">
                  <div className="quantity-controls">
                    <button type="button" className="button secondary icon-button" aria-label={`تقليل كمية ${item.name}`}
                      onClick={() => changeQuantity(item, -1)} disabled={pending}><Minus size={16} /></button>
                    <span>{formatQuantity(quantity)}</span>
                    <button type="button" className="button secondary icon-button" aria-label={`زيادة كمية ${item.name}`}
                      onClick={() => changeQuantity(item, 1)} disabled={!catalogReady || pending || correctionLimit !== null || quantity >= item.stockQuantity}><Plus size={16} /></button>
                    {correctionLimit !== null && <button type="button" className="button secondary icon-button"
                      aria-label={`حذف ${item.name} (${item.sku}) من السلة`} onClick={() => changeQuantity(item, -quantity)} disabled={pending}><X size={16} /></button>}
                  </div>
                  {catalogReady && correctionLimit !== 0 && <strong className="cart-line-amount">{formatMoney(item.priceMinor * quantity)}</strong>}
                </div>
              </li>
            ))}
          </ScrollArea>}
          <p className="cart-total"><strong>الإجمالي</strong><strong>{catalogReady && !hasInvalidLine ? formatMoney(total) : "—"}</strong></p>
          <form className="stack-form" aria-labelledby="cart-title" onSubmit={sell}>
            <MoneyInput label="المدفوع نقدًا بالجنيه" value={tender} onChange={setTender} disabled={pending} />
            {catalogReady && !hasInvalidLine && cartItems.length > 0 && tenderPreviewMinor !== null && (
              tenderPreviewMinor >= total
                ? <p className="tender-preview is-change" role="status">الباقي للعميل: <strong>{formatMoney(tenderPreviewMinor - total)}</strong></p>
                : <p className="tender-preview is-short">المتبقي لإتمام الدفع: <strong>{formatMoney(total - tenderPreviewMinor)}</strong></p>
            )}
            <button className="button primary" type="submit" disabled={!catalogReady || hasInvalidLine || pending || pendingScans > 0 || cartItems.length === 0}>
              <Banknote size={19} aria-hidden="true" /> تسجيل البيع
            </button>
          </form>
        </section>
      </div>
      {active && receiptSession && <ReceiptsDialog token={token} isOwner={isOwner}
        initialReceipt={receiptSession.initialReceipt} onClose={() => setReceiptSession(null)}
        onVoided={handleVoided} />}
    </main>
  );
}

function MoneyInput({ label, value, onChange, disabled }: {
  label: string;
  value?: string;
  disabled?: boolean;
  onChange?: (value: string) => void;
}) {
  return <label>{label}
    <input name="amount" type="text" inputMode="decimal" dir="ltr" required pattern={moneyPattern}
      placeholder="0.00" disabled={disabled} value={value} onChange={onChange && ((event) => onChange(event.target.value))} />
  </label>;
}
