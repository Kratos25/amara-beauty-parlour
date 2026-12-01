import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { requireOwner } from "@/lib/server/requireOwner";
import {
  MIN_PASSWORD_LENGTH,
  isValidUsername,
  normalizeUsername,
  usernameToEmail,
} from "@/lib/staff";

// Owner-only staff management.
//   POST  /api/admin/staff  -> create a staff login
//   PATCH /api/admin/staff  -> deactivate / activate / reset password
// Listing staff is done directly from the browser (RLS lets the owner read it).

// A banned Supabase user cannot sign in or refresh a session.
// ~100 years = effectively "until reactivated".
const BAN_FOREVER = "876000h";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

const readJson = async (request: Request): Promise<Record<string, unknown> | null> => {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const isValidPassword = (value: unknown): value is string =>
  typeof value === "string" && value.length >= MIN_PASSWORD_LENGTH && value.length <= 72;

async function writeAudit(
  actorId: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  const { error } = await getSupabaseAdmin().from("audit_logs").insert({
    actor_id: actorId,
    action,
    entity_type: "staff",
    entity_id: entityId,
    details,
  });
  // An audit failure should not undo a completed action, but must be visible in logs.
  if (error) console.error("audit_log insert failed:", error.message);
}

export async function POST(request: Request) {
  const check = await requireOwner(request);
  if (!check.ok) return check.response;

  const body = await readJson(request);
  if (!body) return bad("invalid_request");

  const username = normalizeUsername(String(body.username ?? ""));
  const displayName = String(body.displayName ?? "").trim();
  const password = body.password;

  if (!isValidUsername(username)) return bad("invalid_username");
  if (username === "owner") return bad("username_taken", 409);
  if (displayName.length < 1 || displayName.length > 60) return bad("invalid_display_name");
  if (!isValidPassword(password)) return bad("invalid_password");

  const admin = getSupabaseAdmin();

  const { data: existing } = await admin
    .from("staff_profiles")
    .select("user_id")
    .eq("username", username)
    .maybeSingle();
  if (existing) return bad("username_taken", 409);

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true, // no email is sent; the address is only a login id
    user_metadata: { display_name: displayName, role: "staff" },
  });

  if (createError || !created.user) {
    const message = createError?.message?.toLowerCase() ?? "";
    if (message.includes("already")) return bad("username_taken", 409);
    console.error("createUser failed:", createError?.message);
    return bad("server_error", 500);
  }

  const { error: profileError } = await admin.from("staff_profiles").insert({
    user_id: created.user.id,
    username,
    display_name: displayName,
    role: "staff",
  });

  if (profileError) {
    // Undo the login so we never leave a user without a profile.
    await admin.auth.admin.deleteUser(created.user.id);
    console.error("staff_profiles insert failed:", profileError.message);
    return bad(profileError.code === "23505" ? "username_taken" : "server_error",
      profileError.code === "23505" ? 409 : 500);
  }

  await writeAudit(check.userId, "staff.create", created.user.id, { username, displayName });

  return Response.json({ ok: true, userId: created.user.id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const check = await requireOwner(request);
  if (!check.ok) return check.response;

  const body = await readJson(request);
  if (!body) return bad("invalid_request");

  const userId = String(body.userId ?? "");
  const action = String(body.action ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return bad("invalid_request");

  const admin = getSupabaseAdmin();

  const { data: target, error: targetError } = await admin
    .from("staff_profiles")
    .select("user_id, username, role, active")
    .eq("user_id", userId)
    .maybeSingle();

  if (targetError) return bad("server_error", 500);
  if (!target) return bad("not_found", 404);
  // The owner account is never changed through this route.
  if (target.role !== "staff") return bad("cannot_change_owner", 403);

  if (action === "deactivate" || action === "activate") {
    const active = action === "activate";

    // Profile first: database access stops immediately for a deactivated user.
    const { error: updateError } = await admin
      .from("staff_profiles")
      .update({ active, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (updateError) return bad("server_error", 500);

    // Then block (or allow) signing in.
    const { error: banError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: active ? "none" : BAN_FOREVER,
    });
    if (banError) {
      console.error("ban update failed:", banError.message);
      return bad("server_error", 500);
    }

    await writeAudit(check.userId, `staff.${action}`, userId, { username: target.username });
    return Response.json({ ok: true });
  }

  if (action === "reset_password") {
    if (!isValidPassword(body.password)) return bad("invalid_password");

    const { error: pwError } = await admin.auth.admin.updateUserById(userId, {
      password: body.password,
    });
    if (pwError) {
      console.error("password reset failed:", pwError.message);
      return bad("server_error", 500);
    }

    // The password itself is never logged.
    await writeAudit(check.userId, "staff.reset_password", userId, { username: target.username });
    return Response.json({ ok: true });
  }

  return bad("invalid_request");
}
