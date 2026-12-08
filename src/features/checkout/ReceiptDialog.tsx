import { ReceiptText, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney, formatQuantity } from "../../shared/format";
import { checkoutApi, checkoutError } from "./api";
import type { Receipt } from "./api";
import {
  completeReceiptLookup,
  createInitialReceiptState,
  failInvalidReceiptQuery,
  failReceiptLookup,
  isCurrentReceiptRequest,
  parseReceiptQuery,
  startReceiptLookup,
} from "./receiptLookup";
import type { ReceiptLookupState } from "./receiptLookup";

export interface ReceiptDialogProps {
  token: string;
  isOwner: boolean;
  initialReceipt: Receipt | null;
  onClose: () => void;
  onVoided: (saleId: number) => void;
}

function readField(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name) ?? "").trim();
}

/**
 * Modal dialog for looking up, inspecting, and (for owners) voiding receipts.
 * Clears any prior receipt state on lookup start, invalid input, or failure.
 */
export function ReceiptDialog({ token, isOwner, initialReceipt, onClose, onVoided }: ReceiptDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<ReceiptLookupState<Receipt>>(() => createInitialReceiptState(initialReceipt));
  const busy = useRef(false);
  const tokenRef = useRef(token);
  const generationRef = useRef(0);
  tokenRef.current = token;

  useEffect(() => {
    const element = dialogRef.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      busy.current = false;
    };
  }, [token]);

  function handleClose() {
    if (busy.current) return;
    onClose();
  }

  function findReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const id = parseReceiptQuery(readField(event.currentTarget, "saleId"));
    if (id === null) {
      setState(failInvalidReceiptQuery());
      return;
    }

    const requestToken = token;
    const requestGeneration = generationRef.current;
    busy.current = true;
    setState(startReceiptLookup());

    void checkoutApi.receipt(requestToken, id).then(
      (found) => {
        if (!isCurrentReceiptRequest(tokenRef.current, generationRef.current, requestToken, requestGeneration)) return;
        setState(completeReceiptLookup(found));
      },
      (failure: unknown) => {
        if (!isCurrentReceiptRequest(tokenRef.current, generationRef.current, requestToken, requestGeneration)) return;
        setState(failReceiptLookup(checkoutError(failure)));
      },
    ).finally(() => {
      if (isCurrentReceiptRequest(tokenRef.current, generationRef.current, requestToken, requestGeneration)) {
        busy.current = false;
      }
    });
  }

  function voidReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentReceipt = state.receipt;
    if (!isOwner || !currentReceipt || currentReceipt.void || busy.current) return;

    const reason = readField(event.currentTarget, "reason");
    const requestToken = token;
    const requestGeneration = generationRef.current;
    busy.current = true;
    setState((previous) => ({ ...previous, pending: true, error: "" }));

    void checkoutApi.voidSale(requestToken, currentReceipt.saleId, reason).then(
      (voided) => {
        if (!isCurrentReceiptRequest(tokenRef.current, generationRef.current, requestToken, requestGeneration)) return;
        setState(completeReceiptLookup(voided));
        onVoided(currentReceipt.saleId);
      },
      (failure: unknown) => {
        if (!isCurrentReceiptRequest(tokenRef.current, generationRef.current, requestToken, requestGeneration)) return;
        setState((previous) => ({ ...previous, pending: false, error: checkoutError(failure) }));
      },
    ).finally(() => {
      if (isCurrentReceiptRequest(tokenRef.current, generationRef.current, requestToken, requestGeneration)) {
        busy.current = false;
      }
    });
  }

  const { receipt, pending, error } = state;

  return (
    <dialog
      ref={dialogRef}
      className="editor"
      aria-labelledby="checkout-tool-title"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
    >
      <div className="editor-header">
        <h2 id="checkout-tool-title">الإيصالات</h2>
        <button
          className="button icon-button"
          type="button"
          aria-label="إغلاق"
          disabled={pending}
          onClick={handleClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {error && <p role="alert" className="message error">{error}</p>}
      <form className="stack-form" aria-label="البحث عن إيصال" onSubmit={findReceipt} noValidate>
        <label>
          رقم الإيصال
          <input
            name="saleId"
            type="text"
            inputMode="text"
            dir="ltr"
            required
            autoFocus
            readOnly={pending}
            maxLength={24}
            placeholder="FL-00000001"
          />
        </label>
        <button className="button secondary" type="submit" disabled={pending}>
          <ReceiptText size={18} aria-hidden="true" /> عرض الإيصال
        </button>
      </form>
      {receipt && (
        <div className="receipt-detail" aria-live="polite" key={receipt.saleId}>
          <h3>إيصال رقم {formatQuantity(receipt.saleId)} <bdi>{receipt.reference}</bdi></h3>
          <ul className="checkout-list">
            {receipt.lines.map((line) => (
              <li key={line.variantId}>
                <span><bdi>{line.description}</bdi> × {formatQuantity(line.quantity)}</span>
                <span>{formatMoney(line.quantity * line.unitPriceMinor)}</span>
              </li>
            ))}
          </ul>
          <p>
            الإجمالي {formatMoney(receipt.totalMinor)} · المدفوع {formatMoney(receipt.tenderMinor)} · الباقي {formatMoney(receipt.changeMinor)}
          </p>
          {receipt.void ? (
            <p className="message">تم إلغاء البيع. السبب {receipt.void.reason}</p>
          ) : (
            isOwner && (
              <form className="stack-form" aria-label="إلغاء البيع" onSubmit={voidReceipt}>
                <label>سبب إلغاء البيع<input name="reason" required maxLength={240} /></label>
                <button className="button secondary" type="submit" disabled={pending}>إلغاء البيع وإرجاع المخزون</button>
              </form>
            )
          )}
        </div>
      )}
    </dialog>
  );
}
