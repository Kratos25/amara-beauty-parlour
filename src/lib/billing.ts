import { supabase } from "./supabase";
import { parsePrice } from "./catalog";

// ---------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------
export type ItemKind = "service" | "product";
export type PayMethod = "cash" | "upi";
export type PayMode = PayMethod | "split";

export interface CounterCustomer {
  ref: string;
  name: string;
  phone_masked: string;
  visit_count: number;
  last_visit: string | null;
  existed?: boolean;
}

export interface StaffOption {
  user_id: string;
  display_name: string;
  role: "owner" | "staff";
}

export interface BillLine {
  key: string;
  catalogItemId: string | null; // null = one-off item
  name: string;
  kind: ItemKind;
  category: string;
  priceText: string;
  quantity: number;
  servedBy: string | null;
}

export interface PaymentLine {
  method: PayMethod;
  amount: number;
}

export interface SavedBill {
  visit_id: string;
  bill_no: number;
  subtotal: number;
  discount: number;
  total: number;
  created_at: string;
  duplicate: boolean;
}

export interface RecentBill {
  visit_id: string;
  bill_no: number;
  created_at: string;
  customer_name: string | null;
  total: number;
  payment_summary: string;
  item_count: number;
  status: "completed" | "voided";
}

// ---------------------------------------------------------------------
// Money — all maths in paise (whole numbers) to avoid rounding errors.
// ---------------------------------------------------------------------
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const fromPaise = (paise: number) => paise / 100;

// Paise for one line, or null if the price isn't filled in / valid.
export const linePaise = (line: BillLine): number | null => {
  const price = parsePrice(line.priceText);
  if (price === null || price === undefined) return null;
  return toPaise(price) * line.quantity;
};

export const unitPrice = (line: BillLine): number | null => {
  const price = parsePrice(line.priceText);
  return price === null || price === undefined ? null : price;
};

// Payment lines for a total, or null if a split isn't valid yet.
export const buildPayments = (totalPaise: number, mode: PayMode, splitCashText: string): PaymentLine[] | null => {
  if (totalPaise === 0) return [];
  if (mode === "cash" || mode === "upi") return [{ method: mode, amount: fromPaise(totalPaise) }];

  const cash = parsePrice(splitCashText);
  if (cash === null || cash === undefined) return null;
  const cashPaise = toPaise(cash);
  if (cashPaise <= 0 || cashPaise >= totalPaise) return null;
  return [
    { method: "cash", amount: fromPaise(cashPaise) },
    { method: "upi", amount: fromPaise(totalPaise - cashPaise) },
  ];
};

export const paymentLabel = (payments: PaymentLine[]) => {
  if (payments.length === 0) return "No payment";
  return payments.map(p => p.method === "cash" ? "Cash" : "UPI").join(" + ");
};

// ---------------------------------------------------------------------
// Phone (same rules as the database)
// ---------------------------------------------------------------------
export const normalizeIndianMobile = (value: string): string | null => {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

export const looksLikePhone = (value: string) =>
  /^[0-9+()\s-]+$/.test(value.trim()) && value.replace(/\D/g, "").length >= 4;

// ---------------------------------------------------------------------
// IDs — works on http:// too (phones testing on Wi-Fi), where
// crypto.randomUUID is unavailable.
// ---------------------------------------------------------------------
export const newClientRef = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

let lineCounter = 0;
export const newLineKey = () => `line-${Date.now()}-${++lineCounter}`;

// ---------------------------------------------------------------------
// Dates (salon runs on India time)
// ---------------------------------------------------------------------
export const TIME_ZONE = "Asia/Kolkata";

export const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date()); // YYYY-MM-DD

export const shiftDay = (ymd: string, days: number) => {
  const date = new Date(`${ymd}T12:00:00+05:30`);
  date.setUTCDate(date.getUTCDate() + days);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
};

export const dayRangeIST = (ymd: string) => ({
  start: new Date(`${ymd}T00:00:00+05:30`).toISOString(),
  end: new Date(`${shiftDay(ymd, 1)}T00:00:00+05:30`).toISOString(),
});

export const formatTimeIST = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });

export const formatDateIST = (iso: string, withYear = false) =>
  new Date(iso).toLocaleDateString("en-IN", {
    timeZone: TIME_ZONE, day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}),
  });

