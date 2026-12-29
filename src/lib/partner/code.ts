export function formatPartnerCode(
  email?: string | null,
  fallbackId?: string | null
): string {
  if (email && email.includes("@")) {
    return email.split("@")[0].slice(0, 11).toUpperCase();
  }
  return fallbackId ? fallbackId.slice(0, 11).toUpperCase() : "—";
}
