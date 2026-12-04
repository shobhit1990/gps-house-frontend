import { useEffect, useId, useState, type FormEvent } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ChevronDown, Loader2, X } from "lucide-react";
import { Status } from "@/enums/Status";
import type { Group } from "@/interfaces/Group";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import { useCreateGroupMutation, useGetGroupsQuery, useUpdateGroupMutation } from "@/store/services/api/Group";
import { useGetTransporterMasterQuery, useGetVehicleMasterQuery } from "@/store/services/api/Master";

export type GroupFormValues = {
	name: string;
	assignedTo: string;
	vehicle: string;
	transporter: string;
};

type AddGroupsProps = {
	onClose: () => void;
	onSubmit: () => void;
	/** When set, dialog opens in edit mode and saves via PUT `/addGroup/update/:externalId`. */
	group?: Group | null;
};

export const groupAssignedToOptions = [
	{ value: "vehicle", label: "Vehicle" },
	{ value: "transporter", label: "Transporter" },
] as const;

const emptyValues = (): GroupFormValues => ({ name: "", assignedTo: "", vehicle: "", transporter: "" });

const valuesFromGroup = (group: Group): GroupFormValues => ({
	name: group.groupName ?? "",
	assignedTo: group.assignedTo ?? "",
	vehicle: group.vehicle ?? group.vehicles?.[0] ?? "",
	transporter: group.transporter ?? group.transporters?.[0] ?? "",
});

