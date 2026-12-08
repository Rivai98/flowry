import { ScrollArea } from "../../shared/ScrollArea";
import { ChevronLeft, PackageOpen, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatMoney, formatQuantity } from "../../shared/format";
import { catalogApi, catalogError } from "./api";
import type { CatalogItem, ProductDetail, ProductSummary } from "./api";
import { CatalogCardMedia, VariantThumbnail } from "./CatalogImages";
import { CatalogEditor, StockHistory } from "./CatalogOperations";
import type { ItemEditor } from "./CatalogOperations";
import { ProductEditor, ProductPhotoEditor } from "./ProductEditor";

const pageSize = 50;
type DetailsAction = { type: "edit"; item: CatalogItem } | { type: "receipt"; item: CatalogItem } | { type: "adjustment"; item: CatalogItem }
  | { type: "history"; item: CatalogItem } | { type: "add" } | { type: "photo" };

export function CatalogPage({ token, isOwner }: { token: string; isOwner: boolean }) {
  const [query, setQuery] = useState("");
  const [terminator, setTerminator] = useState<"Enter" | "Tab">("Enter");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [showArchived, setShowArchived] = useState(false);
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<"create" | null>(null);
  const [selected, setSelected] = useState<{ productId: number; matchedVariantId: number | null } | null>(null);
  const [detailsAction, setDetailsAction] = useState<DetailsAction | null>(null);
  const moreRequest = useRef(false);
  const pageVersion = useRef(0);
  const scanGeneration = useRef(0);

  useEffect(() => () => { scanGeneration.current += 1; }, [token]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const version = ++pageVersion.current;
    let current = true;
    setLoading(true);
    setLoadError("");
    setProducts([]);
    setHasMore(false);
    catalogApi.products(token, search, 0, pageSize, isOwner && showArchived).then(
      (result) => {
        if (!current || version !== pageVersion.current) return;
        setProducts(result);
        setHasMore(result.length === pageSize);
        setLoading(false);
        const match = search ? result.find((product) => product.matchedVariantId !== null) : undefined;
        if (match?.matchedVariantId) setSelected({ productId: match.id, matchedVariantId: match.matchedVariantId });
      },
      (failure: unknown) => { if (current && version === pageVersion.current) { setLoadError(catalogError(failure)); setLoading(false); } },
    );
    return () => { current = false; };
  }, [token, search, reload, isOwner, showArchived]);

  async function loadMore() {
    if (moreRequest.current || !hasMore) return;
    const version = pageVersion.current;
    const requestedSearch = search;
    moreRequest.current = true;
    setLoadingMore(true);
    try {
      const result = await catalogApi.products(token, requestedSearch, products.length, pageSize, isOwner && showArchived);
      if (version === pageVersion.current) {
        setProducts((items) => [...items, ...result]);
        setHasMore(result.length === pageSize);
      }
    } catch (failure) { if (version === pageVersion.current) setLoadError(catalogError(failure)); }
    finally { moreRequest.current = false; setLoadingMore(false); }
  }

  const visible = showArchived ? products : products.filter((product) => product.activeVariantCount > 0);
  return <main id="inventory" className="workspace">
    <section className="page-heading" aria-labelledby="inventory-title"><div><h1 id="inventory-title">المخزون</h1><p>المنتجات والكميات المتاحة</p></div>
      {isOwner && <div className="shop-heading-actions"><button className="button primary" type="button" disabled={loading || Boolean(loadError)} onClick={() => { setNotice(""); setEditor("create"); }}><Plus size={20} aria-hidden="true" /> إضافة منتج</button>
        <details className="more-actions"><summary className="button secondary">المزيد</summary><label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> عرض المنتجات المؤرشفة</label></details></div>}
    </section>
    {loadError && <div className="message error" role="alert">{loadError}<button className="button secondary" type="button" onClick={() => { setLoadError(""); setLoading(true); setReload((value) => value + 1); }}>إعادة المحاولة</button></div>}
    {notice && <p className="message success" role="status">{notice}</p>}
    <section className="catalog-panel" aria-label="المنتجات">
      <div className="catalog-header"><search className="catalog-search"><Search size={18} aria-hidden="true" />
        <label htmlFor="catalog-query" className="visually-hidden">ابحث بالاسم أو امسح الكود</label>
        <input id="catalog-query" type="search" maxLength={120} placeholder="ابحث بالاسم أو امسح الكود" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.repeat || event.nativeEvent.isComposing) return;
            if (event.key !== terminator) return;
            const code = query.trim();
            if (!code || code.length > 64) return;
            event.preventDefault();
            const generation = scanGeneration.current;
            void catalogApi.resolveCode(token, code).then((result) => {
              if (generation !== scanGeneration.current) return;
              const clearHandledCode = () => {
                setQuery((current) => current.trim() === code ? "" : current);
                setSearch((current) => current.trim() === code ? "" : current);
              };
              if (result.status === "found" && result.item && result.productId !== null) {
                clearHandledCode();
                setNotice("");
                setSelected({ productId: result.productId, matchedVariantId: result.item.id });
              } else {
                if (result.status === "archived" || result.status === "ambiguous") clearHandledCode();
                setNotice(result.status === "archived" ? "الصنف مؤرشف؛ افتح المنتجات المؤرشفة لمراجعته." : result.status === "ambiguous" ? "الكود مرتبط بأكثر من صنف. راجع الأكواد قبل المتابعة." : "الكود غير مسجل. يمكنك متابعة البحث بالاسم.");
              }
            }).catch((failure: unknown) => { if (generation === scanGeneration.current) setNotice(catalogError(failure)); });
          }} />
      </search>
      <label className="scan-terminator">نهاية المسح<select aria-label="إنهاء المسح بزر" value={terminator} onChange={(event) => setTerminator(event.target.value as "Enter" | "Tab")}><option value="Enter">Enter</option><option value="Tab">Tab</option></select></label>
      </div>
      {visible.length > 0 ? <ul className="catalog-grid product-grid" aria-label="قائمة المنتجات">{visible.map((product) => <li key={product.id}>
        <article className="catalog-card product-card"><button type="button" className="catalog-card-open" onClick={() => setSelected({ productId: product.id, matchedVariantId: product.matchedVariantId })} aria-label={`فتح ${product.name}`}>
          <div className="catalog-card-media"><CatalogCardMedia imageType={product.imageType} imageData={product.imageData} /></div>
          <div className="catalog-card-body"><div className="catalog-card-head"><div className="catalog-card-titles"><h2 className="catalog-card-title">{product.name}</h2>
            {product.brand && <p className="catalog-card-subtitle">{product.brand}</p>}</div></div>
            {product.variantCount === 1 && product.simplePriceMinor !== null && product.simpleStockQuantity !== null && <div className="product-card-simple"><strong>{formatMoney(product.simplePriceMinor)}</strong><span>المتاح {formatQuantity(product.simpleStockQuantity)}</span></div>}
            <div className="product-card-footer"><span>{formatQuantity(product.variantCount)} {product.variantCount === 1 ? "صنف" : "أصناف"}</span><span>عرض التفاصيل <ChevronLeft size={16} aria-hidden="true" /></span></div>
          </div>
        </button></article>
      </li>)}</ul> : <div className="empty-state" role="status"><PackageOpen size={28} aria-hidden="true" />
        <p>{loading ? "جاري تحميل المنتجات…" : loadError ? "المنتجات غير متاحة حالياً." : search ? "مفيش منتجات مطابقة للبحث." : "المخزون فاضي."}</p>
        {!search && isOwner && !loading && products.length === 0 && <span>ضيف أول منتج وبعدها سجّل الكميات الأولية.</span>}
        {!search && isOwner && !showArchived && products.length > 0 && visible.length === 0 && <span>مفيش منتجات نشطة. اعرض المنتجات المؤرشفة لعرضها.</span>}
      </div>}
      {loading && products.length > 0 && <p className="muted" role="status">جاري تحديث المنتجات…</p>}
      {!loading && hasMore && <div className="catalog-pagination"><button className="button secondary" type="button" disabled={loadingMore} onClick={loadMore}>{loadingMore ? "جاري التحميل…" : "تحميل المزيد"}</button></div>}
    </section>
    {editor === "create" && <ProductEditor token={token} mode={{ type: "create" }} onCreated={(product) => {
      setEditor(null); setNotice("تمت إضافة البضاعة."); setReload((value) => value + 1); setSelected({ productId: product.id, matchedVariantId: null });
    }} onAdded={() => undefined} onClose={() => setEditor(null)} />}
    {selected && !detailsAction && <ProductDetailsDialog token={token} productId={selected.productId} matchedVariantId={selected.matchedVariantId} isOwner={isOwner}
      onClose={() => setSelected(null)} onAction={setDetailsAction} />}
    {selected && detailsAction && <ProductActionDialog token={token} productId={selected.productId} action={detailsAction}
      onBack={() => setDetailsAction(null)} onChanged={() => setReload((value) => value + 1)} onNotice={setNotice} />}
  </main>;
}

