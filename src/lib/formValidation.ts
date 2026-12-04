/** Shared input sanitizers and validators for forms. */

export const PHONE_MAX_LENGTH = 10;
export const PHONE_PATTERN = /^\d{10}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Keep digits only, optionally capped. */
export const digitsOnly = (value: string, maxLength?: number) => {
	const digits = value.replace(/\D/g, "");
	return typeof maxLength === "number" ? digits.slice(0, maxLength) : digits;
};

/** Digits and at most one decimal point (for amounts / readings). */
export const decimalOnly = (value: string) => {
	const cleaned = value.replace(/[^\d.]/g, "");
	const [whole, ...rest] = cleaned.split(".");
	return rest.length > 0 ? `${whole}.${rest.join("").replace(/\./g, "")}` : whole;
};

export const isValidPhone = (value: string, required = false) => {
	const phone = value.trim();
	if (!phone) return !required;
	return PHONE_PATTERN.test(phone);
};

export const isValidEmail = (value: string, required = false) => {
	const email = value.trim();
	if (!email) return !required;
	return EMAIL_PATTERN.test(email);
};

export const phoneErrorMessage = "Phone number must be exactly 10 digits.";
export const emailErrorMessage = "Enter a valid email address.";

/** Bare domain only (e.g. "example.com"): dotted labels, letters-only TLD of 2+ chars. */
export const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/;

/**
 * Turn anything a user might paste into the bare domain the API expects:
 * strips a scheme ("https://"), the "www." prefix, port, path/query/fragment
 * and any trailing dot, and lowercases it.
 * e.g. "https://www.Example.com/login" -> "example.com".
 */
export const normalizeDomain = (value: string): string => {
	let domain = value.trim().toLowerCase();
	domain = domain.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
	// Host only: drop any path/query/fragment, then any port.
	domain = domain.split(/[\/?#]/, 1)[0]?.split(":", 1)[0] ?? "";
	return domain.replace(/^www\./, "").replace(/\.+$/, "");
};

export const isValidDomain = (value: string, required = false) => {
	const domain = normalizeDomain(value);
	// Typed something that leaves no domain behind (e.g. just "https://") is invalid.
	if (!domain) return !required && !value.trim();
	return DOMAIN_PATTERN.test(domain);
};

export const domainErrorMessage = "Domain must be a valid domain (e.g. example.com)";
