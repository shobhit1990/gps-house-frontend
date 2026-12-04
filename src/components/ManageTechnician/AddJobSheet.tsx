import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ChevronDown, Loader2, X } from "lucide-react";
import { Status } from "@/enums/Status";
import type { JobSheet } from "@/interfaces/JobSheet";
import type { MasterOption } from "@/interfaces/EntityMaster";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import { digitsOnly, isValidPhone, PHONE_MAX_LENGTH, phoneErrorMessage } from "@/lib/formValidation";
import {
	useCreateJobSheetMutation,
	useLazyGetJobSheetByIdQuery,
	useUpdateJobSheetMutation,
} from "@/store/services/api/JobSheet";
import { useGetTechnicianMasterQuery, useGetVehicleMasterQuery } from "@/store/services/api/Master";

export type JobSheetFormValues = {
	vehicle: string;
	technician: string;
	contactPerson: string;
	phone: string;
	orderNo: string;
	instruction: string;
};

type AddJobSheetProps = {
	onClose: () => void;
	onSaved: () => void;
	initialVehicleId?: string;
	/** When set, dialog opens in edit mode and saves via PUT `/jobsheet/update/:externalId`. */
	jobSheet?: JobSheet | null;
};

const emptyValues = (): JobSheetFormValues => ({
	vehicle: "",
	technician: "",
	contactPerson: "",
	phone: "",
	orderNo: "",
	instruction: "",
});

/** Map API vehicle/technician ids onto master dropdown option ids. */
const resolveMasterId = (options: MasterOption[], value: string, fallbackLabel = "") => {
	const raw = String(value ?? "").trim();
	if (!raw) return "";
	const byId = options.find((option) => option.id === raw || option.externalId === raw);
	if (byId) return byId.id;
	if (fallbackLabel) {
		const byName = options.find((option) => option.name.trim().toLowerCase() === fallbackLabel.trim().toLowerCase());
		if (byName) return byName.id;
	}
	return raw;
};

const valuesFromJobSheet = (
	job: JobSheet,
	vehicles: MasterOption[],
	technicians: MasterOption[],
): JobSheetFormValues => ({
	vehicle: resolveMasterId(vehicles, job.vehicle ?? "", job.vehicleNo ?? ""),
	technician: resolveMasterId(technicians, job.technician ?? "", job.technicianName ?? ""),
	contactPerson: job.contactPersonName ?? "",
	phone: digitsOnly(String(job.phone ?? ""), PHONE_MAX_LENGTH),
	orderNo: job.orderNo ?? "",
	instruction: job.instruction ?? "",
});

const withOrphanOption = (options: MasterOption[], value: string, label: string): MasterOption[] => {
	if (!value || options.some((option) => option.id === value)) return options;
	return [{ id: value, name: label || value }, ...options];
};

