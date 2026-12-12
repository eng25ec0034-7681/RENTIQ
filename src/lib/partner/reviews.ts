export const COMPLETED_ORDER_STATUSES = new Set([
  "COMPLETED",
  "DELIVERED",
]);

export function canRatePartner(params: {
  isOwner: boolean;
  partnerAssigned: boolean;
  jobStatus: string | null | undefined;
}): boolean {
  if (!params.isOwner || !params.partnerAssigned || !params.jobStatus) {
    return false;
  }
  return COMPLETED_ORDER_STATUSES.has(params.jobStatus.trim().toUpperCase());
}

export function formatRatingStars(rating: number): string {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return "★".repeat(filled) + "☆".repeat(5 - filled);
}
