// Shared types and helpers for the services & products catalogue.

import { supabase, TABLES } from "./supabase";

export type CatalogKind = "service" | "product";

export interface CatalogItem {
  id: string;
  kind: CatalogKind;
  name: string;
  category: string;
  usual_price: number | null;
  active: boolean;
  sort_order: number;
}

// Suggested categories (the owner can type any other).
// Service categories match the website's Services section.
export const DEFAULT_CATEGORIES: Record<CatalogKind, string[]> = {
  service: ["Hair Care", "Skin & Facials", "Nail Studio", "Bridal & Makeup", "Waxing & Threading", "Wellness & Spa"],
  product: ["Hair Care Products", "Skin Care Products", "Makeup", "Nail Products", "Other Products"],
};

export const MAX_PRICE = 1_000_000;

const wholeRupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ₹1,200 for whole amounts, ₹249.50 when there are paise.
export const formatRupees = (value: number) =>
  (Math.round(value * 100) % 100 === 0 ? wholeRupees : withPaise).format(value);

// "" -> null (no usual price). Returns undefined when the text is invalid.
export const parsePrice = (text: string): number | null | undefined => {
  const cleaned = text.replace(/[₹,\s]/g, "");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const value = Number(cleaned);
  return value <= MAX_PRICE ? value : undefined;
};

// Active catalogue items for the Counter (staff can read these).
export async function fetchActiveCatalog(): Promise<CatalogItem[]> {
  const { data, error } = await supabase
    .from(TABLES.catalogItems)
    .select("id, kind, name, category, usual_price, active, sort_order")
    .eq("active", true)
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  // Postgres numeric can arrive as a string.
  return ((data as (Omit<CatalogItem, "usual_price"> & { usual_price: string | number | null })[]) ?? [])
    .map(item => ({ ...item, usual_price: item.usual_price === null ? null : Number(item.usual_price) }));
}
