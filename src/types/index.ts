export interface ProductVariant {
  id: string;
  product_id: string;
  size_id: string;
  size_info?: { id: string; name: string; code: string };
  barcode: string;
  purchase_price: number | null;
  selling_price: number | null;
  stock: number;
  reorder_level: number;
  photo_url?: string;
  is_active: boolean;
  is_deleted: boolean;
  files?: ProductImage[];
}

export interface ProductImage {
  id: string;
  file_url: string;
  file_type: string;
  sort_order: number;
}

export interface Product {
  id: string;
  shop_id: string;
  sku: string;
  name: string;
  category_id: string;
  category_info?: { id: string; name: string; code: string };
  vendor_id?: string | null;
  vendor_info?: { id: string; name: string; phone: string; vendor_code?: string | null; is_active: boolean; is_deleted: boolean } | null;
  purchase_price: number;
  selling_price: number;
  notes: string;
  photo_url: string;
  product_sequence: number;
  is_active: boolean;
  is_deleted: boolean;
  variants?: ProductVariant[];
  files?: ProductImage[];
}

export interface Customer {
  id: string; name: string; phone: string; phone_code: string; email: string; company: string; address: string; notes: string;
}
export interface Shop {
  id: string; name: string; logo_url?: string; owner_email: string;
  phone?: string; phone_code?: string; address?: string; gstin?: string;
}
export interface SaleItem {
  product_id: string; sku: string; barcode: string; name: string; size: string; qty: number; price: number; cost: number;
  stitching?: boolean;
}

// Stitching measurements (inches)
export const MEASUREMENT_FIELDS = [
  { key: 'chest', label: 'Chest' },
  { key: 'upper_bust', label: 'Upper Bust' },
  { key: 'waist', label: 'Waist' },
  { key: 'hips', label: 'Hips (Seat)' },
  { key: 'armhole', label: 'Armhole' },
  { key: 'sleeve_width', label: 'Sleeve Width' },
  { key: 'sleeve_length', label: 'Sleeve Length' },
] as const;
export type MeasurementKey = typeof MEASUREMENT_FIELDS[number]['key'];

export interface Stitching extends Partial<Record<MeasurementKey, number | null>> {
  id: string; sale_id: string; invoice_no: string; barcode: string; product_name: string; size: string;
  piece_no: number; label: string; notes?: string | null; date: string; price?: number;
}
export interface StitchingSuggestion extends Partial<Record<MeasurementKey, number | null>> {
  id: string; label: string; product_name: string; size: string; invoice_no: string; date: string; notes?: string | null;
}
export interface Sale {
  id: string; invoice_no: string; customer_id?: string; customer_name: string; customer_phone: string;
  subtotal: number; discount: number; total: number; amount_paid: number; amount_due: number;
  cogs: number; gross_profit: number; payment_method: string; payment_status: 'paid' | 'partial' | 'due';
  invoice_pdf_url: string; date: string; time: string; items: SaleItem[];
  stitchings?: Stitching[];
  stitching_charges?: number;
  edit_count?: number;
  updated_at?: string;
}
export interface SaleEditChange {
  name: string; size: string; price: number; from_qty: number; to_qty: number; stitching?: boolean;
}
export interface SaleEditLog {
  id: string; sale_id: string; reason?: string | null; changes: SaleEditChange[];
  total_before: number; total_after: number; paid_before: number; paid_after: number;
  collected: number; collect_method?: string | null; refunded: number; refund_method?: string | null;
  created_at: string;
}
export interface Credit {
  id: string; customer_name: string; customer_phone: string; type: string; amount: number; reference: string; notes: string; date: string;
  sale_id?: string | null; // bill this entry belongs to (resolved from reference)
}
export interface PartialPayment {
  id: string; customer_name: string; customer_phone: string; invoice_no: string;
  bill_total: number; amount_paid: number; amount_due: number; date: string; status: 'open' | 'settled';
}
export interface DashboardStats {
  today_sales: number; today_profit: number; total_stock: number;
  low_stock_count: number; out_of_stock_count: number; total_dues: number;
  recent_bills: Sale[]; stock_alerts: Product[];
}

// ── Vendors & expenses (admin-only modules; never shown on bills) ──
export const PAY_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque'];
export interface Vendor {
  id: string; name: string; phone: string; vendor_code?: string | null; notes?: string | null; created_at?: string;
  is_active?: boolean; is_deleted?: boolean; deleted_at?: string | null;
}
export interface VendorRow extends Vendor {
  total_purchase: number; total_paid: number; due: number; purchase_count: number; last_purchase_date: string | null;
}
export interface VendorPurchase {
  id: string; vendor_id: string; item_name: string; qty: number; unit_cost: number; total_cost: number;
  photo_urls: string[]; date: string; notes?: string | null;
  paid: number; due: number; status: 'paid' | 'partial' | 'due';
  history: VendorPurchaseHistory[];
}
/** One payment (or the part of one) applied to a purchase, with the balance left after it */
export interface VendorPurchaseHistory {
  payment_id: string; date: string; amount: number; full_amount: number; payment_method: string;
  notes?: string | null; receipt_url?: string | null; direct: boolean; balance_after: number;
}
export interface VendorPaymentRow {
  id: string; vendor_id: string; purchase_id?: string | null; purchase_item?: string | null;
  amount: number; payment_method: string; date: string; notes?: string | null; receipt_url?: string | null;
}
export interface Expense {
  id: string; category: string; title?: string | null; amount: number; payment_method: string;
  date: string; notes?: string | null; receipt_url?: string | null;
}
export const EXPENSE_CATEGORIES = ['Electricity', 'Rent', 'Salary', 'Internet / Phone', 'Water', 'Maintenance', 'Transport', 'Packaging', 'Marketing', 'Other'];
