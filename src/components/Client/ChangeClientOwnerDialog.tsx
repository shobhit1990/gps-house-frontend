import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import type { Client } from "@/interfaces/Client";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import { useUpdateClientMutation } from "@/store/services/api/Client";
import { useGetOwnerMasterQuery } from "@/store/services/api/Master";

type ChangeClientOwnerDialogProps = {
	isDark: boolean;
	client: Client;
	onClose: () => void;
};

const resolveOwnerId = (
	ownerRef: string,
	owners: { externalId?: string; id?: string; ownerName?: string }[],
) => {
	const match = owners.find(
		(owner) =>
			String(owner.externalId ?? owner.id ?? "") === ownerRef ||
			owner.ownerName === ownerRef,
	);
	return match ? String(match.externalId ?? match.id ?? "") : ownerRef;
};

export function ChangeClientOwnerDialog({ isDark, client, onClose }: ChangeClientOwnerDialogProps) {
	const { data: owners = [], isLoading: ownersLoading } = useGetOwnerMasterQuery();
	const [updateClient, { isLoading: isSaving }] = useUpdateClientMutation();
	const initialOwnerId = useMemo(
		() => resolveOwnerId(client.owner_name?.trim() ?? "", owners),
		[client.owner_name, owners],
	);
	const [ownerId, setOwnerId] = useState(initialOwnerId);
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldError, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors({
		ownerId: ["owner_name", "ownerName", "owner"],
	});

	useEffect(() => {
		setOwnerId(initialOwnerId);
		setFormError("");
		clearFieldErrors();
	}, [initialOwnerId, client.externalId, clearFieldErrors]);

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

	const resetForm = () => {
		setOwnerId(initialOwnerId);
		setFormError("");
		clearFieldErrors();
	};

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!ownerId.trim()) {
			setFieldError("ownerId", "Please select an owner.");
			return;
		}
		setFormError("");
		clearFieldErrors();
		try {
			await updateClient({
				externalId: client.externalId,
				body: { owner_name: ownerId },
			}).unwrap();
			toast.success(
				client.userName
					? `Owner updated for ${client.userName}.`
					: "Client owner updated.",
			);
			onClose();
		} catch (error) {
			console.error("Failed to update client owner.", error);
			const general = applyApiError(error, "Could not update the client owner.");
			if (general) setFormError(general);
		}
	};

	return (
		<div
			className={`fixed inset-0 z-[830] flex items-center justify-center p-2 backdrop-blur-sm sm:p-4 ${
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
				aria-labelledby="client-owner-edit-title"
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
					<div>
						<p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>
							Fleet operations
						</p>
						<h2
							id="client-owner-edit-title"
							className={`text-sm font-semibold ${isDark ? "text-white" : "text-slate-900"}`}
						>
							Client Owner Edit
						</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						disabled={isSaving}
						aria-label="Close client owner edit dialog"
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
							Owner Name <span className="text-rose-500">*</span>
						</span>
						<span className="relative block">
							<select
								required
								value={ownerId}
								onChange={(event) => {
									setOwnerId(event.target.value);
									setFormError("");
									clearFieldError("ownerId");
								}}
								aria-invalid={Boolean(fieldErrors.ownerId)}
								disabled={ownersLoading || isSaving}
								className={`${inputClass} appearance-none pr-9 disabled:opacity-60`}
							>
								<option value="">{ownersLoading ? "Loading owners…" : "Select Owner Name"}</option>
								{owners.map((owner) => {
									const value = String(owner.externalId ?? owner.id ?? "");
									return (
										<option key={value || owner.ownerName} value={value}>
											{owner.ownerName}
										</option>
									);
								})}
							</select>
							<span
								className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${
									isDark ? "text-slate-500" : "text-slate-500"
								}`}
							>
								⌄
							</span>
						</span>
						<FieldError message={fieldErrors.ownerId} isDark={isDark} />
					</label>
				</div>

				<footer
					className={`flex flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:justify-end sm:px-5 ${
						isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"
					}`}
				>
					<button type="button" onClick={resetForm} disabled={isSaving} className={secondaryButtonClass}>
						Reset
					</button>
					<button type="button" onClick={onClose} disabled={isSaving} className={secondaryButtonClass}>
						Close
					</button>
					<button
						type="submit"
						disabled={isSaving || ownersLoading}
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