export function AddGroups({ onClose, onSubmit, group = null }: AddGroupsProps) {
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const titleId = useId();
	const isEditMode = Boolean(group?.externalId);
	const [values, setValues] = useState<GroupFormValues>(() => (group ? valuesFromGroup(group) : emptyValues()));
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldError, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors({
		name: ["groupName", "group_name"],
		assignedTo: ["assigned_to"],
		vehicle: ["vehicles"],
		transporter: ["transporters"],
	});
	const { data: groups = [] } = useGetGroupsQuery();
	const { data: vehicles = [], isLoading: vehiclesLoading } = useGetVehicleMasterQuery();
	const { data: transporters = [], isLoading: transportersLoading } = useGetTransporterMasterQuery();
	const [createGroup, { isLoading: isCreating }] = useCreateGroupMutation();
	const [updateGroup, { isLoading: isUpdating }] = useUpdateGroupMutation();
	const isSaving = isCreating || isUpdating;

	useEffect(() => {
		setValues(group ? valuesFromGroup(group) : emptyValues());
		setFormError("");
		clearFieldErrors();
	}, [group, clearFieldErrors]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	const inputClass = `h-9 w-full rounded-md border px-3 text-[12px] outline-none transition focus:ring-2 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;
	const labelClass = `mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;

	const update = <K extends keyof GroupFormValues>(key: K, value: GroupFormValues[K]) => {
		setValues((current) => ({ ...current, [key]: value }));
		setFormError("");
		clearFieldError(key);
	};

	const handleAssignedToChange = (assignedTo: string) => {
		setValues((current) => ({
			...current,
			assignedTo,
			vehicle: "",
			transporter: "",
		}));
		setFormError("");
		clearFieldError("assignedTo");
		clearFieldError("vehicle");
		clearFieldError("transporter");
	};

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const name = values.name.trim();
		if (!name || !values.assignedTo) {
			const errors: { name?: string; assignedTo?: string } = {};
			if (!name) errors.name = "Group Name is required.";
			if (!values.assignedTo) errors.assignedTo = "Assigned To is required.";
			setFormError("");
			setFieldErrors(errors);
			return;
		}
		if (values.assignedTo === "vehicle" && !values.vehicle) {
			setFormError("");
			setFieldErrors({ vehicle: "Please select a vehicle." });
			return;
		}
		if (values.assignedTo === "transporter" && !values.transporter) {
			setFormError("");
			setFieldErrors({ transporter: "Please select a transporter." });
			return;
		}
		const duplicate = groups.some(
			(item) =>
				item.groupName?.toLowerCase() === name.toLowerCase() &&
				(!isEditMode || item.externalId !== group?.externalId),
		);
		if (duplicate) {
			setFormError("");
			setFieldError("name", "A group with this name already exists.");
			return;
		}

		setFormError("");
		clearFieldErrors();
		const body = {
			groupName: name,
			assignedTo: values.assignedTo,
			...(values.assignedTo === "vehicle" ? { vehicle: values.vehicle } : {}),
			...(values.assignedTo === "transporter" ? { transporter: values.transporter } : {}),
			status: isEditMode ? (group?.status ?? Status.ACTIVE) : Status.ACTIVE,
			reason: isEditMode ? group?.reason?.trim() || "Group updated" : "Group created",
		};

		try {
			if (isEditMode && group?.externalId) {
				await updateGroup({ externalId: group.externalId, body }).unwrap();
				toast.success(`${name} updated.`);
			} else {
				await createGroup(body).unwrap();
				toast.success(`${name} saved.`);
			}
			onSubmit();
		} catch (error) {
			console.error(`Failed to ${isEditMode ? "update" : "create"} group.`, error);
			setFormError(
				applyApiError(error, `Could not ${isEditMode ? "update" : "save"} the group. Please try again.`),
			);
		}
	};

	return (
		<div className="fixed inset-0 z-[800] flex items-center justify-center p-2 sm:p-4">
			<button type="button" aria-label="Close group form" className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]" onClick={onClose} />
			<form
				onSubmit={submit}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				className={`relative app-dialog-panel flex w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}
			>
				<header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
					<div>
						<p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Fleet operations</p>
						<h2 id={titleId} className="text-[15px] font-semibold">{isEditMode ? "Edit Group" : "Add Group"}</h2>
					</div>
					<button type="button" onClick={onClose} aria-label="Close" className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}>
						<X className="h-5 w-5 stroke-[3]" />
					</button>
				</header>

				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
					{formError && (
						<p role="alert" className={`mb-5 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
							{formError}
						</p>
					)}
					<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
						<label className="block min-w-0">
							<span className={labelClass}>Group Name <span className="text-rose-400">*</span></span>
							<input required value={values.name} placeholder="Group Name" onChange={(event) => update("name", event.target.value)} aria-invalid={Boolean(fieldErrors.name)} className={inputClass} />
							<FieldError message={fieldErrors.name} isDark={isDark} />
						</label>
						<label className="block min-w-0">
							<span className={labelClass}>Assigned To <span className="text-rose-400">*</span></span>
							<span className="relative block">
								<select required value={values.assignedTo} onChange={(event) => handleAssignedToChange(event.target.value)} aria-invalid={Boolean(fieldErrors.assignedTo)} className={`${inputClass} appearance-none pr-8`}>
									<option value="">Select</option>
									{groupAssignedToOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</span>
							<FieldError message={fieldErrors.assignedTo} isDark={isDark} />
						</label>

						{values.assignedTo === "vehicle" && (
							<label className="block min-w-0 sm:col-span-2">
								<span className={labelClass}>Vehicle <span className="text-rose-400">*</span></span>
								<span className="relative block max-w-md">
									<select required value={values.vehicle} disabled={vehiclesLoading} onChange={(event) => update("vehicle", event.target.value)} aria-invalid={Boolean(fieldErrors.vehicle)} className={`${inputClass} appearance-none pr-8`}>
										<option value="">{vehiclesLoading ? "Loading vehicles…" : "Select Vehicle"}</option>
										{vehicles.map((vehicle) => (
											<option key={vehicle.id} value={vehicle.id}>{vehicle.name}</option>
										))}
									</select>
									<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
								</span>
								<FieldError message={fieldErrors.vehicle} isDark={isDark} />
							</label>
						)}

						{values.assignedTo === "transporter" && (
							<label className="block min-w-0 sm:col-span-2">
								<span className={labelClass}>Transporter <span className="text-rose-400">*</span></span>
								<span className="relative block max-w-md">
									<select required value={values.transporter} disabled={transportersLoading} onChange={(event) => update("transporter", event.target.value)} aria-invalid={Boolean(fieldErrors.transporter)} className={`${inputClass} appearance-none pr-8`}>
										<option value="">{transportersLoading ? "Loading transporters…" : "Select Transporter"}</option>
										{transporters.map((transporter) => (
											<option key={transporter.id} value={transporter.id}>{transporter.name}</option>
										))}
									</select>
									<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
								</span>
								<FieldError message={fieldErrors.transporter} isDark={isDark} />
							</label>
						)}
					</div>
				</div>

				<footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
					<button type="button" onClick={onClose} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}>
						Skip
					</button>
					<button type="button" onClick={() => { setValues(group ? valuesFromGroup(group) : emptyValues()); setFormError(""); clearFieldErrors(); }} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
						Reset
					</button>
					<button type="submit" disabled={isSaving} className={`flex h-9 items-center gap-2 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
						{isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
						{isEditMode ? "Update" : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
