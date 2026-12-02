import { supabase } from "./supabase";
import { formatRupees } from "./catalog";
import { fill, LOCALE, T, type Lang, type LikedKey } from "./rewardsI18n";

// ---------------------------------------------------------------------
// Types (shape returned by the reward_page / submit_feedback functions)
// ---------------------------------------------------------------------
export type RewardKind = "free_item" | "flat_off" | "percent_off";
export type RewardStatus = "active" | "redeemed" | "expired" | "cancelled";

export interface CustomerReward {
  code: string;
  kind: RewardKind;
  item_name: string | null;
  value: number | null;
  min_bill: number | null;
  max_discount: number | null;
  requires_category: string | null;
  note: string | null;
  expires_at: string;
  status: RewardStatus;
  scratched: boolean;
  redeemed_at: string | null;
}

export type RewardPage =
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "cancelled" }
  | {
      state: "feedback";
      first_name: string | null;
      services: string[];
      staff: string[];
      expires_at: string;
      reward_waiting: boolean;
    }
  | {
      state: "done";
      first_name: string | null;
      services: string[];
      feedback: { rating: number; liked: LikedKey[]; comment: string | null; language: Lang };
      reward: CustomerReward | null;
      google_review_url: string | null;
      google_clicked: boolean;
    };

const toNum = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const normalise = (raw: unknown): RewardPage => {
  const page = raw as RewardPage;
  if (page.state === "done" && page.reward) {
    page.reward = {
      ...page.reward,
      value: toNum(page.reward.value),
      min_bill: toNum(page.reward.min_bill),
      max_discount: toNum(page.reward.max_discount),
    };
  }
  return page;
};

// ---------------------------------------------------------------------
// Database calls (public: the link token is the only key)
// ---------------------------------------------------------------------
export async function fetchRewardPage(token: string): Promise<RewardPage> {
  const { data, error } = await supabase.rpc("reward_page", { p_token: token });
  if (error) throw error;
  return normalise(data);
}

export async function sendFeedback(
  token: string,
  input: { rating: number; liked: LikedKey[]; comment: string; language: Lang; allowTestimonial: boolean },
): Promise<RewardPage> {
  const { data, error } = await supabase.rpc("submit_feedback", {
    p_token: token,
    p_rating: input.rating,
    p_liked: input.liked,
    p_comment: input.comment,
    p_language: input.language,
    p_allow_testimonial: input.allowTestimonial,
  });
  if (error) throw error;
  return normalise(data);
}

// Best effort: failures here never block the customer.
export const markScratched = (token: string) =>
  supabase.rpc("reward_mark_scratched", { p_token: token }).then(() => undefined, () => undefined);

export const recordGoogleClick = (token: string) =>
  supabase.rpc("reward_google_clicked", { p_token: token }).then(() => undefined, () => undefined);

// Server error code -> page state (or null for "show a retry message")
export const errorToState = (error: unknown): "invalid" | "expired" | "cancelled" | null => {
  const message = (error as { message?: string })?.message ?? "";
  if (message === "invalid_link") return "invalid";
  if (message === "link_expired") return "expired";
  if (message === "bill_cancelled") return "cancelled";
  return null;
};

export const isNetworkError = (error: unknown) =>
  /fetch|network|load failed/i.test((error as { message?: string })?.message ?? "");

// ---------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------

// Rewards are valid until midnight at the end of the last day (India
// time), so show the day before expires_at.
export const formatValidDate = (expiresAt: string, lang: Lang) =>
  new Date(new Date(expiresAt).getTime() - 1000).toLocaleDateString(LOCALE[lang], {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  });

export const formatDay = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(LOCALE[lang], {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  });

export const rewardTitle = (r: Pick<CustomerReward, "kind" | "value" | "item_name">, lang: Lang) => {
  const t = T[lang];
  if (r.kind === "free_item") return fill(t.freeItem, { item: r.item_name ?? "" });
  if (r.kind === "flat_off") return fill(t.flatOff, { value: String(r.value ?? 0) });
  return fill(t.percentOff, { value: String(r.value ?? 0) });
};

export const rewardConditions = (r: CustomerReward, lang: Lang): string[] => {
  const t = T[lang];
  const lines = [t.nextVisit];
  if (r.min_bill && r.min_bill > 0) lines.push(fill(t.minBill, { amount: formatRupees(r.min_bill) }));
  if (r.max_discount) lines.push(fill(t.maxDiscount, { amount: formatRupees(r.max_discount) }));
  if (r.requires_category) lines.push(fill(t.requiresCategory, { category: r.requires_category }));
  lines.push(fill(t.validTill, { date: formatValidDate(r.expires_at, lang) }));
  lines.push(t.oneReward);
  if (r.note) lines.push(r.note);
  return lines;
};

// Review draft built ONLY from the customer's own choices and words.
export const buildReviewDraft = (
  lang: Lang,
  services: string[],
  liked: LikedKey[],
  comment: string | null,
) => {
  const t = T[lang];
  const parts: string[] = [];
  if (services.length) parts.push(fill(t.draftIntro, { services: services.join(", ") }));
  for (const key of liked) parts.push(t.draftLiked[key]);
  const own = comment?.trim();
  if (own) parts.push(own);
  return parts.join(" ");
};
