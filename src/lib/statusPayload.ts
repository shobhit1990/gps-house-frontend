export function statusChangeBody(
  status: string,
  reason?: string,
  record?: Record<string, unknown>,
) {
  const payload: Record<string, unknown> = { ...record, status };
  const normalized = status.toLowerCase();
  if (normalized === "inactive" && reason?.trim()) {
    payload.reason = reason.trim();
  } else if (normalized === "active" && !("reason" in payload)) {
    // Clear stale inactive reason when activating (unless caller set reason).
    payload.reason = "";
  }
  return payload;
}

export function normalizeReason(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}
