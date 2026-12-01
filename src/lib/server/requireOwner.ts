import "server-only";
import { getSupabaseAdmin } from "./supabaseAdmin";

export type OwnerCheck =
  | { ok: true; userId: string }
  | { ok: false; response: Response };

const deny = (status: number, error: string): OwnerCheck => ({
  ok: false,
  response: Response.json({ error }, { status }),
});

// Verifies the request comes from a logged-in, active OWNER.
// The browser sends its Supabase access token as "Authorization: Bearer <token>".
export async function requireOwner(request: Request): Promise<OwnerCheck> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return deny(401, "not_signed_in");

  const admin = getSupabaseAdmin();

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return deny(401, "not_signed_in");

  const { data: profile, error: profileError } = await admin
    .from("staff_profiles")
    .select("role, active")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (profileError) return deny(500, "server_error");
  if (!profile || profile.role !== "owner" || !profile.active) {
    return deny(403, "owner_only");
  }

  return { ok: true, userId: userData.user.id };
}
