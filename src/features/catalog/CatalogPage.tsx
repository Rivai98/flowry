import { ChevronDown, PackageOpen, Plus, Search, Sparkles, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney, formatQuantity, moneyInMinorUnits, moneyPattern } from "../../shared/format";
import { catalogApi, catalogError } from "./api";
import type { CatalogItem, StockMovement } from "./api";

export const BUILTIN_COSMETICS = [
  { id: "lipstick", label: "أحمر شفاه" },
  { id: "nail_polish", label: "طلاء أظافر" },
  { id: "perfume", label: "عطر" },
  { id: "mascara", label: "ماسكارا" },
  { id: "cream", label: "كريم" },
  { id: "serum", label: "سيروم" },
] as const;

function resolveBuiltinCosmetic(imageData: string) {
  const normalized = imageData.replace("-", "_");
  const label = BUILTIN_COSMETICS.find((c) => c.id === normalized)?.label ?? "صورة الصنف";
  return { normalized, label };
}

export function VariantThumbnail({
  imageType,
  imageData,
  size = "normal",
}: {
  imageType?: "builtin" | "custom" | null;
  imageData?: string | null;
  size?: "normal" | "large";
}) {
  const sizeClass = size === "large" ? "variant-thumbnail-large" : "";
  if (imageType === "builtin" && imageData) {
    const { normalized, label } = resolveBuiltinCosmetic(imageData);
    return (
      <span
        className={`variant-thumbnail variant-thumbnail-sprite ${sizeClass}`}
        data-icon={normalized}
        role="img"
        aria-label={label}
        title={label}
      />
    );
  }
  if (imageType === "custom" && imageData) {
    return (
      <span className={`variant-thumbnail ${sizeClass}`}>
        <img src={imageData} alt="" className="variant-thumbnail-image" loading="lazy" />
      </span>
    );
  }
  return (
    <span
      className={`variant-thumbnail variant-thumbnail-placeholder ${sizeClass}`}
      aria-hidden="true"
      title="صورة غير محددة"
    >
      <Sparkles size={size === "large" ? 22 : 16} />
    </span>
  );
}

function CatalogCardMedia({
  imageType,
  imageData,
}: {
  imageType?: "builtin" | "custom" | null;
  imageData?: string | null;
}) {
  if (imageType === "builtin" && imageData) {
    const { normalized, label } = resolveBuiltinCosmetic(imageData);
    return (
      <span
        className="catalog-card-sprite variant-thumbnail-sprite"
        data-icon={normalized}
        role="img"
        aria-label={label}
        title={label}
      />
    );
  }
  if (imageType === "custom" && imageData) {
    return <img src={imageData} alt="" className="catalog-card-image" loading="lazy" />;
  }
  return (
    <span className="catalog-card-fallback" aria-hidden="true">
      <Sparkles size={32} strokeWidth={1.6} />
    </span>
  );
}

