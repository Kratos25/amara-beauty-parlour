import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ── Table Names ──────────────────────────────────────────
export const TABLES = {
  bookings:     "bookings",
  customers:    "customers",
  gallery:      "gallery",
  testimonials: "testimonials",
  beforeAfter:  "before_after",
  staffProfiles: "staff_profiles",
  auditLogs:    "audit_logs",
  catalogItems: "catalog_items",
  visits:       "visits",
  visitItems:   "visit_items",
  visitPayments: "visit_payments",
  customerOverview: "customer_overview",
};

// ── Storage Bucket ───────────────────────────────────────
export const BUCKET = "amara-beauty-parlour";

export const STORAGE_FOLDERS = {
  gallery:      "gallery",
  beforeImages: "before-after/before",
  afterImages:  "before-after/after",
};

// ── Get public URL for a file ────────────────────────────
export const getPublicUrl = (path: string) => {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
};