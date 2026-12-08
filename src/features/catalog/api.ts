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

export type ProductSummary = {
  id: number;
  name: string;
  brand: string;
  variantCount: number;
  activeVariantCount: number;
  imageType: "builtin" | "custom" | null;
  imageData: string | null;
  simplePriceMinor: number | null;
  simpleStockQuantity: number | null;
  matchedVariantId: number | null;
};

export type ProductDetail = Omit<ProductSummary, "variantCount" | "matchedVariantId" | "simplePriceMinor" | "simpleStockQuantity"> & {
  variants: CatalogItem[];
};

export type ExactCodeResolution = {
  status: "found" | "archived" | "missing" | "ambiguous";
  productId: number | null;
  item: CatalogItem | null;
};

export type CheckoutVariant = {
  id: number;
  productId: number;
  name: string;
  brand: string;
  label: string;
  sku: string;
  barcode: string | null;
  priceMinor: number;
  stockQuantity: number;
  reorderLevel: number;
};

export type CheckoutVariantQuery = {
  search?: string;
  inStockOnly?: boolean;
  offset?: number;
  limit?: number;
};

export type ProductVariantInput = {
  label: string;
  sku: string;
  skuGenerated: boolean;
  barcode: string | null;
  priceMinor: number;
  reorderLevel: number;
  openingQuantity: number | null;
  imageType: "builtin" | "custom" | null;
  imageData: string | null;
};

export type ProductInput = {
  requestId: string;
  name: string;
  brand: string;
  imageType: "builtin" | "custom" | null;
  imageData: string | null;
  variants: ProductVariantInput[];
};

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

type AddProductVariant = {
  requestId: string;
  productId: number;
  variant: ProductVariantInput;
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
  update: (token: string, change: CatalogChange) => invoke<CatalogItem>("catalog_update", { token, change }),
  receive: (token: string, receipt: StockReceipt) => invoke<CatalogItem>("stock_receive", { token, receipt }),
  adjust: (token: string, adjustment: StockReceipt) => invoke<CatalogItem>("stock_adjust", { token, adjustment }),
  history: (token: string, variantId: number, beforeId: number | null) =>
    invoke<StockMovement[]>("stock_history", { token, variantId, beforeId }),
  products: (token: string, search: string, offset: number, limit = 50, includeArchived = false) =>
    invoke<ProductSummary[]>("catalog_products", { token, search, offset, limit, includeArchived }),
  checkoutVariants: (token: string, query: CheckoutVariantQuery = {}) =>
    invoke<CheckoutVariant[]>("catalog_checkout_variants", { token, query }),
  resolveCode: (token: string, code: string) =>
    invoke<ExactCodeResolution>("catalog_resolve_code", { token, code }),
  productDetail: (token: string, productId: number) =>
    invoke<ProductDetail>("catalog_product_detail", { token, productId }),
  suggestSkus: (token: string, count: number) =>
    invoke<string[]>("catalog_sku_suggest", { token, count }),
  createProduct: (token: string, product: ProductInput) =>
    invoke<ProductDetail>("catalog_create_product", { token, product }),
  addProductVariant: (token: string, input: AddProductVariant) =>
    invoke<CatalogItem>("catalog_add_variant", { token, input }),
  updateProductImage: (token: string, change: { productId: number; imageType: ProductInput["imageType"]; imageData: string | null }) =>
    invoke<ProductDetail>("catalog_product_update_image", { token, change }),
};

export function catalogError(error: unknown) {
  switch (error) {
    case "invalidInput":
      return "راجع البيانات المطلوبة وحاول مرة تانية.";
    case "duplicateIdentifier":
      return "كود الصنف أو الباركود مستخدم بالفعل.";
    case "requestConflict":
      return "تعذر إعادة استخدام طلب حفظ تغيّرت بياناته. غيّر البيانات ثم حاول مرة تانية.";
    case "itemUnavailable":
      return "الصنف ده مش موجود في المخزون.";
    case "itemArchived":
      return "الصنف مؤرشف. أعد تفعيله لتسجيل حركة مخزون.";
    case "stockLimit":
      return "الكمية هتتجاوز الحد المسموح لرصيد الصنف.";
    case "insufficientStock":
      return "الكمية المطلوب خصمها أكبر من رصيد الصنف.";
    case "licenseRequired":
      return "تفعيل Flowery مطلوب.";
    case "unauthorized":
      return "العملية دي محتاجة صلاحية. سجل الدخول تاني لو الجلسة انتهت.";
    default:
      return "حصلت مشكلة في قراءة أو حفظ البيانات. حاول مرة تانية.";
  }
}