function resizeImageToWebP(file: File, maxDim = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.match(/^image\/(jpeg|png|webp)$/)) {
      reject(new Error("نوع الصورة غير مدعوم (اختر JPEG أو PNG أو WebP)"));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error("اختار صورة حجمها أقل من 12 ميجابايت."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("تعذر تحميل الصورة"));
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("تعذر إنشاء مساحة الرسم"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let webp = canvas.toDataURL("image/webp", 0.85);
        if (webp.length > 70_000) webp = canvas.toDataURL("image/webp", 0.65);
        if (!webp.startsWith("data:image/webp;base64,") || webp.length > 70_000) {
          reject(new Error("تعذّر تصغير الصورة. اختار صورة أصغر."));
          return;
        }
        resolve(webp);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

type Editor = { type: "create" } | { type: "edit" | "receipt" | "adjustment"; item: CatalogItem };
const maxQuantity = 999_999_999;
const movementLabels: Record<StockMovement["kind"], string> = {
  receipt: "توريد",
  adjustment: "تسوية",
  sale: "بيع",
  void: "إلغاء بيع",
};
const time = new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short" });

function formText(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}

export function CatalogPage({ token, isOwner }: { token: string; isOwner: boolean }) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [history, setHistory] = useState<CatalogItem>();

  useEffect(() => {
    let current = true;
    catalogApi.list(token).then(
      (result) => {
        if (current) {
          setItems(result);
          setLoading(false);
        }
      },
      (error: unknown) => {
        if (current) {
          setLoadError(catalogError(error));
          setLoading(false);
        }
      },
    );
    return () => { current = false; };
  }, [reload, token]);

  const normalizedQuery = query.trim().toLocaleLowerCase("ar-EG");
  const activeItems = items.filter((item) => !item.archived);
  const shown = (showArchived ? items : activeItems).filter((item) =>
    [item.name, item.brand, item.label, item.sku, item.barcode].some((field) =>
      field?.toLocaleLowerCase("ar-EG").includes(normalizedQuery),
    ),
  );
  const low = activeItems.filter((item) => item.stockQuantity <= item.reorderLevel).length;
  const canEdit = isOwner && !loading && !loadError;

  function saveItem(item: CatalogItem) {
    setItems((previous) => [...previous.filter(({ id }) => id !== item.id), item].sort((a, b) =>
      a.name.localeCompare(b.name, "ar-EG") || a.label.localeCompare(b.label, "ar-EG") || a.id - b.id,
    ));
    const success = {
      receipt: "تم تسجيل توريد المخزون.",
      adjustment: "تم تسجيل تسوية المخزون.",
      edit: "تم تحديث الصنف.",
      create: "تمت إضافة الصنف.",
    };
    if (editor) setNotice(success[editor.type]);
    setEditor(null);
  }

  return (
    <main id="inventory" className="workspace">
      <section className="page-heading" aria-labelledby="inventory-title">
        <h1 id="inventory-title">المخزون</h1>
        {isOwner && <button className="button primary" disabled={!canEdit} type="button" onClick={() => {
          setNotice("");
          setEditor({ type: "create" });
        }}>
          <Plus size={20} aria-hidden="true" />
          إضافة صنف
        </button>}
      </section>

      {loadError && (
        <div className="message error" role="alert">
          {loadError}
          <button className="button secondary" onClick={() => {
            setLoadError("");
            setLoading(true);
            setReload((value) => value + 1);
          }}>إعادة المحاولة</button>
        </div>
      )}
      {notice && <p className="message success" role="status">{notice}</p>}

      <section className="catalog-panel" aria-label="الأصناف">
        <div className="catalog-header">
          <search className="catalog-search">
            <Search size={18} aria-hidden="true" />
            <label htmlFor="catalog-query" className="visually-hidden">بحث في الأصناف</label>
            <input
              id="catalog-query"
              type="search"
              name="query"
              placeholder="بحث بالاسم أو الكود أو الباركود"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </search>
          <div className="catalog-filters">
            {low > 0 && <p className="stock-low">أصناف تحتاج توريد: {formatQuantity(low)}</p>}
            {isOwner && <label className="archive-filter">
              <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
              عرض المؤرشف
            </label>}
          </div>
        </div>
        {shown.length > 0 ? (
          <ul className="catalog-grid" aria-label="قائمة الأصناف">
            {shown.map((item) => {
              const isLowStock = item.stockQuantity <= item.reorderLevel;
              const subtitle = [item.brand, item.label].filter(Boolean).join(" · ");
              const hasPhoto = Boolean((item.imageType === "builtin" || item.imageType === "custom") && item.imageData);
              return (
                <li key={item.id}>
                  <article className={`catalog-card${item.archived ? " is-archived" : ""}${isLowStock && !item.archived ? " is-low-stock" : ""}`}>
                    <div className={`catalog-card-media${hasPhoto ? "" : " is-fallback"}`}>
                      <CatalogCardMedia imageType={item.imageType} imageData={item.imageData} />
                    </div>
                    <div className="catalog-card-body">
                      <div className="catalog-card-head">
                        <div className="catalog-card-titles">
                          <h2 className="catalog-card-title">{item.name}</h2>
                          {subtitle && <p className="catalog-card-subtitle">{subtitle}</p>}
                        </div>
                        {item.archived && <span className="catalog-badge catalog-badge-archived">مؤرشف</span>}
                      </div>
                      <dl className="catalog-card-codes">
                        <div className="catalog-code-item">
                          <dt>كود الصنف</dt>
                          <dd><bdi>{item.sku}</bdi></dd>
                        </div>
                        {item.barcode && (
                          <div className="catalog-code-item">
                            <dt>الباركود</dt>
                            <dd><bdi>{item.barcode}</bdi></dd>
                          </div>
                        )}
                      </dl>
                      <div className="catalog-card-metrics">
                        <div className="catalog-card-price">
                          <span className="catalog-metric-label">سعر البيع</span>
                          <strong>{formatMoney(item.priceMinor)}</strong>
                        </div>
                        <div className="catalog-card-stock">
                          <span className="catalog-metric-label">المتاح</span>
                          <span className={isLowStock ? "stock stock-low" : "stock"}>
                            {formatQuantity(item.stockQuantity)}
                            {isLowStock && " · يحتاج توريد"}
                          </span>
                        </div>
                      </div>
                      {isOwner && (
                        <div className="catalog-card-footer">
                          <details name="stock-actions">
                            <summary className="button quiet stock-summary" aria-label={`إجراءات ${item.name}`}>
                              إجراءات <ChevronDown size={16} aria-hidden="true" />
                            </summary>
                            <div className="stock-actions">
                              {!item.archived && <button className="button secondary" type="button" disabled={!canEdit} onClick={() => {
                                setNotice("");
                                setEditor({ type: "receipt", item });
                              }}>توريد</button>}
                              {!item.archived && <button className="button secondary" type="button" disabled={!canEdit} onClick={() => {
                                setNotice("");
                                setEditor({ type: "adjustment", item });
                              }}>تسوية</button>}
                              <button className="button secondary" type="button" disabled={!canEdit} onClick={() => {
                                setNotice("");
                                setEditor({ type: "edit", item });
                              }}>تعديل</button>
                              <button className="button secondary" type="button" disabled={!canEdit}
                                onClick={() => setHistory(item)}>سجل المخزون</button>
                            </div>
                          </details>
                        </div>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="empty-state" role="status">
            <PackageOpen size={28} aria-hidden="true" />
            <p>{loading ? "جاري تحميل الأصناف…" : loadError ? "الأصناف غير متاحة حالياً." :
              normalizedQuery ? "مفيش أصناف مطابقة للبحث." : "المخزون فاضي."}</p>
            {!normalizedQuery && canEdit && <span>ضيف أول صنف وبعدها سجّل الكمية المورّدة.</span>}
          </div>
        )}
      </section>

      {editor && <CatalogEditor token={token} editor={editor} onSave={saveItem} onClose={() => setEditor(null)} />}
      {history && <StockHistory token={token} item={history} onClose={() => setHistory(undefined)} />}
    </main>
  );
}

function CatalogEditor({ editor, onSave, onClose, token }: {
  token: string;
  editor: Editor;
  onSave: (item: CatalogItem) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const initialType = editor.type === "edit" ? (editor.item.imageType ?? null) : null;
  const initialData = editor.type === "edit" ? (editor.item.imageData ?? null) : null;
  const [selectedType, setSelectedType] = useState<"builtin" | "custom" | null>(initialType);
  const [selectedData, setSelectedData] = useState<string | null>(initialData);
  const [imageModified, setImageModified] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const labels = {
    create: { title: "إضافة صنف", action: "حفظ الصنف" },
    edit: { title: "تعديل صنف", action: "حفظ التعديلات" },
    adjustment: { title: "تسوية المخزون", action: "حفظ الحركة" },
    receipt: { title: "توريد مخزون", action: "تسجيل التوريد" },
  };
  const { title, action } = labels[editor.type];

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || processingImage) return;
    submitting.current = true;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      if (editor.type === "create") {
        onSave(await catalogApi.create(token, {
          name: formText(data, "name"),
          brand: formText(data, "brand"),
          label: formText(data, "label"),
          sku: formText(data, "sku"),
          barcode: formText(data, "barcode"),
          priceMinor: moneyInMinorUnits(formText(data, "price")),
          reorderLevel: Number(formText(data, "reorderLevel")),
          imageType: selectedType,
          imageData: selectedData,
        }));
      } else if (editor.type === "edit") {
        onSave(await catalogApi.update(token, {
          variantId: editor.item.id,
          priceMinor: moneyInMinorUnits(formText(data, "price")),
          archived: data.has("archive"),
          updateImage: imageModified,
          imageType: selectedType,
          imageData: selectedData,
        }));
      } else {
        const movement = {
          variantId: editor.item.id,
          quantity: Number(formText(data, "quantity")),
          note: formText(data, "note"),
        };
        const saveStock = editor.type === "receipt" ? catalogApi.receive : catalogApi.adjust;
        onSave(await saveStock(token, movement));
      }
    } catch (failure) {
      setError(catalogError(failure));
      setPending(false);
      submitting.current = false;
    }
  }

  function handleImageChange(type: "builtin" | "custom" | null, data: string | null) {
    setSelectedType(type);
    setSelectedData(data);
    setImageModified(true);
  }

  return (
    <dialog ref={dialog} className="editor" aria-labelledby="editor-title" onCancel={(event) => {
      event.preventDefault();
      if (!submitting.current) onClose();
    }}>
      <div className="editor-header">
        <h2 id="editor-title">{title}</h2>
        <button className="button icon-button" type="button" aria-label="إغلاق" onClick={onClose} disabled={pending}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={save} aria-labelledby="editor-title">
        <div className="editor-fields">
          {editor.type === "create" ? (
            <>
              <label>اسم المنتج *<input name="name" required maxLength={120} autoFocus /></label>
              <label>الماركة<input name="brand" maxLength={120} /></label>
              <label>الدرجة أو الحجم<input name="label" maxLength={120} /></label>
              <label>كود الصنف *<input name="sku" required maxLength={64} dir="auto" spellCheck={false} /></label>
              <label>الباركود<input name="barcode" maxLength={64} dir="ltr" inputMode="numeric" spellCheck={false} /></label>
              <PriceInput />
              <label>تنبيه عند كمية
                <input name="reorderLevel" type="number" min={0} max={maxQuantity} step={1} defaultValue={0} />
              </label>
              <ImagePicker
                imageType={selectedType}
                imageData={selectedData}
                processing={processingImage}
                onProcessing={setProcessingImage}
                onChange={handleImageChange}
                onError={setError}
              />
            </>
          ) : editor.type === "edit" ? (
            <>
              <p className="full-width receipt-item">{editor.item.name} · <bdi>{editor.item.sku}</bdi></p>
              <PriceInput initialMinor={editor.item.priceMinor} />
              <label className="full-width archive-filter">
                <input name="archive" type="checkbox" defaultChecked={editor.item.archived} /> أرشفة الصنف
              </label>
              <ImagePicker
                imageType={selectedType}
                imageData={selectedData}
                processing={processingImage}
                onProcessing={setProcessingImage}
                onChange={handleImageChange}
                onError={setError}
              />
            </>
          ) : (
            <>
              <p className="full-width receipt-item">
                {editor.item.name}{editor.item.label && ` · ${editor.item.label}`} · <bdi>{editor.item.sku}</bdi>
              </p>
              <label>{editor.type === "adjustment" ? "التغيير (+ زيادة / − خصم) *" : "الكمية المورّدة *"}
                <input name="quantity" type="number" min={editor.type === "adjustment" ? -editor.item.stockQuantity : 1}
                  max={maxQuantity - editor.item.stockQuantity} required step={1} autoFocus />
              </label>
              <label className="full-width">{editor.type === "adjustment" ? "سبب التسوية *" : "ملاحظة"}
                <textarea name="note" maxLength={240} required={editor.type === "adjustment"} rows={2} />
              </label>
            </>
          )}
        </div>
        {error && <p className="message error" role="alert">{error}</p>}
        <div className="editor-actions">
          <button className="button primary" type="submit" disabled={pending || processingImage}>
            {pending ? "جاري الحفظ…" : action}
          </button>
          <button className="button secondary" type="button" onClick={onClose} disabled={pending}>إلغاء</button>
        </div>
      </form>
    </dialog>
  );
}

function ImagePicker({
  imageType,
  imageData,
  processing,
  onProcessing,
  onChange,
  onError,
}: {
  imageType: "builtin" | "custom" | null;
  imageData: string | null;
  processing: boolean;
  onProcessing: (processing: boolean) => void;
  onChange: (type: "builtin" | "custom" | null, data: string | null) => void;
  onError: (err: string) => void;
}) {
  return (
    <div className="full-width image-field-group">
      <div className="image-field-header">
        <span>صورة الصنف (اختياري)</span>
        {imageType && (
          <button
            type="button"
            className="button quiet clear-image-button"
            disabled={processing}
            onClick={() => onChange(null, null)}
          >
            حذف الصورة
          </button>
        )}
      </div>
      <div className="image-picker-row">
        <div className="image-preview-wrapper" title="معاينة الصورة">
          <VariantThumbnail imageType={imageType} imageData={imageData} size="large" />
        </div>
        <div className="builtin-palette" role="group" aria-label="صور مستحضرات التجميل الجاهزة">
          {BUILTIN_COSMETICS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`builtin-option-button ${imageType === "builtin" && imageData === opt.id ? "active" : ""}`}
              title={opt.label}
              aria-label={opt.label}
              aria-pressed={imageType === "builtin" && imageData === opt.id}
              disabled={processing}
              onClick={() => onChange("builtin", opt.id)}
            >
              <span
                className="variant-thumbnail variant-thumbnail-sprite"
                data-icon={opt.id}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
        <label className="button secondary upload-photo-button">
          <Upload size={16} aria-hidden="true" />
          <span>رفع صورة خاصة</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={processing}
            className="visually-hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              event.target.value = "";
              onProcessing(true);
              try {
                const webp = await resizeImageToWebP(file, 256);
                onChange("custom", webp);
              } catch (err) {
                onError(err instanceof Error ? err.message : "تعذر معالجة الصورة");
              } finally {
                onProcessing(false);
              }
            }}
          />
        </label>
      </div>
    </div>
  );
}

function PriceInput({ initialMinor }: { initialMinor?: number }) {
  return <label>سعر البيع بالجنيه *
    <input name="price" type="text" dir="ltr" inputMode="decimal" required pattern={moneyPattern}
      defaultValue={initialMinor === undefined ? undefined : (initialMinor / 100).toFixed(2)} placeholder="125.50" />
  </label>;
}

function StockHistory({ token, item, onClose }: { token: string; item: CatalogItem; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<StockMovement[]>([]);
  const [request, setRequest] = useState<{ before: number | null }>({ before: null });
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let current = true;
    catalogApi.history(token, item.id, request.before).then(
      (movements) => {
        if (!current) return;
        setRows((existing) => request.before === null ? movements : [...existing, ...movements]);
        setMore(movements.length === 50);
        setLoading(false);
      },
      (failure: unknown) => {
        if (!current) return;
        setError(catalogError(failure));
        setLoading(false);
      },
    );
    return () => { current = false; };
  }, [token, item.id, request]);

  return <dialog className="editor history-editor" aria-labelledby="history-title" ref={dialog} onCancel={(event) => {
    event.preventDefault();
    onClose();
  }}>
    <div className="editor-header">
      <div>
        <h2 id="history-title">سجل المخزون</h2>
        <p>{item.name} · <bdi>{item.sku}</bdi></p>
      </div>
      <button className="button icon-button" type="button" aria-label="إغلاق" onClick={onClose}><X size={20} aria-hidden="true" /></button>
    </div>
    {rows.length > 0 && <div className="table-region" role="region" aria-labelledby="history-title" tabIndex={0}>
      <table>
        <thead><tr>
          <th scope="col">الحركة</th><th scope="col">تغيير الكمية</th><th scope="col">التوقيت</th>
          <th scope="col">المستخدم</th><th scope="col">الملاحظة</th>
        </tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <th scope="row">{movementLabels[row.kind]}</th>
          <td>{row.quantityDelta > 0 ? "+" : ""}{formatQuantity(row.quantityDelta)}</td>
          <td>{time.format(new Date(row.recordedAt.replace(" ", "T") + "Z"))}</td>
          <td>{row.operator ?? "—"}</td>
          <td>{row.note || "—"}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {loading && <p className="muted" role="status">جاري تحميل الحركات…</p>}
    {error && <p className="message error" role="alert">{error}</p>}
    {!loading && !error && rows.length === 0 && <p className="muted">مفيش حركات للصنف ده.</p>}
    {!loading && (more || error) && <button className="button secondary" type="button" onClick={() => {
      setLoading(true);
      setError("");
      setRequest({ before: rows.at(-1)?.id ?? null });
    }}>{error ? "إعادة المحاولة" : "عرض حركات أقدم"}</button>}
  </dialog>;
}
