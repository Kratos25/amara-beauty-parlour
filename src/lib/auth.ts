import { supabase } from "./supabase";
import { loginIdentifierToEmail } from "./staff";

// Accepts the owner's email or a staff username (e.g. "priya").
export const adminLogin = async (emailOrUsername: string, password: string) => {
  const email = loginIdentifierToEmail(emailOrUsername);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
};

// One-time message shown on the login page (e.g. after access is removed).
const NOTICE_KEY = "amara_login_notice";

export const setLoginNotice = (message: string) => {
  try { sessionStorage.setItem(NOTICE_KEY, message); } catch { /* storage unavailable */ }
};

export const takeLoginNotice = (): string => {
  try {
    const message = sessionStorage.getItem(NOTICE_KEY) ?? "";
    sessionStorage.removeItem(NOTICE_KEY);
    return message;
  } catch {
    return "";
  }
};

export const adminLogout = async () => {
  await supabase.auth.signOut();
};

export const getSession = async () => {
  const { data } = await supabase.auth.getSession();
  return data.session;
};