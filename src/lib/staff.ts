// Shared (browser + server) helpers for owner / staff logins.

export type StaffRole = "owner" | "staff";

export interface StaffProfile {
  user_id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  active: boolean;
  created_at: string;
}

// Staff log in with a simple username. Internally Supabase needs an email,
// so "priya" becomes "priya@staff.amarabeautyparlour.com". No email is ever
// sent to this address; it only exists as a login identifier.
export const STAFF_EMAIL_DOMAIN = "staff.amarabeautyparlour.com";

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,29}$/;

export const normalizeUsername = (value: string) => value.trim().toLowerCase();

export const isValidUsername = (value: string) => USERNAME_PATTERN.test(value);

export const usernameToEmail = (username: string) =>
  `${normalizeUsername(username)}@${STAFF_EMAIL_DOMAIN}`;

// Login field accepts either the owner's email or a staff username.
export const loginIdentifierToEmail = (value: string) => {
  const trimmed = value.trim();
  return trimmed.includes("@") ? trimmed.toLowerCase() : usernameToEmail(trimmed);
};

export const MIN_PASSWORD_LENGTH = 8;

// Which roles may open each admin page. Longest matching prefix wins.
export const PAGE_ACCESS: { prefix: string; roles: StaffRole[] }[] = [
  { prefix: "/admin/counter",      roles: ["owner", "staff"] },
  { prefix: "/admin/dashboard",    roles: ["owner"] },
  { prefix: "/admin/bookings",     roles: ["owner"] },
  { prefix: "/admin/customers",    roles: ["owner"] },
  { prefix: "/admin/catalog",      roles: ["owner"] },
  { prefix: "/admin/bills",        roles: ["owner"] },
  { prefix: "/admin/rewards",      roles: ["owner"] },
  { prefix: "/admin/gallery",      roles: ["owner"] },
  { prefix: "/admin/testimonials", roles: ["owner"] },
  { prefix: "/admin/before-after", roles: ["owner"] },
  { prefix: "/admin/staff",        roles: ["owner"] },
];

export const canAccessPage = (pathname: string, role: StaffRole) => {
  const match = PAGE_ACCESS
    .filter(p => pathname === p.prefix || pathname.startsWith(p.prefix + "/"))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];
  // Unknown admin pages are owner-only by default.
  return match ? match.roles.includes(role) : role === "owner";
};

export const homePageFor = (role: StaffRole) =>
  role === "owner" ? "/admin/dashboard" : "/admin/counter";
