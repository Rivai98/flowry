import { Sparkles, Upload } from "lucide-react";
import { BUILTIN_COSMETICS } from "./imageOptions";

function resolveBuiltinCosmetic(imageData: string) {
  const normalized = imageData.replace("-", "_");
  const option = BUILTIN_COSMETICS.find((c) => c.id === normalized);
  return { normalized, option, label: option?.label ?? "صورة الصنف" };
}

export function VariantThumbnail({
  imageType,
  imageData,
  size = "normal",
  lazy = false,
}: {
  imageType?: "builtin" | "custom" | null;
  imageData?: string | null;
  size?: "normal" | "large";
  lazy?: boolean;
}) {
  const sizeClass = size === "large" ? "variant-thumbnail-large" : "";
  const icon = imageType === "builtin" && imageData ? resolveBuiltinCosmetic(imageData).option : null;
  if (icon && !lazy) {
    return <span className={`variant-thumbnail variant-thumbnail-sprite ${sizeClass}`} data-icon={icon.id} role="img" aria-label={icon.label} title={icon.label} />;
  }
  const source = icon ? "/product-images/cosmetics.webp" : imageType === "custom" ? imageData : null;
  return <span className={`variant-thumbnail variant-thumbnail-placeholder ${sizeClass}`} data-icon={icon?.id} aria-hidden="true"
    title={source ? undefined : "صورة غير محددة"}>
    <Sparkles size={size === "large" ? 22 : 16} />
    {source && <img key={source} src={source} alt="" loading="lazy" decoding="async"
      className={icon ? "variant-thumbnail-sheet" : "variant-thumbnail-image"}
      onError={(event) => { event.currentTarget.hidden = true; }} />}
  </span>;
}

export function CatalogCardMedia({ imageType, imageData }: { imageType?: "builtin" | "custom" | null; imageData?: string | null }) {
  if (imageType === "builtin" && imageData) {
    const { normalized, label } = resolveBuiltinCosmetic(imageData);
    return <span className="catalog-card-sprite variant-thumbnail-sprite" data-icon={normalized} role="img" aria-label={label} title={label} />;
  }
  if (imageType === "custom" && imageData) return <img src={imageData} alt="" className="catalog-card-image" loading="lazy" />;
  return <span className="catalog-card-fallback" aria-hidden="true"><Sparkles size={32} strokeWidth={1.6} /></span>;
}

export function resizeImageToWebP(file: File, maxDim = 256): Promise<string> {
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
          if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
          else { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("تعذر إنشاء مساحة الرسم")); return; }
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

export function ImagePicker({
  imageType,
  imageData,
  processing,
  onProcessing,
  onChange,
  onError,
  title = "صورة الصنف (اختياري)",
  showClearButton = Boolean(imageType),
  clearLabel = "حذف الصورة",
}: {
  imageType: "builtin" | "custom" | null;
  imageData: string | null;
  processing: boolean;
  onProcessing: (processing: boolean) => void;
  onChange: (type: "builtin" | "custom" | null, data: string | null) => void;
  onError: (err: string) => void;
  title?: string;
  showClearButton?: boolean;
  clearLabel?: string;
}) {
  return <div className="full-width image-field-group">
    <div className="image-field-header"><span>{title}</span>
      {showClearButton && <button type="button" className="button quiet clear-image-button" disabled={processing} onClick={() => onChange(null, null)}>{clearLabel}</button>}
    </div>
    <div className="image-picker-row">
      <div className="image-preview-wrapper" title="معاينة الصورة"><VariantThumbnail imageType={imageType} imageData={imageData} size="large" /></div>
      <div className="builtin-palette" role="group" aria-label="صور مستحضرات التجميل الجاهزة">
        {BUILTIN_COSMETICS.map((opt) => <button key={opt.id} type="button" className={`builtin-option-button ${imageType === "builtin" && imageData === opt.id ? "active" : ""}`} title={opt.label} aria-label={opt.label} aria-pressed={imageType === "builtin" && imageData === opt.id} disabled={processing} onClick={() => onChange("builtin", opt.id)}>
          <span className="variant-thumbnail variant-thumbnail-sprite" data-icon={opt.id} aria-hidden="true" />
        </button>)}
      </div>
      <label className="button secondary upload-photo-button"><Upload size={16} aria-hidden="true" /><span>رفع صورة خاصة</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={processing} className="visually-hidden" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          event.target.value = "";
          onProcessing(true);
          try { onChange("custom", await resizeImageToWebP(file, 256)); }
          catch (err) { onError(err instanceof Error ? err.message : "تعذر معالجة الصورة"); }
          finally { onProcessing(false); }
        }} />
      </label>
    </div>
  </div>;
}
