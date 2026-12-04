import { useCallback, useEffect, useRef, useState } from "react";
import { splitApiFieldErrors, type ApiFieldAliases } from "@/lib/apiErrorMessage";

/**
 * Signature of `applyApiError`. Forms whose save request lives in a parent page pass it as the 2nd
 * argument of their `onSubmit(values, applyApiError)`, so the parent's catch block can do
 * `const message = applyApiError ? applyApiError(error, fallback) : apiErrorMessage(error, fallback)`.
 */
export type ApplyApiError = (error: unknown, fallback: string) => string;

/**
 * Per-field error state for a form, so errors render under the input they belong to.
 *
 * `fields` lists the form's field keys, or maps each key to the backend field name(s) it comes back as:
 *   const { fieldErrors, setFieldError, clearFieldError, clearFieldErrors, applyApiError } =
 *     useFieldErrors({ ownerName: "owner_name", email: ["email", "emailId"] });
 *
 * `applyApiError(error, fallback)` puts every field-related backend message under its input and returns
 * whatever is left (a generic message, or "" when the fields explained everything) for the existing
 * toast / banner.
 */
export function useFieldErrors<K extends string>(fields: readonly K[] | ApiFieldAliases<K>) {
	const [fieldErrors, setFieldErrors] = useState<Partial<Record<K, string>>>({});
	const previousCount = useRef(0);

	// When new errors appear (e.g. after Save), bring the first one into view in long scrolling forms.
	useEffect(() => {
		const count = Object.keys(fieldErrors).length;
		const grew = count > previousCount.current;
		previousCount.current = count;
		if (!grew) return;
		const frame = requestAnimationFrame(() => {
			document.querySelector("[data-field-error]")?.scrollIntoView({ block: "center", behavior: "smooth" });
		});
		return () => cancelAnimationFrame(frame);
	}, [fieldErrors]);

	const setFieldError = useCallback((key: K, message: string) => {
		setFieldErrors((current) => (message ? { ...current, [key]: message } : omit(current, key)));
	}, []);

	const clearFieldError = useCallback((key: K) => {
		setFieldErrors((current) => (current[key] ? omit(current, key) : current));
	}, []);

	const clearFieldErrors = useCallback(() => {
		setFieldErrors((current) => (Object.keys(current).length ? {} : current));
	}, []);

	const applyApiError = useCallback(
		(error: unknown, fallback: string) => {
			const { fields: apiFields, general } = splitApiFieldErrors(error, fields, fallback);
			setFieldErrors(apiFields);
			return general;
		},
		// `fields` is a static per-form literal; re-creating it each render must not change the callback.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[],
	);

	return { fieldErrors, setFieldError, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError };
}

function omit<K extends string>(source: Partial<Record<K, string>>, key: K) {
	const { [key]: _removed, ...rest } = source;
	return rest as Partial<Record<K, string>>;
}
