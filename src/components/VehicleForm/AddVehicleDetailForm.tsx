import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { OwnedBy, ownedByLabels } from "@/enums/OwnedBy";
import { VehicleBodyType } from "@/enums/VehicleBodyType";
import type { MasterOption } from "@/interfaces/EntityMaster";
import { useGetClientMasterQuery, useGetTransporterMasterQuery, useGetVehicleMasterQuery } from "@/store/services/api/Master";
import { ServiceMaintenanceForm, type ServiceMaintenanceHandle, type ServiceMaintenanceValues } from "@/components/VehicleForm/ServiceMaintenanceForm";
import { digitsOnly } from "@/lib/formValidation";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors, type ApplyApiError } from "@/hooks/useFieldErrors";

export type VehicleDetailFormValues = {
	client: string;
	transporter: string;
	vehicleNo: string;
	ownerName: string;
	ownedBy: string;
	vehicleBrand: string;
	vehicleModel: string;
	vehicleBody: string;
	capacity: string;
	manufactureDate: string;
	purchaseDate: string;
};

/** Form field key -> backend field name(s), so API errors land under the right input. */
const detailFieldAliases = {
	client: [],
	transporter: [],
	vehicleNo: ["vehicle"],
	ownerName: [],
	ownedBy: [],
	vehicleBrand: [],
	vehicleModel: [],
	vehicleBody: [],
	capacity: [],
	manufactureDate: [],
	purchaseDate: [],
} as const;
type DetailFieldKey = keyof typeof detailFieldAliases;

type AddVehicleDetailFormProps = {
	/** When set, the form opens in edit mode with these values. */
	initialValues?: Partial<VehicleDetailFormValues> | null;
	onClose: () => void;
	onSubmit: (values: VehicleDetailFormValues) => void | Promise<void>;
	onSaveService: (values: ServiceMaintenanceValues, applyApiError?: ApplyApiError) => void;
};

const tabs = ["Add Vehicle Detail", "Service And Maintenance"] as const;
type DetailTab = (typeof tabs)[number];

const ownedByOptions = Object.values(OwnedBy).map((value) => ({
	id: value,
	name: ownedByLabels[value],
}));
const bodyOptions = Object.values(VehicleBodyType);

const today = () => {
	const now = new Date();
	const month = String(now.getMonth() + 1).padStart(2, "0");
	const day = String(now.getDate()).padStart(2, "0");
	return `${now.getFullYear()}-${month}-${day}`;
};

const detailDefaults = (): VehicleDetailFormValues => ({
	client: "",
	transporter: "",
	vehicleNo: "",
	ownerName: "",
	ownedBy: "",
	vehicleBrand: "",
	vehicleModel: "",
	vehicleBody: "",
	capacity: "0",
	manufactureDate: today(),
	purchaseDate: today(),
});