function ProductDetailsDialog({ token, productId, matchedVariantId, isOwner, onClose, onAction }: {
  token: string;
  productId: number;
  matchedVariantId: number | null;
  isOwner: boolean;
  onClose: () => void;
  onAction: (action: DetailsAction) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailReload, setDetailReload] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);
  useEffect(() => {
    let current = true;
    setLoading(true);
    catalogApi.productDetail(token, productId).then(
      (detail) => { if (current) { setProduct(detail); setLoading(false); } },
      (failure: unknown) => { if (current) { setError(catalogError(failure)); setLoading(false); } },
    );
    return () => { current = false; };
  }, [token, productId, detailReload]);

  const activeCount = product?.variants.filter((variant) => !variant.archived).length ?? 0;
  return <dialog ref={dialog} className="editor product-details" aria-labelledby="product-details-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="editor-header"><div><h2 id="product-details-title">{product?.name ?? "تفاصيل المنتج"}</h2>{product?.brand && <p>{product.brand}</p>}</div>
      <button className="button icon-button" type="button" aria-label="إغلاق" onClick={onClose}><X size={20} aria-hidden="true" /></button></div>
    <ScrollArea className="editor-body" role="region" aria-labelledby="product-details-title">
      {loading && <p className="muted" role="status">جاري تحميل الدرجات والأحجام…</p>}
      {error && <p className="message error" role="alert">{error}<button className="button secondary" type="button" onClick={() => { setError(""); setLoading(true); setProduct(null); setDetailReload((value) => value + 1); }}>إعادة المحاولة</button></p>}
      {product && <>
        <div className="product-detail-heading"><div className="product-detail-image"><CatalogCardMedia imageType={product.imageType} imageData={product.imageData} /></div>
          <div><p>{product.brand || "منتجات"}</p><strong>{formatQuantity(product.variants.length)} درجة أو حجم</strong>
            {isOwner && <div className="product-detail-actions"><button className="button secondary" type="button" onClick={() => onAction({ type: "photo" })}>تعديل صورة المنتج</button>
              <button className="button secondary" type="button" onClick={() => onAction({ type: "add" })}><Plus size={16} aria-hidden="true" /> إضافة درجة أو حجم</button></div>}</div>
        </div>
        {activeCount === 0 && !isOwner && <p className="muted">لا توجد أصناف متاحة.</p>}
        <ul className="variant-list" aria-label="الدرجات والأحجام">{(isOwner ? product.variants : product.variants.filter((variant) => !variant.archived)).map((variant) => <VariantRow key={variant.id} variant={variant} product={product} isOwner={isOwner}
          highlighted={variant.id === matchedVariantId} onAction={(type, item) => onAction({ type, item })} onHistory={(item) => onAction({ type: "history", item })} />)}</ul>
      </>}
    </ScrollArea>
  </dialog>;
}