export function AddJobSheet({ onClose, onSaved, initialVehicleId, jobSheet }: AddJobSheetProps) {
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const isEditMode = Boolean(jobSheet?.externalId);
	const titleId = useId();
	const { data: vehicles = [] } = useGetVehicleMasterQuery();
	const { data: technicians = [] } = useGetTechnicianMasterQuery();
	const [loadJobSheet, { isFetching: loadingJob }] = useLazyGetJobSheetByIdQuery();
	const [createJobSheet, { isLoading: isCreating }] = useCreateJobSheetMutation();
	const [updateJobSheet, { isLoading: isUpdating }] = useUpdateJobSheetMutation();
	const isSaving = isCreating || isUpdating;
	const [values, setValues] = useState<JobSheetFormValues>(() => ({
		...emptyValues(),
		vehicle: initialVehicleId ?? "",
	}));
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors<keyof JobSheetFormValues>({
		vehicle: ["vehicle", "vehicleId", "vehicleNo"],
		technician: ["technician", "technicianId", "technicianName"],
		contactPerson: ["contactPersonName", "contactPerson"],
		phone: "phone",
		orderNo: "orderNo",
		instruction: "instruction",
	});
	const [loadedJob, setLoadedJob] = useState<JobSheet | null>(jobSheet ?? null);

	useEffect(() => {
		if (!jobSheet?.externalId) {
			setLoadedJob(null);
			setValues({ ...emptyValues(), vehicle: initialVehicleId ?? "" });
			return;
		}

		let cancelled = false;
		setLoadedJob(jobSheet);
		setValues(valuesFromJobSheet(jobSheet, vehicles, technicians));

		void loadJobSheet(jobSheet.externalId)
			.unwrap()
			.then((job) => {
				if (cancelled) return;
				setLoadedJob(job);
				setValues(valuesFromJobSheet(job, vehicles, technicians));
			})
			.catch((error) => {
				console.error("Failed to load job sheet for edit.", error);
				if (!cancelled) {
					setFormError(apiErrorMessage(error, "Could not load job sheet details."));
				}
			});

		return () => {
			cancelled = true;
		};
		// Fill once when opening edit / masters first arrive; avoid reset while typing.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [jobSheet?.externalId, initialVehicleId, loadJobSheet, vehicles.length, technicians.length]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	const vehicleOptions = useMemo(
		() => withOrphanOption(vehicles, values.vehicle, loadedJob?.vehicleNo || values.vehicle),
		[vehicles, values.vehicle, loadedJob?.vehicleNo],
	);
	const technicianOptions = useMemo(
		() => withOrphanOption(technicians, values.technician, loadedJob?.technicianName || values.technician),
		[technicians, values.technician, loadedJob?.technicianName],
	);

	const inputClass = `h-9 w-full rounded-md border px-3 text-[12px] outline-none transition focus:ring-2 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;
	const labelClass = `mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;

	const update = (key: keyof JobSheetFormValues, value: string) => {
		setValues((current) => ({ ...current, [key]: value }));
		setFormError("");
		clearFieldError(key);
	};

	const field = (label: string, control: ReactNode, required = false, errorKey?: keyof JobSheetFormValues) => (
		<label className="block min-w-0">
			<span className={labelClass}>
				{label}
				{required && <span className="ml-0.5 text-rose-400">*</span>}
			</span>
			{control}
			{errorKey ? <FieldError message={fieldErrors[errorKey]} isDark={isDark} /> : null}
		</label>
	);

	const select = (key: keyof JobSheetFormValues, placeholder: string, options: MasterOption[], required = false) => (
		<span className="relative block">
			<select required={required} value={values[key]} onChange={(event) => update(key, event.target.value)} aria-invalid={Boolean(fieldErrors[key])} className={`${inputClass} appearance-none pr-8`}>
				<option value="">{placeholder}</option>
				{options.map((option) => (
					<option key={option.id} value={option.id}>
						{option.name}
					</option>
				))}
			</select>
			<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
		</span>
	);

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const errors: Partial<Record<keyof JobSheetFormValues, string>> = {};
		if (!values.vehicle) errors.vehicle = "Vehicle is required.";
		if (!values.technician) errors.technician = "Technician Name is required.";
		if (!values.contactPerson.trim()) errors.contactPerson = "Contact Person Name is required.";
		if (!values.phone.trim()) errors.phone = "Phone No. is required.";
		else if (!isValidPhone(values.phone, true)) errors.phone = phoneErrorMessage;
		if (Object.keys(errors).length > 0) {
			setFieldErrors(errors);
			return;
		}
		setFormError("");
		clearFieldErrors();

		const externalId = loadedJob?.externalId || jobSheet?.externalId || "";
		const body = {
			vehicle: values.vehicle,
			technician: values.technician,
			contactPersonName: values.contactPerson.trim(),
			phone: values.phone.trim(),
			orderNo: values.orderNo.trim() || undefined,
			instruction: values.instruction.trim() || undefined,
			status: loadedJob?.status ?? jobSheet?.status ?? Status.ACTIVE,
			reason: isEditMode ? "Jobsheet updated" : "New jobsheet created",
		};

		try {
			if (isEditMode && externalId) {
				await updateJobSheet({ externalId, body }).unwrap();
				toast.success("Job sheet updated.");
			} else {
				await createJobSheet(body).unwrap();
				toast.success("Job sheet added.");
			}
			onSaved();
		} catch (error) {
			console.error(`Failed to ${isEditMode ? "update" : "create"} job sheet.`, error);
			const general = applyApiError(error, `Could not ${isEditMode ? "update" : "save"} the job sheet. Please try again.`);
			if (general) setFormError(general);
		}
	};

	return (
		<div className="fixed inset-0 z-[800] flex items-center justify-center p-2 sm:p-4">
			<button type="button" aria-label="Close job sheet form" className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]" onClick={onClose} />
			<form
				onSubmit={submit}
				noValidate
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				className={`relative app-dialog-panel flex w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}
			>
				<header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
					<div>
						<p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Fleet operations</p>
						<h2 id={titleId} className="text-[15px] font-semibold">{isEditMode ? "Edit Job Sheet" : "Add Job Sheet"}</h2>
					</div>
					<button type="button" onClick={onClose} aria-label="Close" className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}>
						<X className="h-5 w-5 stroke-[3]" />
					</button>
				</header>

				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
					{loadingJob ? (
						<p className={`mb-4 text-[12px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>Loading job details…</p>
					) : null}
					{formError && (
						<p role="alert" className={`mb-5 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
							{formError}
						</p>
					)}
					{initialVehicleId && !isEditMode ? <FieldError message={fieldErrors.vehicle} isDark={isDark} className="mb-4" /> : null}
					<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
						{(!initialVehicleId || isEditMode) && field("Vehicle", select("vehicle", "Select Vehicle", vehicleOptions, true), true, "vehicle")}
						{field("Technician Name", select("technician", "Select Technician", technicianOptions, true), true, "technician")}
						{field("Contact Person Name", <input required value={values.contactPerson} placeholder="Contact Person Name" onChange={(event) => update("contactPerson", event.target.value)} aria-invalid={Boolean(fieldErrors.contactPerson)} className={inputClass} />, true, "contactPerson")}
						{field("Phone No.", <input required type="tel" inputMode="numeric" maxLength={PHONE_MAX_LENGTH} value={values.phone} placeholder="10 digit phone" onChange={(event) => update("phone", digitsOnly(event.target.value, PHONE_MAX_LENGTH))} aria-invalid={Boolean(fieldErrors.phone)} className={inputClass} />, true, "phone")}
						{field("Order No.", <input value={values.orderNo} placeholder="Order No." onChange={(event) => update("orderNo", event.target.value)} aria-invalid={Boolean(fieldErrors.orderNo)} className={inputClass} />, false, "orderNo")}
						<label className="block min-w-0 sm:col-span-2 xl:col-span-4">
							<span className={labelClass}>Instruction</span>
							<textarea value={values.instruction} placeholder="Landmark / Timing / Remark" rows={4} onChange={(event) => update("instruction", event.target.value)} aria-invalid={Boolean(fieldErrors.instruction)} className={`w-full resize-y rounded-md border px-3 py-2 text-[12px] outline-none transition focus:ring-2 ${isDark ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10" : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"}`} />
							<FieldError message={fieldErrors.instruction} isDark={isDark} />
						</label>
					</div>
				</div>

				<footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
					<button type="submit" disabled={isSaving || loadingJob} className={`flex h-9 items-center gap-2 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
						{isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
						{isEditMode ? "Update" : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
