const INACTIVE_JOB_STATUSES = new Set([
  "SEARCHING_PARTNER",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
  "NO_PARTNER_FOUND",
]);

/** Returns true only when a job has been accepted and is not completed, cancelled, or expired. */
export function isActiveOrderStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return !INACTIVE_JOB_STATUSES.has(status);
}

/** Builds a WhatsApp deep link using the 10-digit Indian mobile number prefixed with 91. */
export function formatWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const tenDigits =
    digits.length > 10 && digits.startsWith("91") ? digits.slice(2) : digits;
  return `https://wa.me/91${tenDigits}`;
}
