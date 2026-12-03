/** Read id/label out of a master ref that may be a string or a nested object. */

export type MasterRefRecord = {
	id?: string | number;
	externalId?: string;
	label: string;
};

export function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

export function refId(value: unknown): string {
	if (value == null || value === "") return "";
	if (typeof value === "string" || typeof value === "number") return String(value).trim();
	const record = asRecord(value);
	if (!record) return "";
	const id = record.externalId ?? record.id;
	return id == null || id === "" ? "" : String(id).trim();
}

export function refIds(value: unknown): string[] {
	const record = asRecord(value);
	if (!record) {
		const id = refId(value);
		return id ? [id] : [];
	}
	const ids = [record.externalId, record.id]
		.map((id) => (id == null || id === "" ? "" : String(id).trim()))
		.filter(Boolean);
	return Array.from(new Set(ids));
}

export function refLabel(value: unknown, keys: string[]): string {
	if (typeof value === "string" || typeof value === "number") return String(value).trim();
	const record = asRecord(value);
	if (!record) return "";
	for (const key of keys) {
		const text = record[key];
		if (typeof text === "string" && text.trim()) return text.trim();
		if (typeof text === "number") return String(text);
	}
	return "";
}

/** Option `value` used by timezone/language selects: externalId, then id, then label. */
export function masterOptionValue(record: { id?: string | number; externalId?: string }, label = ""): string {
	const id = record.externalId ?? record.id ?? label;
	return id == null ? "" : String(id);
}

const LANGUAGE_KEYS = ["language", "languageName", "name"];
const TIMEZONE_KEYS = ["timeZone", "timezone", "timezoneName", "timeZoneName", "name"];
const LICENSE_KEYS = ["license", "licenseName", "licenseType", "name"];

export function languageLabel(value: unknown): string {
	return refLabel(value, LANGUAGE_KEYS);
}

export function timezoneLabel(value: unknown): string {
	return refLabel(value, TIMEZONE_KEYS);
}

export function licenseLabel(value: unknown): string {
	return refLabel(value, LICENSE_KEYS);
}

/** Map a stored id or nested master object onto the select option value. */
export function resolveMasterSelect(value: unknown, records: MasterRefRecord[]): string {
	if (value == null || value === "") return "";
	const ids = refIds(value);
	const label = (
		languageLabel(value) ||
		timezoneLabel(value) ||
		licenseLabel(value) ||
		(typeof value === "string" ? value.trim() : "")
	).toLowerCase();

	const match = records.find((record) => {
		const recordIds = [record.externalId, record.id]
			.map((id) => (id == null || id === "" ? "" : String(id).trim()))
			.filter(Boolean);
		if (ids.some((id) => recordIds.includes(id))) return true;
		const recordLabel = record.label.trim().toLowerCase();
		if (!recordLabel) return false;
		if (label && recordLabel === label) return true;
		return ids.some((id) => recordLabel === id.toLowerCase());
	});

	return match ? masterOptionValue(match, match.label) : "";
}

/** Table text: master name, then embedded name, then the raw id. */
export function masterLabel(id: string, embedded: string | undefined, names: Map<string, string>): string {
	const mapped = id ? names.get(id) : undefined;
	if (mapped) return mapped;
	const name = embedded?.trim();
	if (name && name !== id) return name;
	return name || id;
}

export function indexMasterNames(
	records: Array<{ id?: string | number; externalId?: string; label: string }>,
): Map<string, string> {
	const names = new Map<string, string>();
	for (const record of records) {
		const label = record.label.trim();
		if (!label) continue;
		for (const id of [record.externalId, record.id, label]) {
			if (id == null || id === "") continue;
			names.set(String(id), label);
		}
	}
	return names;
}
