import { CheckCircle2, Plus, Trash2, UserPlus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney, formatQuantity, moneyInMinorUnits, moneyPattern } from "../../shared/format";
import { clearMatchingCode } from "../../shared/scanner/scannerCore";
import { ScannerInput } from "../../shared/scanner/ScannerInput";
import { useScannerInput } from "../../shared/scanner/useScannerInput";
import { catalogApi, catalogError } from "./api";
import type { CatalogItem, CheckoutVariant } from "./api";
import { purchaseError, purchasesApi } from "./purchasesApi";
import type { PurchaseInvoice, Supplier } from "./purchasesApi";

const maxAmount = 999_999_999;
const maxLines = 200;
const variantSearchLimit = 20;
const moneyInputPattern = /^[0-9]{1,7}(?:\.[0-9]{1,2})?$/;

type VariantOption = {
  id: number;
  name: string;
  brand: string;
  label: string;
  sku: string;
  barcode: string | null;
  stockQuantity: number;
};

type InvoiceLineDraft = {
  variant: VariantOption;
  quantity: string;
  cost: string;
};

type ReceiptConfirmation = {
  invoice: PurchaseInvoice;
  stockByVariantId: Record<number, number>;
};

function newRequestId(): string {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function fromCheckoutVariant(variant: CheckoutVariant): VariantOption {
  return {
    id: variant.id,
    name: variant.name,
    brand: variant.brand,
    label: variant.label,
    sku: variant.sku,
    barcode: variant.barcode,
    stockQuantity: variant.stockQuantity,
  };
}

function fromCatalogItem(item: CatalogItem): VariantOption {
  return {
    id: item.id,
    name: item.name,
    brand: item.brand,
    label: item.label,
    sku: item.sku,
    barcode: item.barcode,
    stockQuantity: item.stockQuantity,
  };
}

function variantTitle(variant: VariantOption): string {
  return variant.label ? `${variant.name} · ${variant.label}` : variant.name;
}

export function PurchaseInvoiceModal({
  token,
  onReceived,
  onClose,
}: {
  token: string;
  onReceived: (invoice: PurchaseInvoice) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const creatingSupplierRef = useRef(false);
  const request = useRef<{ payload: string; id: string } | null>(null);
  const lookupVersion = useRef(0);
  const quantityInputs = useRef<Record<number, HTMLInputElement | null>>({});

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [supplierLoadError, setSupplierLoadError] = useState("");
  const [supplierReload, setSupplierReload] = useState(0);
  const [supplierId, setSupplierId] = useState("");

  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [newSupplierNotes, setNewSupplierNotes] = useState("");
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [supplierFormError, setSupplierFormError] = useState("");

  const [invoiceRef, setInvoiceRef] = useState("");
  const [lines, setLines] = useState<InvoiceLineDraft[]>([]);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<VariantOption[]>([]);
  const [searchingVariants, setSearchingVariants] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [scanNotice, setScanNotice] = useState("");

  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [receipt, setReceipt] = useState<ReceiptConfirmation | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingSuppliers(true);
    setSupplierLoadError("");
    purchasesApi.listSuppliers(token, false).then(
      (list) => {
        if (!active) return;
        setSuppliers(list);
        setSupplierId((current) => {
          if (current && list.some((item) => String(item.id) === current)) return current;
          return list.length === 1 && list[0] ? String(list[0].id) : "";
        });
        setLoadingSuppliers(false);
      },
      (failure: unknown) => {
        if (!active) return;
        setSupplierLoadError(purchaseError(failure));
        setLoadingSuppliers(false);
      },
    );
    return () => {
      active = false;
    };
  }, [token, supplierReload]);

  function addOrFocusVariant(variant: VariantOption) {
    setSubmitError("");
    setScanNotice("");
    setLines((current) => {
      if (current.some((line) => line.variant.id === variant.id)) {
        window.setTimeout(() => quantityInputs.current[variant.id]?.focus(), 0);
        setScanNotice(`الصنف «${variantTitle(variant)}» مضاف بالفعل في الفاتورة.`);
        return current;
      }
      if (current.length >= maxLines) {
        setSubmitError(`الحد الأقصى لعدد البنود في الفاتورة ${formatQuantity(maxLines)} صنفاً.`);
        return current;
      }
      window.setTimeout(() => quantityInputs.current[variant.id]?.focus(), 0);
      return [...current, { variant, quantity: "1", cost: "" }];
    });
  }

  const {
    query,
    setQuery,
    terminator,
    setTerminator,
    handleKeyDown: handleScanKeyDown,
  } = useScannerInput({
    token,
    active: receipt === null,
    disabled: pending,
    onClearCode: (code) => setSearch((current) => clearMatchingCode(current, code)),
    onResolved: (result, { clearHandledCode }) => {
      if (result.status === "found" && result.item) {
        if (result.item.archived) {
          clearHandledCode();
          setScanNotice("الصنف مؤرشف؛ أعد تفعيله أولاً لتسجيل توريد.");
          return;
        }
        clearHandledCode();
        addOrFocusVariant(fromCatalogItem(result.item));
        return;
      }
      if (result.status === "archived" || result.status === "ambiguous") {
        clearHandledCode();
      }
      setScanNotice(
        result.status === "archived"
          ? "الصنف مؤرشف؛ أعد تفعيله أولاً لتسجيل توريد."
          : result.status === "ambiguous"
            ? "الكود مرتبط بأكثر من صنف. اختر الصنف من نتائج البحث."
            : "الكود غير مسجل. يمكنك متابعة البحث بالاسم أو الكود.",
      );
    },
    onError: (failure) => setScanNotice(catalogError(failure)),
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (receipt !== null) return;
    const version = ++lookupVersion.current;
    let active = true;
    setSearchingVariants(true);
    setSearchError("");
    catalogApi
      .checkoutVariants(token, {
        search,
        inStockOnly: false,
        offset: 0,
        limit: variantSearchLimit,
      })
      .then(
        (items) => {
          if (!active || version !== lookupVersion.current) return;
          setSearchResults(items.map(fromCheckoutVariant));
          setSearchingVariants(false);
        },
        (failure: unknown) => {
          if (!active || version !== lookupVersion.current) return;
          setSearchError(catalogError(failure));
          setSearchingVariants(false);
        },
      );
    return () => {
      active = false;
    };
  }, [token, search, receipt]);

  async function handleCreateSupplier() {
    if (creatingSupplierRef.current || pending) return;
    const trimmedName = newSupplierName.trim();
    if (!trimmedName) {
      setSupplierFormError("أدخل اسم المورد.");
      return;
    }
    creatingSupplierRef.current = true;
    setCreatingSupplier(true);
    setSupplierFormError("");
    try {
      const created = await purchasesApi.createSupplier(token, {
        name: trimmedName,
        phone: newSupplierPhone.trim() || null,
        notes: newSupplierNotes.trim() || null,
      });
      setSuppliers((current) =>
        [...current, created].sort((a, b) => a.name.localeCompare(b.name, "ar")),
      );
      setSupplierId(String(created.id));
      setNewSupplierName("");
      setNewSupplierPhone("");
      setNewSupplierNotes("");
      setShowNewSupplier(false);
    } catch (failure) {
      setSupplierFormError(purchaseError(failure));
    } finally {
      creatingSupplierRef.current = false;
      setCreatingSupplier(false);
    }
  }

  function updateLine(variantId: number, patch: Partial<Pick<InvoiceLineDraft, "quantity" | "cost">>) {
    setSubmitError("");
    setLines((current) =>
      current.map((line) => (line.variant.id === variantId ? { ...line, ...patch } : line)),
    );
  }

  function removeLine(variantId: number) {
    setSubmitError("");
    setLines((current) => current.filter((line) => line.variant.id !== variantId));
  }

  const summary = useMemo(() => {
    let totalUnits = 0;
    let totalMinor = 0;
    for (const line of lines) {
      const qty = Number(line.quantity);
      if (Number.isInteger(qty) && qty > 0) totalUnits += qty;
      if (moneyInputPattern.test(line.cost.trim())) {
        const costMinor = moneyInMinorUnits(line.cost.trim());
        if (Number.isInteger(qty) && qty > 0 && costMinor > 0) {
          totalMinor += qty * costMinor;
        }
      }
    }
    return { totalUnits, totalMinor };
  }, [lines]);

  async function submitInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setSubmitError("");

    const parsedSupplierId = Number(supplierId);
    const trimmedRef = invoiceRef.trim();
    if (!Number.isInteger(parsedSupplierId) || parsedSupplierId <= 0) {
      setSubmitError("اختر المورد أولاً أو أضف مورداً جديداً.");
      return;
    }
    if (!trimmedRef) {
      setSubmitError("أدخل رقم الفاتورة أو المرجع.");
      return;
    }
    if (lines.length === 0) {
      setSubmitError("أضف صنفاً واحداً على الأقل للفاتورة.");
      return;
    }

    const previousStockByVariant: Record<number, number> = {};
    const parsedLines: Array<{ variantId: number; quantity: number; costMinor: number }> = [];

    for (const line of lines) {
      const qtyText = line.quantity.trim();
      const quantity = Number(qtyText);
      if (!/^[1-9][0-9]*$/.test(qtyText) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > maxAmount) {
        setSubmitError(`أدخل كمية صحيحة موجبة للصنف «${variantTitle(line.variant)}».`);
        quantityInputs.current[line.variant.id]?.focus();
        return;
      }
      if (line.variant.stockQuantity + quantity > maxAmount) {
        setSubmitError(`الكمية المدخلة للصنف «${variantTitle(line.variant)}» تتجاوز الحد الأقصى للمخزون.`);
        quantityInputs.current[line.variant.id]?.focus();
        return;
      }
      const costText = line.cost.trim();
      if (!moneyInputPattern.test(costText)) {
        setSubmitError(`أدخل تكلفة شراء صحيحة بالجنيه للصنف «${variantTitle(line.variant)}».`);
        return;
      }
      const costMinor = moneyInMinorUnits(costText);
      if (!Number.isSafeInteger(costMinor) || costMinor <= 0 || costMinor > maxAmount) {
        setSubmitError(`يجب أن تكون تكلفة الشراء أكبر من صفر للصنف «${variantTitle(line.variant)}».`);
        return;
      }
      previousStockByVariant[line.variant.id] = line.variant.stockQuantity;
      parsedLines.push({
        variantId: line.variant.id,
        quantity,
        costMinor,
      });
    }

    const serialized = JSON.stringify({
      supplierId: parsedSupplierId,
      invoiceRef: trimmedRef,
      lines: parsedLines,
    });
    if (request.current?.payload !== serialized) {
      request.current = { payload: serialized, id: newRequestId() };
    }

    submitting.current = true;
    setPending(true);
    try {
      const saved = await purchasesApi.receiveInvoice(token, {
        requestId: request.current.id,
        supplierId: parsedSupplierId,
        invoiceRef: trimmedRef,
        lines: parsedLines,
      });

      const resolvedStocks = await Promise.allSettled(
        saved.lines.map((line) => catalogApi.resolveCode(token, line.sku)),
      );
      const stockByVariantId: Record<number, number> = {};
      saved.lines.forEach((line, index) => {
        const lookup = resolvedStocks[index];
        if (lookup?.status === "fulfilled" && lookup.value.status === "found" && lookup.value.item) {
          stockByVariantId[line.variantId] = lookup.value.item.stockQuantity;
        } else {
          stockByVariantId[line.variantId] = (previousStockByVariant[line.variantId] ?? 0) + line.quantity;
        }
      });

      setReceipt({ invoice: saved, stockByVariantId });
      onReceived(saved);
    } catch (failure) {
      setSubmitError(purchaseError(failure));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  function resetForAnotherInvoice() {
    request.current = null;
    setReceipt(null);
    setInvoiceRef("");
    setLines([]);
    setSubmitError("");
    setScanNotice("");
  }

  const addedVariantIds = useMemo(() => new Set(lines.map((line) => line.variant.id)), [lines]);

  return (
    <dialog
      ref={dialog}
      className="editor product-editor purchase-editor"
      aria-labelledby="purchase-invoice-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting.current && !creatingSupplierRef.current) onClose();
      }}
    >
      <div className="editor-header">
        <div>
          <h2 id="purchase-invoice-title">
            {receipt ? "تم تسجيل فاتورة الشراء" : "تسجيل فاتورة شراء من مورد"}
          </h2>
          <p>
            {receipt
              ? "تمت إضافة الكميات إلى المخزون وحفظ تكلفة الشراء."
              : "اختر المورد وأضف الأصناف المورّدة بالكمية وتكلفة الوحدة بالجنيه."}
          </p>
        </div>
        <button
          className="button icon-button"
          type="button"
          aria-label="إغلاق"
          disabled={pending || creatingSupplier}
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {receipt ? (
        <div className="purchase-confirmation" role="status">
          <div className="message success purchase-receipt-banner">
            <CheckCircle2 size={20} aria-hidden="true" />
            <div>
              <strong>
                فاتورة شراء رقم #<bdi>{receipt.invoice.invoiceId}</bdi>
              </strong>
              <p>
                المرجع: <bdi>{receipt.invoice.invoiceRef}</bdi> · المورد: {receipt.invoice.supplierName} · الإجمالي:{" "}
                {formatMoney(receipt.invoice.totalCostMinor)}
              </p>
            </div>
          </div>

          <div className="table-region" role="region" aria-label="الأصناف المستلمة" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">الصنف</th>
                  <th scope="col">الكود</th>
                  <th scope="col">الكمية المضافة</th>
                  <th scope="col">تكلفة الوحدة</th>
                  <th scope="col">الإجمالي</th>
                  <th scope="col">الرصيد الحالي</th>
                </tr>
              </thead>
              <tbody>
                {receipt.invoice.lines.map((line) => (
                  <tr key={line.variantId}>
                    <th scope="row">{line.description}</th>
                    <td>
                      <bdi>{line.sku}</bdi>
                    </td>
                    <td>+{formatQuantity(line.quantity)}</td>
                    <td>{formatMoney(line.costMinor)}</td>
                    <td>{formatMoney(line.lineTotalMinor)}</td>
                    <td>
                      <strong>{formatQuantity(receipt.stockByVariantId[line.variantId] ?? line.quantity)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="editor-actions">
            <button className="button primary" type="button" onClick={resetForAnotherInvoice}>
              <Plus size={18} aria-hidden="true" /> تسجيل فاتورة أخرى
            </button>
            <button className="button secondary" type="button" onClick={onClose}>
              إغلاق
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={submitInvoice} aria-labelledby="purchase-invoice-title">
          <div className="editor-fields">
            <div className="purchase-supplier-field">
              <label htmlFor="purchase-supplier-select">المورد *</label>
              <div className="purchase-supplier-row">
                <select
                  id="purchase-supplier-select"
                  value={supplierId}
                  onChange={(event) => {
                    setSubmitError("");
                    setSupplierId(event.target.value);
                  }}
                  disabled={loadingSuppliers || pending}
                  required
                >
                  <option value="">
                    {loadingSuppliers ? "جاري تحميل الموردين…" : "اختر المورد…"}
                  </option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={String(supplier.id)}>
                      {supplier.name}
                      {supplier.phone ? ` (${supplier.phone})` : ""}
                    </option>
                  ))}
                </select>
                <button
                  className="button secondary"
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setSupplierFormError("");
                    setShowNewSupplier((value) => !value);
                  }}
                >
                  <UserPlus size={16} aria-hidden="true" />
                  {showNewSupplier ? "إلغاء" : "مورد جديد"}
                </button>
              </div>
            </div>

            <label>
              رقم الفاتورة / المرجع *
              <input
                type="text"
                maxLength={120}
                required
                value={invoiceRef}
                onChange={(event) => {
                  setSubmitError("");
                  setInvoiceRef(event.target.value);
                }}
                placeholder="مثال: INV-2026-01"
                disabled={pending}
                autoFocus
              />
            </label>
          </div>

          {supplierLoadError && (
            <div className="message error" role="alert">
              <span>{supplierLoadError}</span>
              <button
                className="button secondary"
                type="button"
                onClick={() => setSupplierReload((value) => value + 1)}
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {showNewSupplier && (
            <fieldset className="variant-editor-row purchase-new-supplier">
              <legend>إضافة مورد جديد</legend>
              <div className="editor-fields">
                <label>
                  اسم المورد *
                  <input
                    type="text"
                    maxLength={120}
                    value={newSupplierName}
                    onChange={(event) => {
                      setSupplierFormError("");
                      setNewSupplierName(event.target.value);
                    }}
                    disabled={creatingSupplier}
                  />
                </label>
                <label>
                  رقم الهاتف (اختياري)
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={40}
                    value={newSupplierPhone}
                    onChange={(event) => setNewSupplierPhone(event.target.value)}
                    disabled={creatingSupplier}
                  />
                </label>
                <label className="full-width">
                  ملاحظات (اختياري)
                  <input
                    type="text"
                    maxLength={240}
                    value={newSupplierNotes}
                    onChange={(event) => setNewSupplierNotes(event.target.value)}
                    disabled={creatingSupplier}
                  />
                </label>
              </div>
              {supplierFormError && (
                <p className="message error" role="alert">
                  {supplierFormError}
                </p>
              )}
              <div className="editor-actions">
                <button
                  className="button primary"
                  type="button"
                  disabled={creatingSupplier}
                  onClick={() => void handleCreateSupplier()}
                >
                  {creatingSupplier ? "جاري حفظ المورد…" : "حفظ المورد"}
                </button>
              </div>
            </fieldset>
          )}

          <section className="purchase-lookup-section" aria-label="البحث عن الأصناف">
            <ScannerInput
              inputId="purchase-variant-search"
              containerClassName="purchase-scanner-bar"
              searchClassName="catalog-search"
              query={query}
              terminator={terminator}
              placeholder="امسح الباركود أو ابحث بالاسم أو الكود لإضافة صنف…"
              onQueryChange={setQuery}
              onTerminatorChange={setTerminator}
              onKeyDown={handleScanKeyDown}
            />
            {scanNotice && (
              <p className="message success" role="status">
                {scanNotice}
              </p>
            )}
            {searchError && (
              <p className="message error" role="alert">
                {searchError}
              </p>
            )}
            <div className="purchase-search-results" role="region" aria-label="نتائج الأصناف">
              {searchingVariants && searchResults.length === 0 ? (
                <p className="muted">جاري البحث عن الأصناف…</p>
              ) : searchResults.length === 0 ? (
                <p className="muted">لا توجد أصناف مطابقة.</p>
              ) : (
                <ul className="purchase-result-list">
                  {searchResults.map((variant) => {
                    const alreadyAdded = addedVariantIds.has(variant.id);
                    return (
                      <li key={variant.id} className="purchase-result-item">
                        <div className="purchase-result-info">
                          <strong>{variantTitle(variant)}</strong>
                          <span>
                            <bdi>{variant.sku}</bdi>
                            {variant.barcode && (
                              <>
                                {" "}
                                · <bdi>{variant.barcode}</bdi>
                              </>
                            )}{" "}
                            · المتاح {formatQuantity(variant.stockQuantity)}
                          </span>
                        </div>
                        <button
                          className="button secondary"
                          type="button"
                          disabled={pending || alreadyAdded}
                          onClick={() => addOrFocusVariant(variant)}
                        >
                          {alreadyAdded ? "مضاف" : "إضافة"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="product-variants-editor" aria-labelledby="purchase-lines-title">
            <div className="product-variants-heading">
              <h3 id="purchase-lines-title">بنود الفاتورة ({formatQuantity(lines.length)})</h3>
              {lines.length > 0 && (
                <span className="purchase-totals-badge">
                  إجمالي الوحدات: {formatQuantity(summary.totalUnits)} · الإجمالي:{" "}
                  <strong>{formatMoney(summary.totalMinor)}</strong>
                </span>
              )}
            </div>

            {lines.length === 0 ? (
              <p className="muted">لم تتم إضافة أصناف بعد. ابحث أو امسح الباركود لإضافة صنف.</p>
            ) : (
              lines.map((line, index) => {
                const qty = Number(line.quantity);
                const costValid = moneyInputPattern.test(line.cost.trim());
                const lineTotalMinor =
                  Number.isInteger(qty) && qty > 0 && costValid
                    ? qty * moneyInMinorUnits(line.cost.trim())
                    : 0;
                return (
                  <fieldset key={line.variant.id} className="variant-editor-row">
                    <legend>
                      بند {formatQuantity(index + 1)} · {variantTitle(line.variant)}
                    </legend>
                    <p className="purchase-line-meta">
                      <bdi>{line.variant.sku}</bdi> · الرصيد الحالي: {formatQuantity(line.variant.stockQuantity)}
                      {lineTotalMinor > 0 && <> · إجمالي البند: {formatMoney(lineTotalMinor)}</>}
                    </p>
                    <div className="editor-fields">
                      <label>
                        الكمية المورّدة *
                        <input
                          ref={(element) => {
                            quantityInputs.current[line.variant.id] = element;
                          }}
                          type="number"
                          dir="ltr"
                          inputMode="numeric"
                          min={1}
                          max={maxAmount - line.variant.stockQuantity}
                          step={1}
                          required
                          value={line.quantity}
                          onChange={(event) => updateLine(line.variant.id, { quantity: event.target.value })}
                          disabled={pending}
                        />
                      </label>
                      <label>
                        تكلفة شراء الوحدة (ج.م) *
                        <input
                          type="text"
                          dir="ltr"
                          inputMode="decimal"
                          required
                          pattern={moneyPattern}
                          placeholder="45.00"
                          value={line.cost}
                          onChange={(event) => updateLine(line.variant.id, { cost: event.target.value })}
                          disabled={pending}
                        />
                      </label>
                    </div>
                    <button
                      className="button secondary remove-variant"
                      type="button"
                      disabled={pending}
                      onClick={() => removeLine(line.variant.id)}
                      aria-label={`حذف ${variantTitle(line.variant)}`}
                    >
                      <Trash2 size={16} aria-hidden="true" /> حذف الصنف
                    </button>
                  </fieldset>
                );
              })
            )}
          </section>

          {submitError && (
            <p className="message error" role="alert">
              {submitError}
            </p>
          )}

          <div className="editor-actions">
            <button
              className="button primary"
              type="submit"
              disabled={pending || creatingSupplier || loadingSuppliers}
            >
              {pending ? "جاري تسجيل الفاتورة…" : "تسجيل فاتورة الشراء"}
            </button>
            <button className="button secondary" type="button" onClick={onClose} disabled={pending}>
              إلغاء
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
