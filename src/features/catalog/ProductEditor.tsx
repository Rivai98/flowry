import { ScrollArea } from "../../shared/ScrollArea";
import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { moneyInMinorUnits, moneyPattern } from "../../shared/format";
import { catalogApi, catalogError } from "./api";
import type { CatalogItem, ProductDetail, ProductVariantInput } from "./api";
import { ImagePicker } from "./CatalogImages";

type ImageValue = { imageType: "builtin" | "custom" | null; imageData: string | null };
type VariantDraft = ProductVariantInput & { key: number };
type EditorMode = { type: "create" } | { type: "addVariant"; product: ProductDetail };
const maxQuantity = 999_999_999;
const moneyInputPattern = /^[0-9]{0,7}(?:\.[0-9]{0,2})?$/;

function blankVariant(key: number, sku = ""): VariantDraft {
  return { key, label: "", sku, skuGenerated: true, barcode: null, priceMinor: 0, reorderLevel: 0, openingQuantity: null, imageType: null, imageData: null };
}

function newRequestId() {
  return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ProductEditor({ token, mode, onCreated, onAdded, onClose, backLabel }: {
  token: string;
  mode: EditorMode;
  onCreated: (product: ProductDetail) => void;
  onAdded: (variant: CatalogItem) => void;
  onClose: () => void;
  backLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const request = useRef<{ payload: string; id: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [addingVariant, setAddingVariant] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [productImage, setProductImage] = useState<ImageValue>({ imageType: null, imageData: null });
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([blankVariant(1)]);
  const [nextKey, setNextKey] = useState(2);

  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);
  useEffect(() => {
    catalogApi.suggestSkus(token, 1).then(([sku]) => {
      if (sku) setVariants((rows) => rows.map((row) => row.key === 1 && row.skuGenerated ? { ...row, sku } : row));
    })
      .catch((failure: unknown) => setError(catalogError(failure)));
  }, [token]);

  function updateVariant(key: number, update: Partial<VariantDraft>) {
    setVariants((rows) => rows.map((row) => row.key === key ? { ...row, ...update } : row));
  }

  async function addRow() {
    if (addingVariant || variants.length >= 20) return;
    setAddingVariant(true);
    setError("");
    try {
      const [sku] = await catalogApi.suggestSkus(token, 1);
      if (!sku) throw new Error("تعذر اقتراح كود للصنف.");
      setVariants((rows) => [...rows, blankVariant(nextKey, sku)]);
      setNextKey((key) => key + 1);
    } catch (failure) { setError(failure instanceof Error ? failure.message : catalogError(failure)); }
    finally { setAddingVariant(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || processingImage) return;
    const activeVariants = creating && !hasVariants ? variants.slice(0, 1) : variants;
    const payloadVariants = activeVariants.map(({ key, ...row }) => row);
    const serialized = mode.type === "create"
      ? JSON.stringify({ name: name.trim(), brand: brand.trim(), imageType: productImage.imageType, imageData: productImage.imageData, variants: payloadVariants })
      : JSON.stringify({ productId: mode.product.id, variant: payloadVariants[0] });
    if (request.current?.payload !== serialized) request.current = { payload: serialized, id: newRequestId() };
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      if (mode.type === "create") {
        onCreated(await catalogApi.createProduct(token, {
          requestId: request.current.id,
          name: name.trim(),
          brand: brand.trim(),
          imageType: productImage.imageType,
          imageData: productImage.imageData,
          variants: payloadVariants,
        }));
      } else {
        const variant = payloadVariants[0];
        if (!variant) throw new Error("invalidInput");
        onAdded(await catalogApi.addProductVariant(token, { requestId: request.current.id, productId: mode.product.id, variant }));
      }
    } catch (failure) {
      setError(catalogError(failure));
      setPending(false);
      submitting.current = false;
    }
  }

  const creating = mode.type === "create";
  const title = creating ? "إضافة بضاعة" : `إضافة درجة أو حجم · ${mode.product.name}`;
  const inheritedImage = creating ? productImage : mode.product;
  function dismiss() {
    dialog.current?.close();
    onClose();
  }

  return <dialog ref={dialog} className="editor product-editor" aria-labelledby="product-editor-title" onCancel={(event) => { event.preventDefault(); if (!submitting.current) dismiss(); }}>
    <div className="editor-header"><h2 id="product-editor-title">{title}</h2>
      <button className="button secondary" type="button" aria-label={backLabel ?? "إغلاق"} disabled={pending} onClick={dismiss}>{backLabel ?? <X size={20} aria-hidden="true" />}</button></div>
    <ScrollArea as="form" className="editor-body" onSubmit={save} aria-labelledby="product-editor-title">
      {creating && <div className="editor-fields product-fields">
        <label>اسم المنتج *<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} autoFocus /></label>
        <ImagePicker imageType={productImage.imageType} imageData={productImage.imageData} processing={processingImage} onProcessing={setProcessingImage}
          onChange={(imageType, imageData) => setProductImage({ imageType, imageData })} onError={setError} title="الصورة الرئيسية للمنتج (اختياري)" />
        <details className="variant-extra-details"><summary>تفاصيل المنتج</summary><label>الماركة<input maxLength={120} value={brand} onChange={(event) => setBrand(event.target.value)} /></label></details>
      </div>}
      <section className="product-variants-editor" aria-labelledby="variant-fields-title">
        {creating && <label className="archive-filter variant-toggle"><input type="checkbox" checked={hasVariants} onChange={(event) => setHasVariants(event.target.checked)} /> له درجات أو أحجام</label>}
        {(!creating || hasVariants) && <div className="product-variants-heading"><h3 id="variant-fields-title">الدرجات والأحجام</h3>
          {creating && <button className="button secondary" type="button" onClick={addRow} disabled={pending || addingVariant || variants.length >= 20}><Plus size={16} aria-hidden="true" /> إضافة درجة أو حجم</button>}
        </div>}
        {variants.slice(0, creating && !hasVariants ? 1 : variants.length).map((variant, index) => <fieldset className="variant-editor-row" key={variant.key}>
          {creating && hasVariants && variants.length > 1 && <legend>درجة أو حجم {index + 1}</legend>}
          <div className="editor-fields product-fields">
            {(!creating || hasVariants) && <label>الدرجة أو الحجم{hasVariants && " *"}<input required={hasVariants} maxLength={120} value={variant.label} onChange={(event) => updateVariant(variant.key, { label: event.target.value })} autoFocus={!creating && index === 0} /></label>}
            <label>سعر البيع بالجنيه *<input type="text" dir="ltr" inputMode="decimal" required pattern={moneyPattern} value={variant.priceMinor ? (variant.priceMinor / 100).toFixed(2) : ""} placeholder="125.50" onChange={(event) => {
              const value = event.target.value;
              if (moneyInputPattern.test(value)) updateVariant(variant.key, { priceMinor: value === "" ? 0 : moneyInMinorUnits(value) });
            }} /></label>
            {creating && <label>الكمية عند الإضافة<input type="number" min={0} max={maxQuantity} step={1} value={variant.openingQuantity ?? ""} onChange={(event) => updateVariant(variant.key, { openingQuantity: event.target.value === "" ? null : Number(event.target.value) })} /></label>}
            <details className="variant-extra-details"><summary>تفاصيل إضافية</summary><div className="editor-fields product-fields">
              <label>كود الصنف *<input required maxLength={64} dir="auto" spellCheck={false} value={variant.sku} onChange={(event) => updateVariant(variant.key, { sku: event.target.value, skuGenerated: false })} /></label>
              <label>الباركود<input maxLength={64} dir="ltr" inputMode="numeric" spellCheck={false} value={variant.barcode ?? ""} onChange={(event) => updateVariant(variant.key, { barcode: event.target.value || null })} /></label>
              <label>تنبيه عند كمية<input type="number" min={0} max={maxQuantity} step={1} value={variant.reorderLevel} onChange={(event) => updateVariant(variant.key, { reorderLevel: Number(event.target.value) })} /></label>
              <ImagePicker imageType={variant.imageType ?? inheritedImage.imageType} imageData={variant.imageType ? variant.imageData : inheritedImage.imageData}
                showClearButton={variant.imageType !== null} clearLabel="استخدام صورة المنتج" processing={processingImage} onProcessing={setProcessingImage}
                onChange={(imageType, imageData) => updateVariant(variant.key, { imageType, imageData })} onError={setError}
                title="صورة خاصة (اختياري · الفارغ يستخدم صورة المنتج)" />
            </div></details>
          </div>
          {creating && variants.length > 1 && <button className="button quiet remove-variant" type="button" disabled={pending} aria-label={`حذف الصنف ${index + 1}`} onClick={() => setVariants((rows) => rows.filter(({ key }) => key !== variant.key))}><Trash2 size={16} aria-hidden="true" /> حذف الصنف</button>}
        </fieldset>)}
      </section>
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="editor-actions"><button className="button primary" type="submit" disabled={pending || processingImage}>{pending ? "جاري الحفظ…" : creating ? "حفظ المنتج" : "حفظ الصنف"}</button>
        <button className="button secondary" type="button" disabled={pending} onClick={dismiss}>{backLabel ?? "إلغاء"}</button></div>
    </ScrollArea>
  </dialog>;
}

export function ProductPhotoEditor({ token, product, onSaved, onClose, backLabel }: {
  token: string;
  product: ProductDetail;
  onSaved: (product: ProductDetail) => void;
  onClose: () => void;
  backLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState<ImageValue>({ imageType: product.imageType, imageData: product.imageData });
  const [processing, setProcessing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || processing) return;
    setPending(true);
    try { onSaved(await catalogApi.updateProductImage(token, { productId: product.id, ...image })); }
    catch (failure) { setError(catalogError(failure)); setPending(false); }
  }
  return <dialog ref={dialog} className="editor" aria-labelledby="product-photo-title" onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}>
    <div className="editor-header"><h2 id="product-photo-title">صورة المنتج الرئيسية</h2><button className="button secondary" type="button" disabled={pending} aria-label={backLabel ?? "إغلاق"} onClick={onClose}>{backLabel ?? <X size={20} aria-hidden="true" />}</button></div>
    <ScrollArea as="form" className="editor-body" onSubmit={save} aria-labelledby="product-photo-title"><div className="editor-fields"><ImagePicker imageType={image.imageType} imageData={image.imageData} processing={processing} onProcessing={setProcessing}
      onChange={(imageType, imageData) => setImage({ imageType, imageData })} onError={setError} title="الصورة الرئيسية (اختياري)" /></div>
      {error && <p className="message error" role="alert">{error}</p>}<div className="editor-actions"><button className="button primary" type="submit" disabled={pending || processing}>{pending ? "جاري الحفظ…" : "حفظ الصورة"}</button>
      <button className="button secondary" type="button" onClick={onClose} disabled={pending}>{backLabel ?? "إلغاء"}</button></div></ScrollArea>
  </dialog>;
}
