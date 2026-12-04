/** Returns the backend message for one field (e.g. "title"), so it can be shown under that field. */
export const apiFieldError = (error: unknown, fieldName: string): string => {
	if (!error || typeof error !== "object" || !("data" in error)) return "";
	const data = error.data;
	if (!data || typeof data !== "object") return "";
	const errors = (data as { errors?: Array<{ field?: string; message?: string }> }).errors;
	if (!Array.isArray(errors)) return "";
	const wanted = fieldName.trim().toLowerCase();
	return errors.find(({ field }) => field?.trim().toLowerCase() === wanted)?.message?.trim() ?? "";
};

const normalizeFieldName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Backend field names may be nested ("address.city", "items[0].name"): only the last segment names the input. */
const lastFieldSegment = (value: string) => {
	const segments = value.split(/[.[\]]+/).filter(Boolean);
	return segments[segments.length - 1] ?? value;
};

export type ApiFieldAliases<K extends string> = Partial<Record<K, string | readonly string[]>>;

export type ApiFieldErrorSplit<K extends string> = {
	/** Messages that belong to a specific field, keyed by the form field key. */
	fields: Partial<Record<K, string>>;
	/** Messages that do not belong to any field of this form (shown the usual way, e.g. a toast/banner). */
	general: string;
};

/**
 * Split a backend error into per-field messages (shown under each input) and a general remainder.
 *
 * `aliases` maps each form field key to the backend field name(s) it can come back as. A plain key list
 * means "the backend uses the same name" (matching ignores case, `_`, `-` and nested prefixes).
 * Understands `{ errors: [{ field, message }] }`, a `message` array and messages that start with the
 * field name (e.g. "Phone must be 10 digits"). Anything that cannot be tied to a field stays in `general`,
 * so nothing is ever swallowed.
 */
export const splitApiFieldErrors = <K extends string>(
	error: unknown,
	aliases: readonly K[] | ApiFieldAliases<K>,
	fallback: string,
): ApiFieldErrorSplit<K> => {
	const aliasMap = (
		Array.isArray(aliases)
			? Object.fromEntries((aliases as readonly K[]).map((key) => [key, key]))
			: aliases
	) as ApiFieldAliases<K>;
	const lookup = new Map<string, K>();
	(Object.keys(aliasMap) as K[]).forEach((key) => {
		const names = aliasMap[key];
		const list = Array.isArray(names) ? names : names ? [names as string] : [];
		[key as string, ...list].forEach((name) => {
			const normalized = normalizeFieldName(name);
			if (normalized && !lookup.has(normalized)) lookup.set(normalized, key);
		});
	});

	const resolveKey = (field?: string): K | undefined => {
		if (!field) return undefined;
		return lookup.get(normalizeFieldName(field)) ?? lookup.get(normalizeFieldName(lastFieldSegment(field)));
	};
	/** "Owner Name is required" / "ownerName should not be empty" -> the field it starts with. */
	const resolveKeyFromText = (text: string): K | undefined => {
		const words = text.trim().split(/\s+/).slice(0, 3);
		for (let count = Math.min(3, words.length); count >= 1; count -= 1) {
			const key = lookup.get(normalizeFieldName(words.slice(0, count).join("")));
			if (key) return key;
		}
		return undefined;
	};

	const fields: Partial<Record<K, string>> = {};
	const setField = (key: K, message: string) => {
		if (!fields[key]) fields[key] = message;
	};

	const data =
		error && typeof error === "object" && "data" in error && error.data && typeof error.data === "object"
			? (error.data as { message?: unknown; errors?: unknown })
			: undefined;
	if (!data) return { fields, general: apiErrorMessage(error, fallback) };

	const leftovers: string[] = [];
	if (Array.isArray(data.errors)) {
		(data.errors as Array<{ field?: string; message?: string }>).forEach(({ field, message }) => {
			const text = typeof message === "string" ? message.trim() : "";
			if (!text) return;
			const key = resolveKey(field);
			if (key) setField(key, text);
			else leftovers.push(field ? `${field}: ${text}` : text);
		});
	}

	const messages = Array.isArray(data.message)
		? data.message.filter((item): item is string => typeof item === "string")
		: typeof data.message === "string" && data.message.trim()
			? [data.message]
			: [];
	const hasFieldList = Array.isArray(data.errors) && data.errors.length > 0;
	const matchedFromList = Object.keys(fields).length > 0;
	const messageLeftovers: string[] = [];
	messages.forEach((message) => {
		const text = message.trim();
		const key = resolveKeyFromText(text);
		if (key) setField(key, text);
		else messageLeftovers.push(text);
	});

	if (Object.keys(fields).length === 0) return { fields, general: apiErrorMessage(error, fallback) };

	// Keep the generic backend message (e.g. "Validation failed") out of the way once the fields explain it.
	const general = [...(hasFieldList && matchedFromList && leftovers.length === 0 ? [] : messageLeftovers), ...leftovers]
		.filter(Boolean)
		.join(" ");
	return { fields, general };
};

export const apiErrorMessage = (error: unknown, fallback: string) => {
	if (!error || typeof error !== "object" || !("data" in error)) {
		return error instanceof Error ? error.message : fallback;
	}

	const data = error.data;
	if (!data || typeof data !== "object") return fallback;

	const payload = data as {
		message?: unknown;
		errors?: Array<{ field?: string; message?: string }>;
	};
	const fieldErrors = Array.isArray(payload.errors)
		? payload.errors
				.map(({ field, message }) => (message ? `${field ? `${field}: ` : ""}${message}` : ""))
				.filter(Boolean)
		: [];
	const fieldSummary = fieldErrors.join(" ");
	if (typeof payload.message === "string" && payload.message.trim()) {
		return fieldSummary ? `${payload.message} ${fieldSummary}` : payload.message;
	}
	if (Array.isArray(payload.message)) {
		const summary = payload.message.filter((message): message is string => typeof message === "string").join(" ");
		if (summary) return fieldSummary ? `${summary} ${fieldSummary}` : summary;
	}
	if (fieldSummary) return fieldSummary;
	return fallback;
};
