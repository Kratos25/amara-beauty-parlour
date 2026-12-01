import { supabase } from "./supabase";

// Calls an /api/admin/* route with the signed-in user's access token.
// Returns the parsed JSON, or throws an Error whose message is the
// server's error code (e.g. "username_taken").
export async function adminApi<T = unknown>(
  path: string,
  method: "POST" | "PATCH",
  body: Record<string, unknown>,
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("not_signed_in");

  const response = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  let json: Record<string, unknown> = {};
  try {
    json = await response.json();
  } catch {
    // non-JSON response
  }

  if (!response.ok) {
    throw new Error(typeof json.error === "string" ? json.error : "server_error");
  }
  return json as T;
}