export function AddVehicleDetailForm({ initialValues, onClose, onSubmit, onSaveService }: AddVehicleDetailFormProps) {
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const isEdit = Boolean(initialValues);
	const titleId = useId();
	const serviceRef = useRef<ServiceMaintenanceHandle>(null);
	const { data: clients = [] } = useGetClientMasterQuery();
	const { data: allVehicles = [] } = useGetVehicleMasterQuery();
	const visibleTabs = useMemo(() => (isEdit ? (["Add Vehicle Detail"] as const) : tabs), [isEdit]);
	const [activeTab, setActiveTab] = useState<DetailTab>("Add Vehicle Detail");
	const [maxUnlockedTabIndex, setMaxUnlockedTabIndex] = useState(0);
	const [detailSaved, setDetailSaved] = useState(isEdit);
	const [values, setValues] = useState<VehicleDetailFormValues>(() => ({
		...detailDefaults(),
		...initialValues,
	}));
	const [formError, setFormError] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } =
		useFieldErrors<DetailFieldKey>(detailFieldAliases);
	const { data: transporters = [] } = useGetTransporterMasterQuery(
		values.client ? { client: values.client } : undefined,
		{ skip: !values.client },
	);
	const vehicles = useMemo(
		() =>
			allVehicles.filter((item) => {
				const clientOk = !values.client || !item.clientId || item.clientId === values.client;
				const transporterOk = !values.transporter || item.transporterId === values.transporter;
				return clientOk && transporterOk;
			}),
		[allVehicles, values.client, values.transporter],
	);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [onClose]);

	useEffect(() => {
		if (!values.transporter) return;
		if (transporters.some((item) => item.id === values.transporter)) return;
		setValues((current) => ({ ...current, transporter: "", vehicleNo: "" }));
	}, [transporters, values.transporter]);

	useEffect(() => {
		if (!values.vehicleNo) return;
		if (vehicles.some((item) => item.id === values.vehicleNo || item.name === values.vehicleNo)) return;
		setValues((current) => ({ ...current, vehicleNo: "" }));
	}, [vehicles, values.vehicleNo]);

	const inputClass = `h-[37px] w-full rounded-lg border px-3 text-[12px] font-normal outline-none transition focus:ring-2 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/[0.08] [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;
	const labelClass = `block min-w-0 text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;

	const update = (name: keyof VehicleDetailFormValues, value: string) => {
		setValues((current) => {
			const next = { ...current, [name]: value };
			if (name === "client") {
				next.transporter = "";
				next.vehicleNo = "";
			}
			if (name === "transporter") next.vehicleNo = "";
			return next;
		});
		setFormError("");
		clearFieldError(name);
	};

	const selectTab = (tab: DetailTab) => {
		const nextIndex = visibleTabs.indexOf(tab as (typeof visibleTabs)[number]);
		if (nextIndex < 0 || nextIndex > maxUnlockedTabIndex) {
			toast.info("Save the current tab before moving to the next one.");
			return;
		}
		setActiveTab(tab);
		setFormError("");
	};

	const resetTab = () => {
		if (!isEdit && activeTab === "Service And Maintenance") serviceRef.current?.reset();
		else setValues({ ...detailDefaults(), ...initialValues });
		setFormError("");
		clearFieldErrors();
	};

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (isSubmitting) return;
		if (!isEdit && activeTab === "Service And Maintenance") {
			if (!detailSaved) {
				toast.info("Save vehicle details before saving service maintenance.");
				setActiveTab("Add Vehicle Detail");
				return;
			}
			const result = serviceRef.current?.submit();
			if (!result || "error" in result) {
				setFormError(result && "error" in result ? result.error : "Select a type.");
				return;
			}
			onSaveService(result.values, serviceRef.current?.applyApiError);
			return;
		}
		if (!values.client || !values.transporter || !values.vehicleNo) {
			const errors: Partial<Record<DetailFieldKey, string>> = {};
			if (!values.client) errors.client = "Client is required.";
			if (!values.transporter) errors.transporter = "Transporter is required.";
			if (!values.vehicleNo) errors.vehicleNo = "Vehicle is required.";
			setFormError("");
			setFieldErrors(errors);
			return;
		}
		setFormError("");
		clearFieldErrors();
		setIsSubmitting(true);
		try {
			await onSubmit({ ...values, capacity: values.capacity.trim() || "0" });
			setDetailSaved(true);
			if (isEdit) {
				onClose();
				return;
			}
			setMaxUnlockedTabIndex((current) => Math.max(current, 1));
			setActiveTab("Service And Maintenance");
			setFormError("");
		} catch (error) {
			const message = applyApiError(error, "Could not save vehicle details.");
			if (message) {
				setFormError(message);
				toast.error(message);
			}
		} finally {
			setIsSubmitting(false);
		}
	};

	const field = (label: string, control: ReactNode, required?: boolean, errorKey?: DetailFieldKey) => (
		<label className={labelClass}>
			<span className="mb-1.5 flex items-center gap-1">
				{label}
				{required ? <span className="text-rose-400">*</span> : null}
			</span>
			{control}
			{errorKey && <FieldError message={fieldErrors[errorKey]} isDark={isDark} />}
		</label>
	);

	const select = (
		name: keyof VehicleDetailFormValues,
		placeholder: string,
		options: string[] | MasterOption[],
		required?: boolean,
		disabled = false,
	) => (
		<select
			required={required}
			disabled={disabled}
			value={values[name]}
			onChange={(event) => update(name, event.target.value)}
			aria-invalid={Boolean(fieldErrors[name])}
			className={inputClass}
		>
			<option value="">{placeholder}</option>
			{options.map((option) => {
				const value = typeof option === "string" ? option : option.id;
				const label = typeof option === "string" ? option : option.name;
				return <option key={value} value={value}>{label}</option>;
			})}
		</select>
	);

	return (
		<div
			className={`fixed inset-0 z-[800] flex items-center justify-center p-2 backdrop-blur-sm sm:p-4 ${isDark ? "bg-[#020718]/80" : "bg-slate-900/50"}`}
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<form
				onSubmit={handleSubmit}
				className={`app-dialog-panel flex w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}
				aria-labelledby={titleId}
			>
				<header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
					<div>
						<p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Fleet operations</p>
						<h2 id={titleId} className="text-[15px] font-semibold">{isEdit ? "Edit Vehicle Detail" : "Add Vehicle Detail"}</h2>
					</div>
					<button type="button" onClick={onClose} aria-label="Close vehicle detail form" className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}>
						<X className="h-5 w-5 stroke-[3]" />
					</button>
				</header>

				{!isEdit ? (
					<nav aria-label="Vehicle detail sections" className="shrink-0 overflow-x-auto px-5 pt-4 sm:px-6">
						<div className={`flex min-w-max border-b ${isDark ? "border-white/[0.08]" : "border-slate-200"}`}>
							{visibleTabs.map((tab, index) => (
								<button
									key={tab}
									type="button"
									onClick={() => selectTab(tab)}
									disabled={index > maxUnlockedTabIndex}
									aria-current={activeTab === tab ? "step" : undefined}
									className={`min-h-[36px] whitespace-nowrap border-b px-4 text-[12px] transition disabled:cursor-not-allowed disabled:opacity-45 ${
										activeTab === tab
											? isDark
												? "border-cyan-300/40 bg-cyan-300/[0.08] font-semibold text-cyan-100"
												: "border-cyan-500 bg-cyan-50 font-semibold text-cyan-800"
											: isDark
												? "border-transparent font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
												: "border-transparent font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
									}`}
								>
									{tab}
								</button>
							))}
						</div>
					</nav>
				) : null}

				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
					{formError && (
						<p role="alert" className={`mb-5 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
							{formError}
						</p>
					)}
					{isEdit || activeTab === "Add Vehicle Detail" ? (
						<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
							{field("Client", select("client", "Select Client", clients, true), true, "client")}
							{field(
								"Transporter",
								select(
									"transporter",
									"Select Transporter",
									transporters,
									true,
									!values.client,
								),
								true,
								"transporter",
							)}
							{field(
								"Vehicle",
								select(
									"vehicleNo",
									"Select Vehicle",
									vehicles,
									true,
									!values.transporter,
								),
								true,
								"vehicleNo",
							)}
							{field("Owner Name", <input value={values.ownerName} placeholder="Owner Name" onChange={(event) => update("ownerName", event.target.value)} aria-invalid={Boolean(fieldErrors.ownerName)} className={inputClass} />, undefined, "ownerName")}
							{field("Owned By", select("ownedBy", "Select", ownedByOptions), undefined, "ownedBy")}
							{field("Vehicle Brand", <input value={values.vehicleBrand} placeholder="Vehicle Brand" onChange={(event) => update("vehicleBrand", event.target.value)} aria-invalid={Boolean(fieldErrors.vehicleBrand)} className={inputClass} />, undefined, "vehicleBrand")}
							{field("Vehicle Model", <input value={values.vehicleModel} placeholder="Vehicle Model" onChange={(event) => update("vehicleModel", event.target.value)} aria-invalid={Boolean(fieldErrors.vehicleModel)} className={inputClass} />, undefined, "vehicleModel")}
							{field("Vehicle Body", select("vehicleBody", "Select", bodyOptions), undefined, "vehicleBody")}
							{field("Capacity", <input type="text" inputMode="numeric" value={values.capacity} onChange={(event) => update("capacity", digitsOnly(event.target.value))} aria-invalid={Boolean(fieldErrors.capacity)} className={inputClass} />, undefined, "capacity")}
							{field("Manufacture Date", <input type="date" value={values.manufactureDate} onChange={(event) => update("manufactureDate", event.target.value)} aria-invalid={Boolean(fieldErrors.manufactureDate)} className={inputClass} />, undefined, "manufactureDate")}
							{field("Purchase Date", <input type="date" value={values.purchaseDate} onChange={(event) => update("purchaseDate", event.target.value)} aria-invalid={Boolean(fieldErrors.purchaseDate)} className={inputClass} />, undefined, "purchaseDate")}
						</div>
					) : (
						<ServiceMaintenanceForm ref={serviceRef} />
					)}
				</div>

				<footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
					{isEdit ? (
						<button
							type="button"
							onClick={onClose}
							className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-white/[0.08] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}
						>
							Close
						</button>
					) : null}
					<button type="button" onClick={resetTab} disabled={isSubmitting} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition disabled:opacity-50 ${isDark ? "border-white/[0.08] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
						Reset
					</button>
					<button type="submit" disabled={isSubmitting} className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
						{isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
						{isEdit
							? "Update"
							: activeTab === "Add Vehicle Detail"
								? "Save & Continue"
								: "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
