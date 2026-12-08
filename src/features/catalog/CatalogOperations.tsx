import { ScrollArea } from "../../shared/ScrollArea";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatQuantity, moneyInMinorUnits, moneyPattern } from "../../shared/format";
import { catalogApi, catalogError } from "./api";
import type { CatalogItem, StockMovement } from "./api";
import { ImagePicker } from "./CatalogImages";

export type ItemEditor = { type: "edit" | "receipt" | "adjustment"; item: CatalogItem };
const maxQuantity = 999_999_999;
const movementLabels: Record<StockMovement["kind"], string> = { receipt: "توريد", adjustment: "تسوية", sale: "بيع", void: "إلغاء بيع" };
const time = new Intl.DateTimeFormat("ar-EG", { dateStyle: "short", timeStyle: "short" });
const formText = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

export function CatalogEditor({ editor, token, inheritedImage, onSave, onClose, backLabel }: {
  editor: ItemEditor;
  token: string;
  inheritedImage?: { imageType: "builtin" | "custom" | null; imageData: string | null };
  onSave: (item: CatalogItem) => void;
  onClose: () => void;
  backLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [selectedType, setSelectedType] = useState<"builtin" | "custom" | null>(editor.item.imageType ?? null);
  const [selectedData, setSelectedData] = useState<string | null>(editor.item.imageData ?? null);
  const [imageModified, setImageModified] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const editing = editor.type === "edit";
  const title = editing ? "تعديل الصنف" : editor.type === "receipt" ? "توريد مخزون" : "تصحيح الكمية";
  const action = editing ? "حفظ التعديلات" : editor.type === "receipt" ? "تسجيل التوريد" : "حفظ الحركة";

  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || processingImage) return;
    submitting.current = true;
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const saved = editing
        ? await catalogApi.update(token, {
            variantId: editor.item.id,
            priceMinor: moneyInMinorUnits(formText(data, "price")),
            archived: data.has("archive"),
            updateImage: imageModified,
            imageType: selectedType,
            imageData: selectedData,
          })
        : await (editor.type === "receipt" ? catalogApi.receive : catalogApi.adjust)(token, {
            variantId: editor.item.id,
            quantity: Number(formText(data, "quantity")),
            note: formText(data, "note"),
          });
      onSave(saved);
    } catch (failure) {
      setError(catalogError(failure));
      setPending(false);
      submitting.current = false;
    }
  }

  return <dialog ref={dialog} className="editor" aria-labelledby="item-editor-title" onCancel={(event) => {
    event.preventDefault();
    if (!submitting.current) onClose();
  }}>
    <div className="editor-header"><h2 id="item-editor-title">{title}</h2>
      <button className="button icon-button" type="button" aria-label={backLabel ?? "إغلاق"} onClick={onClose} disabled={pending}><X size={20} aria-hidden="true" /></button>
    </div>
    <ScrollArea as="form" className="editor-body" onSubmit={save} aria-labelledby="item-editor-title">
      <div className="editor-fields">
        {editing ? <>
          <p className="full-width receipt-item">{editor.item.name}{editor.item.label && ` · ${editor.item.label}`} · <bdi>{editor.item.sku}</bdi></p>
          <label>سعر البيع بالجنيه *<input name="price" type="text" dir="ltr" inputMode="decimal" required pattern={moneyPattern} defaultValue={(editor.item.priceMinor / 100).toFixed(2)} placeholder="125.50" /></label>
          <label className="full-width archive-filter"><input name="archive" type="checkbox" defaultChecked={editor.item.archived} /> أرشفة الصنف</label>
          <ImagePicker imageType={selectedType ?? inheritedImage?.imageType ?? null} imageData={selectedType ? selectedData : inheritedImage?.imageData ?? null}
            title="صورة الصنف (امسحها لاستخدام صورة المنتج)" showClearButton={selectedType !== null} clearLabel="استخدام صورة المنتج" processing={processingImage} onProcessing={setProcessingImage}
            onChange={(type, data) => { setSelectedType(type); setSelectedData(data); setImageModified(true); }} onError={setError} />
        </> : <>
          <p className="full-width receipt-item">{editor.item.name}{editor.item.label && ` · ${editor.item.label}`} · <bdi>{editor.item.sku}</bdi></p>
          <label>{editor.type === "adjustment" ? "التغيير (+ زيادة / − خصم) *" : "الكمية المورّدة *"}
            <input name="quantity" type="number" min={editor.type === "adjustment" ? -editor.item.stockQuantity : 1} max={maxQuantity - editor.item.stockQuantity} required step={1} autoFocus />
          </label>
          <label className="full-width">{editor.type === "adjustment" ? "سبب تصحيح الكمية *" : "ملاحظة"}
            <textarea name="note" maxLength={240} required={editor.type === "adjustment"} rows={2} />
          </label>
        </>}
      </div>
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="editor-actions"><button className="button primary" type="submit" disabled={pending || processingImage}>{pending ? "جاري الحفظ…" : action}</button>
        <button className="button secondary" type="button" onClick={onClose} disabled={pending}>{backLabel ?? "إلغاء"}</button></div>
    </ScrollArea>
  </dialog>;
}

export function StockHistory({ token, item, onClose, backLabel }: { token: string; item: CatalogItem; onClose: () => void; backLabel?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<StockMovement[]>([]);
  const [request, setRequest] = useState<{ before: number | null }>({ before: null });
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);
  useEffect(() => {
    let current = true;
    catalogApi.history(token, item.id, request.before).then(
      (movements) => {
        if (!current) return;
        setRows((existing) => request.before === null ? movements : [...existing, ...movements]);
        setMore(movements.length === 50);
        setLoading(false);
      },
      (failure: unknown) => { if (current) { setError(catalogError(failure)); setLoading(false); } },
    );
    return () => { current = false; };
  }, [token, item.id, request]);

  return <dialog className="editor history-editor" aria-labelledby="history-title" ref={dialog} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="editor-header"><div><h2 id="history-title">سجل المخزون</h2><p>{item.name} · <bdi>{item.sku}</bdi></p></div>
      <button className="button secondary" type="button" aria-label={backLabel ?? "إغلاق"} onClick={onClose}>{backLabel ?? <X size={20} aria-hidden="true" />}</button></div>
    {rows.length > 0 && <ScrollArea axis="both" className="table-region" role="region" aria-labelledby="history-title"><table>
      <thead><tr><th scope="col">الحركة</th><th scope="col">تغيير الكمية</th><th scope="col">التوقيت</th><th scope="col">المستخدم</th><th scope="col">الملاحظة</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><th scope="row">{movementLabels[row.kind]}</th><td>{row.quantityDelta > 0 ? "+" : ""}{formatQuantity(row.quantityDelta)}</td>
        <td>{time.format(new Date(row.recordedAt.replace(" ", "T") + "Z"))}</td><td>{row.operator ?? "—"}</td><td>{row.note || "—"}</td></tr>)}</tbody>
    </table></ScrollArea>}
    {loading && <p className="muted" role="status">جاري تحميل الحركات…</p>}{error && <p className="message error" role="alert">{error}</p>}
    {!loading && !error && rows.length === 0 && <p className="muted">مفيش حركات للصنف ده.</p>}
    {!loading && (more || error) && <button className="button secondary" type="button" onClick={() => { setLoading(true); setError(""); setRequest({ before: rows.at(-1)?.id ?? null }); }}>{error ? "إعادة المحاولة" : "عرض حركات أقدم"}</button>}
  </dialog>;
}
