import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import type { ContactUs } from "@/interfaces/ContactUs";
import { useCreateContactMutation, useUpdateContactMutation } from "@/store/services/api/ContactUs";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";

type AddContactUsDialogProps = {
	isDark: boolean;
	contact?: ContactUs | null;
	onClose: () => void;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AddContactUsDialog({ isDark, contact, onClose }: AddContactUsDialogProps) {
	const isEdit = Boolean(contact);
	const [name, setName] = useState(contact?.name ?? "");
	const [mobile, setMobile] = useState(contact?.mobile ?? "");
	const [email, setEmail] = useState(contact?.email ?? "");
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldError, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors({
		name: ["name"],
		mobile: ["mobile", "mobileNo", "mobile_no", "phone"],
		email: ["email", "emailId", "email_id"],
	});
	const [createContact, { isLoading: isCreating }] = useCreateContactMutation();
	const [updateContact, { isLoading: isUpdating }] = useUpdateContactMutation();
	const isSaving = isCreating || isUpdating;

	useEffect(() => {
		setName(contact?.name ?? "");
		setMobile(contact?.mobile ?? "");
		setEmail(contact?.email ?? "");
		setFormError("");
		clearFieldErrors();
	}, [contact, clearFieldErrors]);

	const inputClass = `h-[37px] w-full rounded-lg border px-3 text-[12px] outline-none transition focus:ring-2 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/[0.08]"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;

	const save = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const trimmedName = name.trim();
		const trimmedMobile = mobile.trim();
		const trimmedEmail = email.trim();

		if (!trimmedName) {
			setFieldError("name", "Name is required.");
			return;
		}
		if (!trimmedMobile) {
			setFieldError("mobile", "Mobile is required.");
			return;
		}
		if (!/^\d{10}$/.test(trimmedMobile)) {
			setFieldError("mobile", "Mobile must be a 10-digit number.");
			return;
		}
		if (!trimmedEmail) {
			setFieldError("email", "Email is required.");
			return;
		}
		if (!emailPattern.test(trimmedEmail)) {
			setFieldError("email", "Enter a valid email address.");
			return;
		}

		setFormError("");
		clearFieldErrors();

		const payload = { name: trimmedName, mobile: trimmedMobile, email: trimmedEmail };

		try {
			if (contact) {
				await updateContact({ externalId: contact.externalId, ...payload }).unwrap();
				toast.success(`${trimmedName} updated.`);
			} else {
				await createContact(payload).unwrap();
				toast.success(`${trimmedName} added.`);
			}
			onClose();
		} catch (error) {
			console.error("Failed to save contact.", error);
			setFormError(applyApiError(error, "Could not save contact. Please try again."));
		}
	};

	return (
		<div
			className={`fixed inset-0 z-[800] flex items-center justify-center p-2 backdrop-blur-sm sm:p-4 ${isDark ? "bg-[#020718]/80" : "bg-slate-900/50"}`}
			onMouseDown={(event) => {
				if (event.target === event.currentTarget && !isSaving) onClose();
			}}
			onKeyDown={(event) => {
				if (event.key === "Escape" && !isSaving) onClose();
			}}
		>
			<form
				onSubmit={save}
				noValidate
				role="dialog"
				aria-modal="true"
				aria-labelledby="contact-us-dialog-title"
				className={`flex w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}
			>
				<header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
					<h2 id="contact-us-dialog-title" className="text-[15px] font-semibold">
						{isEdit ? "Edit Contact" : "Add Contact"}
					</h2>
					<button
						type="button"
						onClick={onClose}
						disabled={isSaving}
						aria-label="Close dialog"
						className={`rounded-lg p-1.5 transition disabled:opacity-40 ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}
					>
						<X className="h-5 w-5" />
					</button>
				</header>

				<div className="space-y-4 px-5 py-5">
					<label className="block">
						<span className={`mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
							Name<span className="text-rose-400"> *</span>
						</span>
						<input
							autoFocus
							value={name}
							onChange={(event) => {
								setName(event.target.value);
								setFormError("");
								clearFieldError("name");
							}}
							placeholder="Enter name"
							aria-invalid={Boolean(fieldErrors.name)}
							className={inputClass}
						/>
						<FieldError message={fieldErrors.name} isDark={isDark} />
					</label>

					<label className="block">
						<span className={`mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
							Mobile<span className="text-rose-400"> *</span>
						</span>
						<input
							type="tel"
							inputMode="numeric"
							maxLength={10}
							value={mobile}
							onChange={(event) => {
								setMobile(event.target.value.replace(/\D/g, "").slice(0, 10));
								setFormError("");
								clearFieldError("mobile");
							}}
							placeholder="Enter 10-digit mobile"
							aria-invalid={Boolean(fieldErrors.mobile)}
							className={inputClass}
						/>
						<FieldError message={fieldErrors.mobile} isDark={isDark} />
					</label>

					<label className="block">
						<span className={`mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
							Email<span className="text-rose-400"> *</span>
						</span>
						<input
							type="email"
							value={email}
							onChange={(event) => {
								setEmail(event.target.value);
								setFormError("");
								clearFieldError("email");
							}}
							placeholder="Enter email"
							aria-invalid={Boolean(fieldErrors.email)}
							className={inputClass}
						/>
						<FieldError message={fieldErrors.email} isDark={isDark} />
					</label>

					{formError && (
						<p role="alert" className={`text-[11px] ${isDark ? "text-rose-300" : "text-rose-600"}`}>
							{formError}
						</p>
					)}
				</div>

				<footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
					<button
						type="button"
						onClick={onClose}
						disabled={isSaving}
						className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition disabled:opacity-40 ${isDark ? "border-white/[0.10] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={isSaving}
						className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${isDark ? "border-cyan-300/30 bg-cyan-300/[0.14] text-cyan-50 hover:bg-cyan-300/[0.22]" : "border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"}`}
					>
						{isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
						{isEdit ? "Update" : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