// ---------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------
const BILLING_ERRORS: Record<string, string> = {
  not_allowed: "Your login doesn't have access to billing. Please sign in again or contact the owner.",
  owner_only: "Only the owner can do this.",
  invalid_name: "Please enter the customer's name.",
  invalid_phone: "Please enter a valid 10-digit mobile number.",
  customer_not_found: "That customer could not be found. Please search again.",
  no_items: "Add at least one service or product.",
  too_many_items: "A bill can have at most 50 lines.",
  invalid_item: "One of the items isn't valid. Please remove it and add it again.",
  invalid_item_name: "Please give the extra item a name.",
  item_unavailable: "One of the items was just hidden from the catalogue. Remove it and use “Other item” instead.",
  invalid_price: "Please check the prices: numbers only, up to 2 decimals.",
  invalid_quantity: "Quantity must be a whole number from 1 to 99.",
  invalid_staff: "One of the “served by” people is no longer active. Please choose someone else.",
  invalid_payment: "Please check the payment amounts.",
  payment_mismatch: "The payment doesn't add up to the bill total.",
  total_too_large: "This bill total is too large. Please check the prices.",
  invalid_notes: "Notes can be at most 300 characters.",
  invalid_request: "Something went wrong. Please start a new bill.",
  invalid_reason: "Please write a reason (at least 3 characters).",
  reward_not_found: "No reward found with that code. Please check it.",
  reward_used: "This reward has already been used.",
  reward_cancelled: "This reward was cancelled by the owner.",
  reward_expired: "This reward has expired.",
  reward_min_bill: "The bill is below this reward's minimum amount.",
  reward_item_missing: "Add the free item to the bill to use this reward.",
  reward_needs_service: "This reward needs another service from its category on the bill.",
  below_minimum: "This bill is below the minimum amount for a feedback reward.",
  feedback_done: "This customer has already given feedback for this bill.",
  bill_too_old: "Feedback QR can only be shown on the day of the bill.",
  bill_cancelled: "This bill was voided.",
  already_voided: "This bill is already voided.",
  not_found: "This bill no longer exists. Please refresh.",
};

export const billingErrorMessage = (error: unknown): string => {
  const message = (error as { message?: string })?.message ?? "";
  if (BILLING_ERRORS[message]) return BILLING_ERRORS[message];
  if (/fetch|network|load failed/i.test(message)) {
    return "No internet connection. Check your connection and try again — a bill is never saved twice.";
  }
  return "Something went wrong. Please try again.";
};

// ---------------------------------------------------------------------
// Database calls
// ---------------------------------------------------------------------
const num = (value: unknown) => Number(value ?? 0);

export async function fetchStaffOptions(): Promise<StaffOption[]> {
  const { data, error } = await supabase.rpc("counter_staff_list");
  if (error) throw error;
  return (data as StaffOption[]) ?? [];
}

export async function searchCustomers(query: string): Promise<CounterCustomer[]> {
  const { data, error } = await supabase.rpc("counter_search_customers", { p_query: query });
  if (error) throw error;
  return ((data as CounterCustomer[]) ?? []).map(c => ({ ...c, visit_count: num(c.visit_count) }));
}

export async function addCustomer(name: string, phone: string): Promise<CounterCustomer> {
  const { data, error } = await supabase.rpc("counter_add_customer", { p_name: name, p_phone: phone });
  if (error) throw error;
  const row = (data as CounterCustomer[])?.[0];
  if (!row) throw new Error("server_error");
  return { ...row, visit_count: num(row.visit_count) };
}

export async function createBill(
  clientRef: string,
  customerRef: string | null,
  lines: BillLine[],
  payments: PaymentLine[],
  rewardCode: string | null = null,
): Promise<SavedBill> {
  const items = lines.map(line => ({
    catalog_item_id: line.catalogItemId,
    ...(line.catalogItemId ? {} : { name: line.name, kind: line.kind }),
    unit_price: unitPrice(line),
    quantity: line.quantity,
    served_by: line.servedBy,
  }));

  const { data, error } = await supabase.rpc("create_bill", {
    p_client_ref: clientRef,
    p_customer_ref: customerRef,
    p_items: items,
    p_payments: payments,
    ...(rewardCode ? { p_reward_code: rewardCode } : {}),
  });
  if (error) throw error;
  const bill = data as SavedBill;
  return {
    ...bill, bill_no: num(bill.bill_no), subtotal: num(bill.subtotal ?? bill.total),
    discount: num(bill.discount), total: num(bill.total),
  };
}

