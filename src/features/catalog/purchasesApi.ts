import { invoke } from "@tauri-apps/api/core";

export type SupplierInput = {
  name: string;
  phone?: string | null;
  notes?: string | null;
};

export type Supplier = {
  id: number;
  name: string;
  phone: string;
  notes: string;
  archived: boolean;
  createdAt: string;
};

export type PurchaseInvoiceLineInput = {
  variantId: number;
  quantity: number;
  costMinor: number;
};

export type PurchaseInvoiceInput = {
  requestId: string;
  supplierId: number;
  invoiceRef: string;
  lines: PurchaseInvoiceLineInput[];
};

export type PurchaseInvoiceLine = {
  variantId: number;
  description: string;
  sku: string;
  quantity: number;
  costMinor: number;
  lineTotalMinor: number;
};

export type PurchaseInvoice = {
  invoiceId: number;
  supplierId: number;
  supplierName: string;
  operatorId: number;
  invoiceRef: string;
  requestId: string;
  totalCostMinor: number;
  receivedAt: string;
  lines: PurchaseInvoiceLine[];
};

export const purchasesApi = {
  listSuppliers: (token: string, includeArchived = false) =>
    invoke<Supplier[]>("purchases_list_suppliers", { token, includeArchived }),
  createSupplier: (token: string, input: SupplierInput) =>
    invoke<Supplier>("purchases_create_supplier", { token, input }),
  receiveInvoice: (token: string, input: PurchaseInvoiceInput) =>
    invoke<PurchaseInvoice>("purchases_receive_invoice", { token, input }),
  getInvoice: (token: string, invoiceId: number) =>
    invoke<PurchaseInvoice>("purchases_get_invoice", { token, invoiceId }),
};

export function purchaseError(error: unknown): string {
  switch (error) {
    case "invalid_input":
      return "راجع بيانات المورد والفاتورة والأصناف وحاول مرة تانية.";
    case "supplier_not_found":
      return "المورد المحدد غير موجود.";
    case "archived_supplier":
      return "المورد المحدد مؤرشف ولا يمكن تسجيل فاتورة عليه.";
    case "supplier_conflict":
      return "يوجد مورد مسجل بنفس الاسم بالفعل.";
    case "unknown_variant":
      return "أحد الأصناف المحددة غير موجود في المخزون.";
    case "archived_variant":
      return "أحد الأصناف المحددة مؤرشف. أعد تفعيله أولاً لتسجيل توريد.";
    case "stock_limit":
      return "الكمية المورّدة ستتجاوز الحد الأقصى المسموح لرصيد الصنف.";
    case "request_conflict":
      return "تغيّرت بيانات الفاتورة عن الطلب السابق. أعد المحاولة بطلب جديد.";
    case "invoice_not_found":
      return "فاتورة الشراء غير موجودة.";
    case "owner_required":
      return "تسجيل الموردين وفواتير الشراء متاح لصاحب المحل فقط.";
    case "unauthorized":
      return "العملية دي محتاجة صلاحية. سجل الدخول تاني لو الجلسة انتهت.";
    case "license_required":
      return "تفعيل Flowery مطلوب.";
    case "storage":
      return "تعذر حفظ بيانات الشراء في قاعدة البيانات. حاول مرة تانية.";
    default:
      return "حصلت مشكلة أثناء تنفيذ عملية الشراء. حاول مرة تانية.";
  }
}
