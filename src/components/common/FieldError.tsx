type FieldErrorProps = {
	/** Error text for the field; nothing is rendered when empty. */
	message?: string;
	/** Same id you pass to the input's `aria-describedby`. */
	id?: string;
	isDark?: boolean;
	className?: string;
};

/** Inline validation / API error shown directly under the input it belongs to. */
export function FieldError({ message, id, isDark, className = "" }: FieldErrorProps) {
	if (!message) return null;
	const tone = isDark === undefined ? "text-rose-500" : isDark ? "text-rose-300" : "text-rose-600";
	return (
		<span id={id} role="alert" data-field-error className={`mt-1 block text-[11px] font-normal leading-snug ${tone} ${className}`}>
			{message}
		</span>
	);
}
