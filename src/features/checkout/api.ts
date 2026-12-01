import { invoke } from "@tauri-apps/api/core";

type SaleLine = { variantId: number; quantity: number };
type SaleInput = { requestId: string; tenderMinor: number; lines: SaleLine[] };
export type Receipt = {
  saleId: number;
  reference: string;
  totalMinor: number;
  tenderMinor: number;
  changeMinor: number;
  soldAt: string;
  lines: (SaleLine & { description: string; unitPriceMinor: number })[];
  void: { operatorId: number; reason: string; voidedAt: string } | null;
};
export const checkoutApi = {
  completeSale: (token: string, input: SaleInput) => invoke<Receipt>("checkout_complete_sale", { token, input }),
  receipt: (token: string, saleId: number) => invoke<Receipt>("checkout_receipt", { token, saleId }),
  voidSale: (token: string, saleId: number, reason: string) =>
    invoke<Receipt>("checkout_void_sale", { token, saleId, reason }),
};

export function checkoutError(error: unknown) {
  switch (error) {
    case "invalid_input": return "راجع بيانات العملية وحاول مرة تانية.";
    case "unknown_variant":
    case "insufficient_stock": return "الرصيد المتاح لصنف في السلة غير كافٍ.";
    case "insufficient_tender": return "المبلغ المدفوع أقل من الإجمالي.";
    case "request_conflict": return "بيانات المحاولة تغيرت. راجع الإيصال قبل تسجيل بيع جديد.";
    case "sale_not_found": return "الإيصال ده مش موجود.";
    case "already_voided": return "البيع ده اتلغى بالفعل.";
    case "owner_required":
    case "unauthorized": return "العملية دي محتاجة صلاحية.";
    case "license_required": return "تفعيل Flowery مطلوب.";
    default: return "حصلت مشكلة في تسجيل العملية. راجع البيانات وحاول مرة تانية.";
  }
}
