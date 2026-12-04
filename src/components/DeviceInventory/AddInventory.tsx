import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { ChevronDown, Loader2, X } from "lucide-react";
import { AssignType } from "@/enums/AssignType";
import { InventoryType } from "@/enums/InventoryType";
import { SimOperator } from "@/enums/SimOperator";
import { useGetClientMasterQuery, useGetDeviceTypeMasterQuery, useGetTechnicianMasterQuery } from "@/store/services/api/Master";
import { digitsOnly as keepDigits } from "@/lib/formValidation";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";

/** Form field key -> backend field name(s), so API errors land under the right input. */
const inventoryFieldAliases = {
	inventoryType: ["inventory_type"],
	imei: [],
	sim: ["simNumber", "sim_number"],
	operator: ["simOperator", "sim_operator"],
	secondarySim: ["secondarySimNumber", "secondary_sim_number"],
	secondarySimOperator: ["secondary_sim_operator"],
	deviceType: ["device_type"],
	assignType: ["assign_type"],
	client: [],
	technician: [],
} as const;
type InventoryFieldKey = keyof typeof inventoryFieldAliases;

export type InventoryFormValues = {
	inventoryType: string;
	imei: string;
	sim: string;
	operator: string;
	secondarySim: string;
	secondarySimOperator: string;
	deviceType: string;
	assignType: string;
	client: string;
	technician: string;
	active: boolean;
	ignitionWire: boolean;
	airConditionWire: boolean;
	analogSensor: boolean;
};

type AddInventoryProps = {
	onClose: () => void;
	onSubmit: (values: InventoryFormValues) => Promise<void>;
	isSaving?: boolean;
	initialValues?: Partial<InventoryFormValues>;
};

const inventoryTypes = [
	{ value: InventoryType.SIM, label: "SIM" },
	{ value: InventoryType.DEVICE, label: "Device" },
];
const operators = Object.values(SimOperator).map((operator) => ({ value: operator, label: operator }));
const assignTypes = [
	{ value: AssignType.CLIENT, label: "Client" },
	{ value: AssignType.TECHNICIAN, label: "Technician" },
];

const emptyValues = (): InventoryFormValues => ({
	inventoryType: InventoryType.SIM,
	imei: "",
	sim: "",
	operator: SimOperator.AIRTEL_LIVE,
	secondarySim: "",
	secondarySimOperator: SimOperator.MOBITEL,
	deviceType: "",
	assignType: "",
	client: "",
	technician: "",
	active: true,
	ignitionWire: false,
	airConditionWire: false,
	analogSensor: false,
});

const digitsOnly = (value: string, maxLength = 24) => keepDigits(value, maxLength);

const normalizeAssignType = (value?: string) => {
	const raw = String(value ?? "").trim().toLowerCase();
	if (raw === AssignType.CLIENT) return AssignType.CLIENT;
	if (raw === AssignType.TECHNICIAN) return AssignType.TECHNICIAN;
	return "";
};

