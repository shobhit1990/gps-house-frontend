import { useEffect, useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import { useGetClientMasterQuery } from "@/store/services/api/Master";
import { useUpdateTransporterMutation } from "@/store/services/api/Transporter";

type ChangeTransporterClientDialogProps = {
	isDark: boolean;
	transporterId: string;
	transporterName?: string;
	clientId?: string;
	onClose: () => void;
	onSaved?: () => void;
};

export function ChangeTransporterClientDialog({
	isDark,
	transporterId,
	transporterName = "",
	clientId = "",
	onClose,
	onSaved,
}: ChangeTransporterClientDialogProps) {
	const { data: clients = [], isLoading: clientsLoading } = useGetClientMasterQuery();
	const [updateTransporter, { isLoading: isSaving }] = useUpdateTransporterMutation();
	const [client, setClient] = useState(clientId);
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldError, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors({
		client: ["client", "clientId"],
	});

	useEffect(() => {
		setClient(clientId);
		setFormError("");
		clearFieldErrors();
	}, [clientId, transporterId, clearFieldErrors]);

	const resetForm = () => {
		setClient(clientId);
		setFormError("");
		clearFieldErrors();
	};

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!transporterId) {
			setFormError("Transporter id is missing.");
			return;
		}
		if (!client.trim()) {
			setFieldError("client", "Please select a client.");
			return;
		}
		setFormError("");
		clearFieldErrors();
		try {
			await updateTransporter({
				externalId: transporterId,
				body: { client: client.trim() },
			}).unwrap();
			toast.success(
				transporterName
					? `Client updated for ${transporterName}.`
					: "Transporter client updated.",
			);
			onSaved?.();
			onClose();
		} catch (error) {
			console.error("Failed to update transporter client.", error);
			const general = applyApiError(error, "Could not update the transporter client.");
			if (general) setFormError(general);
		}
	};

	const inputClass = `h-10 w-full rounded-lg border px-3 text-xs outline-none transition focus:ring-2 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;
	const labelClass = `mb-1.5 block text-xs font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;
	const secondaryButtonClass = `h-9 rounded-lg border px-4 text-xs font-medium transition disabled:opacity-50 ${
		isDark
			? "border-white/[0.08] text-slate-300 hover:bg-white/[0.04]"
			: "border-slate-200 text-slate-700 hover:bg-slate-50"
	}`;

	return (
		<div
			className={`fixed inset-0 z-[860] flex items-center justify-center p-2 backdrop-blur-sm sm:p-4 ${
				isDark ? "bg-[#020718]/80" : "bg-slate-900/50"
			}`}
			onMouseDown={(event) => {
				if (event.target === event.currentTarget && !isSaving) onClose();
			}}
			onKeyDown={(event) => {
				if (event.key === "Escape" && !isSaving) onClose();
			}}
		>
			<form
				role="dialog"
				aria-modal="true"
				aria-labelledby="change-transporter-client-title"
				noValidate
				onSubmit={(event) => void handleSubmit(event)}
				className={`app-dialog-panel w-full max-w-xl overflow-hidden rounded-2xl border shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${
					isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"
				}`}
			>
				<header
					className={`flex items-center justify-between border-b px-5 py-4 ${
						isDark ? "border-white/[0.08] bg-[#08142e]" : "border-slate-200 bg-slate-50"
					}`}
				>
					<h2
						id="change-transporter-client-title"
						className={`text-sm font-semibold ${isDark ? "text-white" : "text-slate-900"}`}
					>
						Change Client
					</h2>
					<button
						type="button"
						onClick={onClose}
						disabled={isSaving}
						aria-label="Close change client dialog"
						className={`rounded-lg p-1.5 transition disabled:opacity-50 ${
							isDark
								? "text-slate-400 hover:bg-white/[0.06] hover:text-white"
								: "text-slate-500 hover:bg-slate-200"
						}`}
					>
						<X className="h-4 w-4" />
					</button>
				</header>

				<div className="px-5 py-5">
					{formError ? (
						<p
							role="alert"
							className={`mb-4 rounded-lg border px-3 py-2 text-[12px] ${
								isDark
									? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200"
									: "border-rose-200 bg-rose-50 text-rose-700"
							}`}
						>
							{formError}
						</p>
					) : null}

					<label className="block min-w-0">
						<span className={labelClass}>
							Client <span className="text-rose-500">*</span>
						</span>
						<span className="relative block">
							<select
								required
								value={client}
								onChange={(event) => {
									setClient(event.target.value);
									setFormError("");
									clearFieldError("client");
								}}
								aria-invalid={Boolean(fieldErrors.client)}
								disabled={clientsLoading || isSaving}
								className={`${inputClass} appearance-none pr-9 disabled:opacity-60`}
							>
								<option value="">{clientsLoading ? "Loading clients…" : "Select Client"}</option>
								{clients.map((option) => (
									<option key={option.id} value={option.id}>
										{option.name}
									</option>
								))}
							</select>
							<span
								className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${
									isDark ? "text-slate-500" : "text-slate-500"
								}`}
							>
								⌄
							</span>
						</span>
						<FieldError message={fieldErrors.client} isDark={isDark} />
					</label>
				</div>

				<footer
					className={`flex flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:justify-end sm:px-5 ${
						isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"
					}`}
				>
					<button type="button" onClick={onClose} disabled={isSaving} className={secondaryButtonClass}>
						Close
					</button>
					<button type="button" onClick={resetForm} disabled={isSaving} className={secondaryButtonClass}>
						Reset
					</button>
					<button
						type="submit"
						disabled={isSaving || clientsLoading}
						className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-4 text-xs font-semibold transition disabled:opacity-60 ${
							isDark
								? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]"
								: "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
						}`}
					>
						{isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
						{isSaving ? "Saving…" : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
