import { invoke } from "@tauri-apps/api/core";

export type CatalogItem = {
  id: number;
  name: string;
  brand: string;
  label: string;
  sku: string;
  barcode: string | null;
  priceMinor: number;
  stockQuantity: number;
  reorderLevel: number;
  archived: boolean;
  imageType?: "builtin" | "custom" | null;
  imageData?: string | null;
};

type CreateItem = Omit<CatalogItem, "id" | "stockQuantity" | "barcode" | "archived"> & { barcode: string };
type CatalogChange = {
  variantId: number;
  priceMinor: number;
  archived: boolean;
  imageType?: "builtin" | "custom" | null;
  imageData?: string | null;
  updateImage?: boolean;
};

type StockReceipt = {
  variantId: number;
  quantity: number;
  note: string;
};

export type StockMovement = {
  id: number;
  kind: "receipt" | "adjustment" | "sale" | "void";
  quantityDelta: number;
  note: string;
  recordedAt: string;
  operator: string | null;
};

export const catalogApi = {
  list: (token: string, includeImages = true) => invoke<CatalogItem[]>("catalog_list", { token, includeImages }),
  create: (token: string, item: CreateItem) => invoke<CatalogItem>("catalog_create", { token, item }),
  update: (token: string, change: CatalogChange) => invoke<CatalogItem>("catalog_update", { token, change }),
  receive: (token: string, receipt: StockReceipt) => invoke<CatalogItem>("stock_receive", { token, receipt }),
  adjust: (token: string, adjustment: StockReceipt) => invoke<CatalogItem>("stock_adjust", { token, adjustment }),
  history: (token: string, variantId: number, beforeId: number | null) =>
    invoke<StockMovement[]>("stock_history", { token, variantId, beforeId }),
};

export function catalogError(error: unknown) {
  switch (error) {
    case "invalidInput":
      return "راجع البيانات المطلوبة وحاول مرة تانية.";
    case "duplicateIdentifier":
      return "كود الصنف أو الباركود مستخدم بالفعل.";
    case "itemUnavailable":
      return "الصنف ده مش موجود في المخزون.";
    case "itemArchived":
      return "الصنف مؤرشف. أعد تفعيله لتسجيل حركة مخزون.";
    case "stockLimit":
      return "الكمية هتتجاوز الحد المسموح لرصيد الصنف.";
    case "insufficientStock":
      return "الكمية المطلوب خصمها أكبر من رصيد الصنف.";
    case "unauthorized":
      return "العملية دي محتاجة صلاحية. سجل الدخول تاني لو الجلسة انتهت.";
    default:
      return "حصلت مشكلة في قراءة أو حفظ البيانات. حاول مرة تانية.";
  }
}
