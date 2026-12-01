// Shared types and helpers for the services & products catalogue.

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

const rupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export const formatRupees = (value: number) => rupeeFormatter.format(value);

// "" -> null (no usual price). Returns undefined when the text is invalid.
export const parsePrice = (text: string): number | null | undefined => {
  const cleaned = text.replace(/[₹,\s]/g, "");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const value = Number(cleaned);
  return value <= MAX_PRICE ? value : undefined;
};