function ProductActionDialog({ token, productId, action, onBack, onChanged, onNotice }: {
  token: string;
  productId: number;
  action: DetailsAction;
  onBack: () => void;
  onChanged: () => void;
  onNotice: (notice: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (action.type === "history") return;
    let current = true;
    catalogApi.productDetail(token, productId).then((value) => { if (current) setProduct(value); }, (failure: unknown) => { if (current) setError(catalogError(failure)); });
    return () => { current = false; };
  }, [token, productId, action.type]);
  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);

  if (action.type === "history") return <StockHistory token={token} item={action.item} onClose={onBack} backLabel="العودة للتفاصيل" />;
  if (error || !product) return <dialog ref={dialog} className="editor" aria-label="تحميل تفاصيل الصنف" onCancel={(event) => { event.preventDefault(); onBack(); }}>
    <p className={error ? "message error" : "muted"} role={error ? "alert" : "status"}>{error || "جاري تحميل التفاصيل…"}</p>
    <button className="button secondary" type="button" onClick={onBack}>العودة للتفاصيل</button>
  </dialog>;
  if (action.type === "photo") return <ProductPhotoEditor token={token} product={product} backLabel="العودة للتفاصيل"
    onSaved={() => { onChanged(); onNotice("تم تحديث صورة المنتج."); onBack(); }} onClose={onBack} />;
  if (action.type === "add") return <ProductEditor token={token} mode={{ type: "addVariant", product }} backLabel="العودة للتفاصيل"
    onCreated={() => undefined} onAdded={() => { onChanged(); onNotice("تمت إضافة الدرجة أو الحجم."); onBack(); }} onClose={onBack} />;
  return <CatalogEditor token={token} editor={{ type: action.type, item: action.item }} inheritedImage={{ imageType: product.imageType, imageData: product.imageData }} backLabel="العودة للتفاصيل"
    onSave={() => { onChanged(); onNotice(action.type === "receipt" ? "تم تسجيل توريد البضاعة." : action.type === "adjustment" ? "تم تسجيل تصحيح الكمية." : "تم تحديث الصنف."); onBack(); }} onClose={onBack} />;
}

