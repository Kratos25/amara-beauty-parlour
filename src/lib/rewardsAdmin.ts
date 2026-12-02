import { supabase } from "./supabase";

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// ---------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------
export interface RewardsOverview {
  feedback_count: number;
  avg_rating: number | null;
  ratings: Record<string, number>;
  liked: Record<string, number>;
  invites: number;
  issued: number;
  redeemed: number;
  discount_given: number;
  active_now: number;
  google_clicks: number;
  by_staff: { name: string; feedback: number; avg_rating: number }[];
}

export async function fetchOverview(days: number): Promise<RewardsOverview> {
  const { data, error } = await supabase.rpc("rewards_overview", { p_days: days });
  if (error) throw error;
  const o = data as RewardsOverview;
  return {
    ...o,
    avg_rating: n(o.avg_rating),
    discount_given: n(o.discount_given) ?? 0,
    by_staff: (o.by_staff ?? []).map(s => ({ ...s, feedback: Number(s.feedback), avg_rating: Number(s.avg_rating) })),
  };
}

// ---------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------
export type OfferKind = "free_item" | "flat_off" | "percent_off";

export interface RewardOffer {
  id: string;
  name: string;
  note: string | null;
  kind: OfferKind;
  catalog_item_id: string | null;
  requires_category: string | null;
  value: number | null;
  min_bill: number;
  max_discount: number | null;
  weight: number;
  active: boolean;
  sort_order: number;
}

export async function fetchOffers(): Promise<RewardOffer[]> {
  const { data, error } = await supabase
    .from("reward_offers")
    .select("id, name, note, kind, catalog_item_id, requires_category, value, min_bill, max_discount, weight, active, sort_order")
    .order("sort_order").order("name");
  if (error) throw error;
  return ((data as RewardOffer[]) ?? []).map(o => ({
    ...o, value: n(o.value), min_bill: n(o.min_bill) ?? 0, max_discount: n(o.max_discount),
  }));
}

export type OfferInput = Omit<RewardOffer, "id">;

export async function saveOffer(id: string | null, input: OfferInput) {
  const { error } = id
    ? await supabase.from("reward_offers").update(input).eq("id", id)
    : await supabase.from("reward_offers").insert(input);
  if (error) throw error;
}

export async function deleteOffer(id: string) {
  const { error } = await supabase.from("reward_offers").delete().eq("id", id);
  if (error) throw error;
}

// ---------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------
export interface FeedbackRow {
  id: string;
  rating: number;
  liked: string[];
  comment: string | null;
  language: "en" | "hi" | "mr";
  allow_testimonial: boolean;
  google_clicked_at: string | null;
  created_at: string;
  visits: {
    bill_no: number;
    customer_name: string | null;
    created_by_name: string;
    visit_items: { name: string; kind: string; served_by_name: string | null }[];
  } | null;
}

export async function fetchFeedback(): Promise<FeedbackRow[]> {
  const { data, error } = await supabase
    .from("feedback_submissions")
    .select(`id, rating, liked, comment, language, allow_testimonial, google_clicked_at, created_at,
      visits (bill_no, customer_name, created_by_name, visit_items (name, kind, served_by_name))`)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data as unknown as FeedbackRow[]) ?? [];
}

// ---------------------------------------------------------------------
// Issued rewards
// ---------------------------------------------------------------------
export interface IssuedReward {
  id: string;
  code: string;
  customer_name: string | null;
  offer: { name: string };
  status: "issued" | "redeemed" | "cancelled";
  issued_at: string;
  expires_at: string;
  scratched_at: string | null;
  redeemed_at: string | null;
  discount_amount: number | null;
  cancel_reason: string | null;
}

export const displayStatus = (r: IssuedReward) =>
  r.status === "issued" ? (new Date(r.expires_at).getTime() <= Date.now() ? "expired" : "active") : r.status;

export async function fetchIssued(): Promise<IssuedReward[]> {
  const { data, error } = await supabase
    .from("reward_issuances")
    .select("id, code, customer_name, offer, status, issued_at, expires_at, scratched_at, redeemed_at, discount_amount, cancel_reason")
    .order("issued_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return ((data as IssuedReward[]) ?? []).map(r => ({ ...r, discount_amount: n(r.discount_amount) }));
}

export async function cancelReward(code: string, reason: string) {
  const { error } = await supabase.rpc("cancel_reward", { p_code: code, p_reason: reason });
  if (error) throw error;
}

// ---------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------
export interface RewardSettings {
  programme_active: boolean;
  google_review_url: string | null;
  reward_validity_days: number;
  feedback_window_hours: number;
  min_bill_for_reward: number;
}

export async function fetchSettings(): Promise<RewardSettings> {
  const { data, error } = await supabase
    .from("reward_settings")
    .select("programme_active, google_review_url, reward_validity_days, feedback_window_hours, min_bill_for_reward")
    .eq("id", 1)
    .single();
  if (error) throw error;
  const s = data as RewardSettings;
  return { ...s, min_bill_for_reward: Number(s.min_bill_for_reward) };
}

export async function saveSettings(input: RewardSettings) {
  const { error } = await supabase.from("reward_settings").update(input).eq("id", 1);
  if (error) throw error;
}

export const LIKED_LABELS: Record<string, string> = {
  service: "Great service", staff: "Friendly staff", clean: "Clean & hygienic", value: "Good value",
  ambience: "Relaxing ambience", on_time: "On time", result: "Loved the result",
};

export const adminError = (error: unknown) => {
  const e = error as { code?: string; message?: string };
  if (e?.code === "23503") return "This prize has already been given to customers, so it can't be deleted. Turn it off instead.";
  if (e?.code === "23514") return "Please check the values: amounts must be positive, percent between 1 and 100.";
  if (e?.message === "invalid_reason") return "Please write a reason (at least 3 characters).";
  if (e?.message === "reward_not_active") return "Only active rewards can be cancelled.";
  if (/fetch|network/i.test(e?.message ?? "")) return "No internet connection. Please try again.";
  return "Something went wrong. Please try again.";
};