export function AddInventory({ onClose, onSubmit, isSaving = false, initialValues }: AddInventoryProps) {
	const { theme } = useTheme();
	const { data: clients = [], isLoading: isLoadingClients, isError: clientsFailed } = useGetClientMasterQuery();
	const { data: technicians = [], isLoading: isLoadingTechnicians, isError: techniciansFailed } = useGetTechnicianMasterQuery();
	const {
		data: deviceTypeMaster = [],
		isLoading: isLoadingDeviceTypes,
		isError: deviceTypesFailed,
	} = useGetDeviceTypeMasterQuery();
	const isDark = theme !== "light";
	const titleId = useId();
	const mergeValues = (incoming?: Partial<InventoryFormValues>): InventoryFormValues => {
		const base = emptyValues();
		if (!incoming) return base;
		return {
			...base,
			inventoryType: incoming.inventoryType ?? base.inventoryType,
			imei: incoming.imei ?? base.imei,
			sim: incoming.sim ?? base.sim,
			operator: incoming.operator ?? base.operator,
			secondarySim: incoming.secondarySim ?? base.secondarySim,
			secondarySimOperator: incoming.secondarySimOperator ?? base.secondarySimOperator,
			deviceType: incoming.deviceType ?? base.deviceType,
			assignType: normalizeAssignType(incoming.assignType ?? base.assignType),
			client: incoming.client ?? base.client,
			technician: incoming.technician ?? base.technician,
			active: incoming.active ?? base.active,
			ignitionWire: incoming.ignitionWire ?? base.ignitionWire,
			airConditionWire: incoming.airConditionWire ?? base.airConditionWire,
			analogSensor: incoming.analogSensor ?? base.analogSensor,
		};
	};
	const [values, setValues] = useState<InventoryFormValues>(() => mergeValues(initialValues));
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } =
		useFieldErrors<InventoryFieldKey>(inventoryFieldAliases);
	const deviceTypes = deviceTypeMaster
		.map((deviceType) => ({
			value: String(deviceType.externalId ?? deviceType.id ?? ""),
			label: deviceType.deviceName ?? deviceType.deviceTypeName ?? "",
		}))
		.filter((deviceType) => deviceType.value && deviceType.label);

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
	const hintClass = "mt-1 block text-[11px] text-slate-500";

	const update = <K extends keyof InventoryFormValues>(key: K, value: InventoryFormValues[K]) => {
		setValues((current) => {
			if (key === "assignType") {
				return { ...current, assignType: String(value), client: "", technician: "" };
			}
			return { ...current, [key]: value };
		});
		setFormError("");
		if (key in inventoryFieldAliases) clearFieldError(key as InventoryFieldKey);
		if (key === "assignType") {
			clearFieldError("client");
			clearFieldError("technician");
		}
	};

	const select = (
		key: keyof InventoryFormValues,
		placeholder: string,
		options: { value: string; label: string }[],
		required = false,
		disabled = false,
	) => (
		<span className="relative block">
			<select required={required} disabled={disabled} value={String(values[key])} aria-invalid={Boolean(fieldErrors[key as InventoryFieldKey])} onChange={(event) => update(key, event.target.value)} className={`${inputClass} appearance-none pr-8 disabled:cursor-not-allowed disabled:opacity-60`}>
				<option value="">{placeholder}</option>
				{options.map((option) => (
					<option key={option.value} value={option.value}>{option.label}</option>
				))}
			</select>
			<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
		</span>
	);

	const field = (label: string, control: ReactNode, required = false, hint?: string, optional = false, errorKey?: InventoryFieldKey) => (
		<label className="block min-w-0">
			<span className={labelClass}>
				{label}
				{required && <span className="ml-0.5 text-rose-400">*</span>}
				{optional && <span className="ml-1 font-normal text-slate-500">(Optional)</span>}
			</span>
			{control}
			{errorKey && <FieldError message={fieldErrors[errorKey]} isDark={isDark} />}
			{hint && <span className={hintClass}>{hint}</span>}
		</label>
	);

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const assigneeLabel = values.assignType === AssignType.TECHNICIAN ? "Technician" : "Client";
		const assigneeMissing = values.assignType === AssignType.TECHNICIAN ? !values.technician : !values.client;
		const errors: Partial<Record<InventoryFieldKey, string>> = {};
		if (!values.inventoryType) errors.inventoryType = "Inventory Type is required.";
		if (!values.operator) errors.operator = "Sim Operator is required.";
		if (!values.deviceType) errors.deviceType = "Device Type is required.";
		if (!values.assignType) errors.assignType = "Assign Type is required.";
		else if (assigneeMissing) errors[values.assignType === AssignType.TECHNICIAN ? "technician" : "client"] = `${assigneeLabel} is required.`;
		if (Object.keys(errors).length > 0) {
			setFormError("");
			setFieldErrors(errors);
			return;
		}
		// Same rule the page enforces before saving; shown here so it sits under the field.
		if (values.secondarySim.trim() && values.secondarySim.trim().length !== 24) {
			setFormError("");
			setFieldErrors({ secondarySim: "Secondary Sim Number must contain exactly 24 digits." });
			return;
		}
		setFormError("");
		clearFieldErrors();
		try {
			await onSubmit(values);
		} catch (error) {
			setFormError(applyApiError(error, "Could not save inventory. Please try again."));
		}
	};

	const check = (key: "ignitionWire" | "airConditionWire" | "analogSensor", label: string) => (
		<label className={`flex cursor-pointer items-center gap-2.5 text-[12px] ${isDark ? "text-slate-300" : "text-slate-700"}`}>
			<input type="checkbox" checked={values[key]} onChange={(event) => update(key, event.target.checked)} className="h-3.5 w-3.5 accent-cyan-300" />
			{label}
		</label>
	);

	return (
		<div className="fixed inset-0 z-[800] flex items-center justify-center p-2 sm:p-4">
			<button type="button" aria-label="Close inventory form" className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]" onClick={onClose} />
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
						<h2 id={titleId} className="text-[15px] font-semibold">{initialValues ? "Edit Inventory" : "Inventory Add"}</h2>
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
					<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
						{field("Inventory Type", select("inventoryType", "Inventory Type", inventoryTypes, true), true, undefined, false, "inventoryType")}
						{field("Imei", <input value={values.imei ?? ""} inputMode="numeric" maxLength={30} placeholder="Device Imei" aria-invalid={Boolean(fieldErrors.imei)} onChange={(event) => update("imei", digitsOnly(event.target.value, 30))} className={inputClass} />, false, "Max 24 digits allowed", false, "imei")}
						{field("Sim Number", <input value={values.sim ?? ""} inputMode="numeric" maxLength={24} placeholder="Sim Number" aria-invalid={Boolean(fieldErrors.sim)} onChange={(event) => update("sim", digitsOnly(event.target.value))} className={inputClass} />, false, "Only contains 24 digit", false, "sim")}
						{field("Sim Operator", select("operator", "Select", operators, true), true, undefined, false, "operator")}
						{field("Secondary Sim Number", <input value={values.secondarySim ?? ""} inputMode="numeric" maxLength={24} placeholder="Sim Number" aria-invalid={Boolean(fieldErrors.secondarySim)} onChange={(event) => update("secondarySim", digitsOnly(event.target.value))} className={inputClass} />, false, "Only contains 24 digit", false, "secondarySim")}
						{field("Secondary Sim Operator", select("secondarySimOperator", "Select", operators), false, undefined, false, "secondarySimOperator")}
						{field(
							"Device Type",
							select(
								"deviceType",
								isLoadingDeviceTypes ? "Loading device types..." : "Select",
								deviceTypes,
								true,
								isLoadingDeviceTypes || deviceTypesFailed || deviceTypes.length === 0,
							),
							true,
							deviceTypesFailed
								? "Could not load device types."
								: !isLoadingDeviceTypes && deviceTypes.length === 0
									? "No active device types found."
									: undefined,
							false,
							"deviceType",
						)}
						{field("Select Assign Type", select("assignType", "Select", assignTypes, true), true, undefined, false, "assignType")}
						{values.assignType === AssignType.CLIENT &&
							field(
								"Client",
								select(
									"client",
									isLoadingClients ? "Loading clients..." : "Select Client",
									clients.map((client) => ({ value: client.id, label: client.name })),
									true,
									isLoadingClients || clientsFailed || clients.length === 0,
								),
								true,
								clientsFailed
									? "Could not load clients."
									: !isLoadingClients && clients.length === 0
										? "No clients found."
										: undefined,
								false,
								"client",
							)}
						{values.assignType === AssignType.TECHNICIAN &&
							field(
								"Technician",
								select(
									"technician",
									isLoadingTechnicians ? "Loading technicians..." : "Select Technician",
									technicians.map((technician) => ({ value: technician.id, label: technician.name })),
									true,
									isLoadingTechnicians || techniciansFailed || technicians.length === 0,
								),
								true,
								techniciansFailed
									? "Could not load technicians."
									: !isLoadingTechnicians && technicians.length === 0
										? "No technicians found."
										: undefined,
								false,
								"technician",
							)}
					</div>
					<div className="mt-5 flex flex-col gap-2.5">
						{check("ignitionWire", "Ignition wire connected in power(+)")}
						{check("airConditionWire", "Air condition wire connected in power(+)")}
						{check("analogSensor", "Analog Sensor")}
					</div>
				</div>

				<footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
					<button type="button" onClick={() => { setValues(mergeValues(initialValues)); setFormError(""); clearFieldErrors(); }} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
						Reset
					</button>
					<button type="submit" disabled={isSaving} className={`inline-flex h-9 items-center gap-2 rounded-lg border px-4 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
						{isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
						{isSaving ? "Saving..." : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