export async function fetchRecentBills(): Promise<RecentBill[]> {
  const { data, error } = await supabase.rpc("counter_recent_bills");
  if (error) throw error;
  return ((data as RecentBill[]) ?? []).map(b => ({
    ...b, bill_no: num(b.bill_no), total: num(b.total), item_count: num(b.item_count),
  }));
}

export async function voidBill(visitId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc("void_bill", { p_visit_id: visitId, p_reason: reason });
  if (error) throw error;
}

// ---------------------------------------------------------------------
// Rewards at the counter
// ---------------------------------------------------------------------
export interface CounterReward {
  code: string;
  kind: "free_item" | "flat_off" | "percent_off";
  name: string;
  note: string | null;
  catalog_item_id: string | null;
  item_name: string | null;
  requires_category: string | null;
  value: number | null;
  min_bill: number | null;
  max_discount: number | null;
  expires_at: string;
  customer_name: string | null;
  status: "active" | "redeemed" | "expired" | "cancelled";
}

const toReward = (r: CounterReward): CounterReward => ({
  ...r,
  value: r.value === null ? null : num(r.value),
  min_bill: r.min_bill === null ? null : num(r.min_bill),
  max_discount: r.max_discount === null ? null : num(r.max_discount),
});

export async function fetchCustomerRewards(customerRef: string): Promise<CounterReward[]> {
  const { data, error } = await supabase.rpc("counter_customer_rewards", { p_customer_ref: customerRef });
  if (error) throw error;
  return ((data as CounterReward[]) ?? []).map(toReward);
}

export async function checkRewardCode(code: string): Promise<CounterReward> {
  const { data, error } = await supabase.rpc("counter_check_reward", { p_code: code });
  if (error) throw error;
  return toReward(data as CounterReward);
}

// Same rules as create_bill in the database, so the screen matches what is saved.
export type DiscountResult = { ok: true; paise: number } | { ok: false; reason: string };

export const rewardDiscount = (reward: CounterReward, lines: BillLine[]): DiscountResult => {
  if (reward.status !== "active") return { ok: false, reason: `reward_${reward.status === "redeemed" ? "used" : reward.status}` };
  let subtotal = 0;
  for (const line of lines) {
    const paise = linePaise(line);
    if (paise === null) return { ok: false, reason: "prices" };
    subtotal += paise;
  }
  if (subtotal < toPaise(reward.min_bill ?? 0)) return { ok: false, reason: "reward_min_bill" };

  let discount: number;
  if (reward.kind === "flat_off") {
    discount = toPaise(reward.value ?? 0);
  } else if (reward.kind === "percent_off") {
    discount = Math.round((subtotal * (reward.value ?? 0)) / 100);
  } else {
    const freeLine = lines.find(l => l.catalogItemId === reward.catalog_item_id);
    const price = freeLine ? unitPrice(freeLine) : null;
    if (!freeLine || price === null) return { ok: false, reason: "reward_item_missing" };
    if (reward.requires_category && !lines.some(l =>
      l.kind === "service" && l.category === reward.requires_category && l.catalogItemId !== reward.catalog_item_id)) {
      return { ok: false, reason: "reward_needs_service" };
    }
    discount = toPaise(price);
  }
  if (reward.max_discount !== null) discount = Math.min(discount, toPaise(reward.max_discount));
  return { ok: true, paise: Math.min(discount, subtotal) };
};

export const rewardSummary = (r: CounterReward) => {
  const min = r.min_bill && r.min_bill > 0 ? ` · bill ₹${r.min_bill}+` : "";
  const cap = r.max_discount ? ` · max ₹${r.max_discount}` : "";
  const needs = r.requires_category ? ` · with a ${r.requires_category} service` : "";
  return `${r.name}${min}${cap}${needs}`;
};

export async function createFeedbackInvite(visitId: string): Promise<{ token: string; expires_at: string }> {
  const { data, error } = await supabase.rpc("create_feedback_invite", { p_visit_id: visitId });
  if (error) throw error;
  return data as { token: string; expires_at: string };
}
