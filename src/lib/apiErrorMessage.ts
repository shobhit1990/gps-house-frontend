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
