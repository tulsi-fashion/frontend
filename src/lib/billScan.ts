'use client';
import { useEffect, useRef } from 'react';

/**
 * POS receipts print the bill's invoice number as a barcode (INV-…).
 * When one is scanned, GlobalBarcodeScanner looks the bill up and dispatches BILL_SCAN_EVENT.
 * A page that wants to react (Customers, New bill, Bill history) handles it via useBillScan;
 * if no page handles it, the scanner opens the bill's own page.
 */
export const BILL_SCAN_EVENT = 'tf:bill-scan';

export interface ScannedBill {
  id: string;
  invoice_no: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  date: string;
  total: number;
  amount_paid: number;
  amount_due: number;
  payment_status: string;
}

/** Invoice numbers start with INV- (e.g. INV-C3-0001). Product barcodes start with TF. */
export const isBillCode = (code: string) => /^INV-/i.test(code.trim());

/** Fire the event; returns true when a page handled it. */
export function dispatchBillScan(bill: ScannedBill): boolean {
  const ev = new CustomEvent<ScannedBill>(BILL_SCAN_EVENT, { detail: bill, cancelable: true });
  return !window.dispatchEvent(ev); // a handler calls preventDefault() to claim it
}

/** Handle scanned bills on this page. Return false from the handler to let the default (open bill page) happen. */
export function useBillScan(handler: (bill: ScannedBill) => void | boolean) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });

  useEffect(() => {
    function onScan(e: Event) {
      const bill = (e as CustomEvent<ScannedBill>).detail;
      if (ref.current(bill) !== false) e.preventDefault();
    }
    window.addEventListener(BILL_SCAN_EVENT, onScan);
    return () => window.removeEventListener(BILL_SCAN_EVENT, onScan);
  }, []);
}