function VariantRow({ variant, product, isOwner, highlighted, onAction, onHistory }: {
  variant: CatalogItem;
  product: ProductDetail;
  isOwner: boolean;
  highlighted: boolean;
  onAction: (type: ItemEditor["type"], item: CatalogItem) => void;
  onHistory: (item: CatalogItem) => void;
}) {
  const lowStock = !variant.archived && variant.stockQuantity <= variant.reorderLevel;
  const imageType = variant.imageType ?? product.imageType;
  const imageData = variant.imageType ? variant.imageData : product.imageData;
  return <li className={`variant-list-item${lowStock ? " is-low-stock" : ""}${variant.archived ? " is-archived" : ""}${highlighted ? " is-highlighted" : ""}`}>
    <VariantThumbnail imageType={imageType} imageData={imageData} />
    <div className="variant-list-main"><div className="variant-list-title"><strong>{variant.label || "الصنف الأساسي"}</strong>{variant.archived && <span className="catalog-badge catalog-badge-archived">مؤرشف</span>}</div>
      <p><bdi>{variant.sku}</bdi>{variant.barcode && <> · <bdi>{variant.barcode}</bdi></>}</p>
      <div className="variant-list-metrics"><span>{formatMoney(variant.priceMinor)}</span><span className={lowStock ? "stock stock-low" : "stock"}>{formatQuantity(variant.stockQuantity)} متاح{lowStock ? " · يحتاج توريد" : ""}</span></div>
    </div>
    {isOwner && <div className="stock-actions variant-actions">
      {!variant.archived && <><button className="button primary" type="button" onClick={() => onAction("receipt", variant)}>إضافة بضاعة</button><button className="button secondary" type="button" onClick={() => onAction("adjustment", variant)}>تصحيح الكمية</button></>}
      <button className="button secondary" type="button" onClick={() => onAction("edit", variant)}>تعديل الصنف</button>
      <button className="button secondary" type="button" onClick={() => onHistory(variant)}>حركة المخزون</button>
    </div>}
  </li>;
}
