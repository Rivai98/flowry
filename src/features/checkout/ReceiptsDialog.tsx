import { ScrollArea } from "../../shared/ScrollArea";
import { ReceiptText, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { formatMoney, formatQuantity } from "../../shared/format";
import { checkoutApi, checkoutError } from "./api";
import type { Receipt } from "./api";

function readField(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name) ?? "").trim();
}

function parseReceiptQuery(raw: string): number | null {
  const match = /^(?:FL-)?0*([1-9][0-9]*)$/i.exec(raw.trim());
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function ReceiptsDialog({ token, isOwner, initialReceipt, onClose, onVoided }: {
  token: string;
  isOwner: boolean;
  initialReceipt: Receipt | null;
  onClose: () => void;
  onVoided: (receipt: Receipt) => void;
}) {
  const [receipt, setReceipt] = useState<Receipt | null>(initialReceipt);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const lookupInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const generation = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const element = dialog.current;
    element?.showModal();
    lookupInput.current?.focus();
    return () => {
      mounted.current = false;
      generation.current += 1;
      element?.close();
    };
  }, []);

  function dismiss() {
    if (busy.current) return;
    dialog.current?.close();
    onClose();
    requestAnimationFrame(() => document.getElementById("checkout-search")?.focus());
  }

  function findReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;

    setReceipt(null);
    setError("");
    const id = parseReceiptQuery(readField(event.currentTarget, "saleId"));
    if (id === null) {
      setError("رقم الإيصال غير صحيح. اكتب رقم مثل 1 أو FL-00000001.");
      return;
    }

    const currentGeneration = ++generation.current;
    busy.current = true;
    setPending(true);
    void checkoutApi.receipt(token, id).then((result) => {
      if (mounted.current && generation.current === currentGeneration) setReceipt(result);
    }).catch((failure: unknown) => {
      if (mounted.current && generation.current === currentGeneration) setError(checkoutError(failure));
    }).finally(() => {
      if (!mounted.current || generation.current !== currentGeneration) return;
      busy.current = false;
      setPending(false);
    });
  }

  function voidReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receipt || busy.current) return;
    const visibleReceipt = receipt;
    const reason = readField(event.currentTarget, "reason");
    const currentGeneration = ++generation.current;
    busy.current = true;
    setPending(true);
    setError("");
    void checkoutApi.voidSale(token, visibleReceipt.saleId, reason).then((result) => {
      if (!mounted.current || generation.current !== currentGeneration) return;
      setReceipt(result);
      onVoided(result);
    }).catch((failure: unknown) => {
      if (mounted.current && generation.current === currentGeneration) setError(checkoutError(failure));
    }).finally(() => {
      if (!mounted.current || generation.current !== currentGeneration) return;
      busy.current = false;
      setPending(false);
    });
  }

  return <dialog ref={dialog} className="editor" aria-labelledby="receipts-dialog-title"
    onCancel={(event) => { event.preventDefault(); dismiss(); }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      const onBackdrop = event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom;
      if (onBackdrop) dismiss();
    }}>
    <div className="editor-header">
      <h2 id="receipts-dialog-title">الإيصالات</h2>
      <button className="button icon-button" type="button" aria-label="إغلاق" disabled={pending}
        onClick={dismiss}><X size={20} aria-hidden="true" /></button>
    </div>
    <ScrollArea className="editor-body" role="region" aria-labelledby="receipts-dialog-title">
      {error && <p role="alert" className="message error">{error}</p>}
      <form className="stack-form" aria-label="البحث عن إيصال" onSubmit={findReceipt}>
        <label>رقم الإيصال<input ref={lookupInput} name="saleId" type="text" inputMode="text" dir="ltr" maxLength={24} placeholder="FL-00000001" disabled={pending} /></label>
        <button className="button secondary" type="submit" disabled={pending}>
          <ReceiptText size={18} aria-hidden="true" /> عرض الإيصال
        </button>
      </form>
      {pending && <p role="status" className="message">جاري تحميل الإيصال…</p>}
      {receipt && <div className="receipt-detail" aria-live="polite" key={receipt.saleId}>
        <h3>إيصال رقم {formatQuantity(receipt.saleId)} <bdi>{receipt.reference}</bdi></h3>
        <ul className="checkout-list">
          {receipt.lines.map((line) => <li key={line.variantId}>
            <span><bdi>{line.description}</bdi> × {formatQuantity(line.quantity)} · سعر الوحدة {formatMoney(line.unitPriceMinor)}</span>
            <span>{formatMoney(line.quantity * line.unitPriceMinor)}</span>
          </li>)}
        </ul>
        <p>الإجمالي {formatMoney(receipt.totalMinor)} · المدفوع {formatMoney(receipt.tenderMinor)} · الباقي {formatMoney(receipt.changeMinor)}</p>
        {receipt.void ? <p className="message">تم إلغاء البيع. السبب {receipt.void.reason}</p>
          : isOwner && <form className="stack-form" aria-label="إلغاء البيع" onSubmit={voidReceipt}>
            <label>سبب إلغاء البيع<input name="reason" required maxLength={240} disabled={pending} /></label>
            <button className="button secondary" type="submit" disabled={pending}>إلغاء البيع وإرجاع المخزون</button>
          </form>}
      </div>}
    </ScrollArea>
  </dialog>;
}
