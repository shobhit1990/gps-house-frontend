import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCloseOnOutsideClick } from "@/hooks/useCloseOnOutsideClick";
import { useTheme } from "next-themes";
import {
	ArrowUpDown,
	ChevronDown,
	Columns3,
	Copy,
	Loader2,
	Pencil,
	Plus,
	Power,
	RefreshCw,
	Search,
	Trash2,
	Upload,
} from "lucide-react";
import { toast } from "sonner";
import { ChangeStatusDialog } from "@/components/common/ChangeStatusDialog";
import { DeleteConfirmDialog } from "@/components/common/DeleteConfirmDialog";
import { AlertModal } from "@/components/Alert/AlertModal";
import { BulkUploadDialog } from "@/components/Alert/BulkUploadDialog";
import { EmptyTableRow, TableFooter } from "@/components/Alert/AlertTable";
import {
	cardClass,
	checkboxClass,
	dangerButtonClass,
	filterCardClass,
	inputClass,
	primaryButtonClass,
	refreshButtonClass,
	searchIconClass,
	searchInputClass,
	secondaryButtonClass,
	tableHeadRowClass,
	tableRowClass,
	thClass,
	toolbarClass,
} from "@/components/Alert/alertTheme";
import { Sidebar } from "@/components/layout/Sidebar";
import { actionIconButtonClass } from "@/lib/actionIconButtonClass";
import { useGetClientMasterQuery, useGetTransporterMasterQuery, useGetVehicleMasterQuery } from "@/store/services/api/Master";
import {
	useCreateServiceMaintenanceMutation,
	useDeleteServiceMaintenanceMutation,
	useGetServiceMaintenancesQuery,
	useUpdateServiceMaintenanceMutation,
	useUpdateServiceMaintenanceStatusMutation,
} from "@/store/services/api/ServiceMaintenance";
import { useAuth } from "@/contexts/AuthContext";
import { Status, statusLabel } from "@/enums/Status";
import type { CreateServiceMaintenanceRequest, ServiceMaintenance, ServiceMaintenanceVehicle } from "@/interfaces/ServiceMaintenance";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";

/** Form field key -> backend field name(s), so API errors land under the right input. */
const serviceFieldAliases = {
	serviceName: [],
	vehicleNo: ["vehicle"],
	remark: [],
	odometerInterval: [],
	lastServiceOdometer: [],
	engineInterval: [],
	lastServiceEngine: [],
	daysInterval: [],
	lastServiceDate: [],
	odometerLeft: [],
	engineLeft: [],
	daysLeft: [],
	documentFile: ["serviceDocument"],
} as const;
type ServiceFieldKey = keyof typeof serviceFieldAliases;

type ServiceRow = {
	id: string;
	vehicleNo: string;
	serviceName: string;
	odometerInterval: string;
	lastServiceOdometer: string;
	nextServiceDueOdometer: string;
	currentOdometer: string;
	kmLeft: string;
	odometerLeft: string;
	engineHoursInterval: string;
	lastServiceEngineHour: string;
	nextServiceDueEngineHour: string;
	engineHourLeft: string;
	daysInterval: string;
	lastServiceOn: string;
	nextServiceDueOn: string;
	daysLeftForNext: string;
	daysLeft: string;
	updateRecord: string;
	remark: string;
	uploadDoc: string;
	clone: string;
	status: Status;
	reason: string;
	client: string;
	transporter: string;
	vehicleId: string;
};

type ColumnKey = Exclude<keyof ServiceRow, "id" | "client" | "transporter" | "vehicleId">;

const columns: { key: ColumnKey; label: string }[] = [
	{ key: "vehicleNo", label: "Vehicle No." },
	{ key: "serviceName", label: "Service Name" },
	{ key: "odometerInterval", label: "Odometer Interval" },
	{ key: "lastServiceOdometer", label: "Last Service Odometer" },
	{ key: "nextServiceDueOdometer", label: "Next Service Due On Odometer" },
	{ key: "currentOdometer", label: "Current Odometer" },
	{ key: "kmLeft", label: "KM Left for Next Service" },
	{ key: "odometerLeft", label: "Odometer Left" },
	{ key: "engineHoursInterval", label: "Engine Hours Interval" },
	{ key: "lastServiceEngineHour", label: "Last Service Engine Hour" },
	{ key: "nextServiceDueEngineHour", label: "Next Service Due On Engine Hour" },
	{ key: "engineHourLeft", label: "Engine Hour Left" },
	{ key: "daysInterval", label: "Days Interval" },
	{ key: "lastServiceOn", label: "Last Service On" },
	{ key: "nextServiceDueOn", label: "Next Service Due On" },
	{ key: "daysLeftForNext", label: "Days Left for Next Service" },
	{ key: "daysLeft", label: "Days Left" },
	{ key: "updateRecord", label: "Update Record" },
	{ key: "remark", label: "Remark" },
	{ key: "uploadDoc", label: "Upload Doc" },
	{ key: "clone", label: "Clone" },
	{ key: "status", label: "Status" },
	{ key: "reason", label: "Reason" },
];


const emptyForm = {
	serviceName: "",
	vehicleNo: "",
	remark: "",
	odometerEnabled: false,
	odometerInterval: "",
	lastServiceOdometer: "",
	engineEnabled: false,
	engineInterval: "",
	lastServiceEngine: "",
	daysEnabled: false,
	daysInterval: "",
	lastServiceDate: "",
	odometerLeftEnabled: false,
	odometerLeft: "",
	engineLeftEnabled: false,
	engineLeft: "",
	daysLeftEnabled: false,
	daysLeft: "",
	updateRecord: false,
	notifyMobile: false,
	documentFile: null as File | null,
	visibleToDriver: false,
};

type FormState = typeof emptyForm;

const text = (value?: string | number | null) => (value === undefined || value === null ? "" : String(value));

const refId = (value?: string | number | { id?: string | number; externalId?: string } | null) => {
	if (value === undefined || value === null) return "";
	if (typeof value === "object") return String(value.externalId ?? value.id ?? "").trim();
	return String(value).trim();
};

const vehicleId = (vehicle: ServiceMaintenanceVehicle) =>
	typeof vehicle === "string"
		? vehicle.trim()
		: String(vehicle.externalId ?? vehicle.id ?? vehicle.vehicle ?? vehicle.vehicleNo ?? vehicle.name ?? "").trim();

const vehicleLabel = (vehicle: ServiceMaintenanceVehicle) =>
	typeof vehicle === "string" ? vehicle : vehicle.vehicle ?? vehicle.vehicleNo ?? vehicle.name ?? "";

const nestedRef = (
	vehicle: ServiceMaintenanceVehicle,
	key: "client" | "transporter",
) => (typeof vehicle === "object" && vehicle ? refId(vehicle[key]) : "");

const dateLabel = (value?: string) => {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
};

const toDateInput = (value?: string) => {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value.slice(0, 10);
	return date.toISOString().slice(0, 10);
};

const currentStatus = (value?: string) =>
	String(value ?? "").trim().toLowerCase() === Status.INACTIVE ? Status.INACTIVE : Status.ACTIVE;

const difference = (due?: number, current?: number) =>
	typeof due === "number" && typeof current === "number" ? String(due - current) : "";

const daysUntil = (value?: string) => {
	if (!value) return "";
	const due = new Date(value);
	if (Number.isNaN(due.getTime())) return "";
	return String(Math.ceil((due.getTime() - Date.now()) / 86_400_000));
};

/** Empty optional numeric inputs are left out; anything else must be a non-negative number. */
const optionalNumber = (value: string): number | undefined | null => {
	if (!value.trim()) return undefined;
	const parsed = Number(value);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

/** Strips server-managed fields so a record can be posted again as a clone; the stored document is not re-sent. */
const toCreateRequest = (record: ServiceMaintenance): CreateServiceMaintenanceRequest => ({
	serviceName: record.serviceName,
	vehicle: vehicleId(record.vehicle),
	remark: record.remark,
	odometerIntervalEnabled: Boolean(record.odometerIntervalEnabled),
	odometerInterval: record.odometerInterval,
	lastServiceOdometer: record.lastServiceOdometer,
	engineIntervalEnabled: Boolean(record.engineIntervalEnabled),
	engineInterval: record.engineInterval,
	lastServiceEngine: record.lastServiceEngine,
	daysIntervalEnabled: Boolean(record.daysIntervalEnabled),
	daysInterval: record.daysInterval,
	lastServiceDate: record.lastServiceDate,
	odometerLeftEnabled: Boolean(record.odometerLeftEnabled),
	odometerLeft: record.odometerLeft,
	engineLeftEnabled: Boolean(record.engineLeftEnabled),
	engineLeft: record.engineLeft,
	daysLeftEnabled: Boolean(record.daysLeftEnabled),
	daysLeft: record.daysLeft,
	updateRecord: Boolean(record.updateRecord),
	mobile: Boolean(record.mobile),
	allowVisibilityToDriver: Boolean(record.allowVisibilityToDriver),
});

export default function ServiceAndMaintenance() {
	const { data: clients = [] } = useGetClientMasterQuery();
	const { data: allVehicles = [] } = useGetVehicleMasterQuery();
	const { data: services = [], isFetching, refetch } = useGetServiceMaintenancesQuery();
	const [createService, { isLoading: isCreating }] = useCreateServiceMaintenanceMutation();
	const [updateService, { isLoading: isUpdating }] = useUpdateServiceMaintenanceMutation();
	const [updateServiceStatus, { isLoading: isUpdatingStatus }] = useUpdateServiceMaintenanceStatusMutation();
	const [deleteService, { isLoading: isDeleting }] = useDeleteServiceMaintenanceMutation();
	const isSaving = isCreating || isUpdating;
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const fileRef = useRef<HTMLInputElement>(null);
	const [client, setClient] = useState("");
	const [transporter, setTransporter] = useState("");
	const [vehicle, setVehicle] = useState("");
	const [applied, setApplied] = useState({ client: "", transporter: "", vehicle: "" });
	const {
		data: transporters = [],
		isLoading: transportersLoading,
		isFetching: transportersFetching,
	} = useGetTransporterMasterQuery(client ? { client } : undefined, { skip: !client });
	const filterVehicles = useMemo(() => {
		if (!client || !transporter) return [];
		return allVehicles.filter((item) => {
			const clientOk = !item.clientId || item.clientId === client;
			return clientOk && item.transporterId === transporter;
		});
	}, [allVehicles, client, transporter]);

	useEffect(() => {
		if (!transporter || !client) return;
		if (transportersLoading || transportersFetching) return;
		if (transporters.some((item) => item.id === transporter)) return;
		setTransporter("");
		setVehicle("");
	}, [client, transporter, transporters, transportersFetching, transportersLoading]);

	useEffect(() => {
		if (!vehicle || !transporter) return;
		if (filterVehicles.some((item) => item.id === vehicle)) return;
		setVehicle("");
	}, [vehicle, transporter, filterVehicles]);
	const rows = useMemo<ServiceRow[]>(() => {
		const vehicleById = new Map(allVehicles.map((item) => [item.id, item]));
		return services.map((service) => {
			const serviceVehicleId = vehicleId(service.vehicle);
			const masterVehicle = vehicleById.get(serviceVehicleId);
			const client =
				refId(service.client) || nestedRef(service.vehicle, "client") || masterVehicle?.clientId || "";
			const transporter =
				refId(service.transporter) ||
				nestedRef(service.vehicle, "transporter") ||
				masterVehicle?.transporterId ||
				"";
			return {
				id: service.externalId || String(service.id ?? ""),
				vehicleNo: masterVehicle?.name ?? vehicleLabel(service.vehicle),
				serviceName: service.serviceName ?? "",
				odometerInterval: text(service.odometerInterval),
				lastServiceOdometer: text(service.lastServiceOdometer),
				nextServiceDueOdometer: text(service.nextServiceDueOdometer),
				currentOdometer: text(service.currentOdometer),
				kmLeft: difference(service.nextServiceDueOdometer, service.currentOdometer),
				odometerLeft: text(service.odometerLeft),
				engineHoursInterval: text(service.engineInterval),
				lastServiceEngineHour: text(service.lastServiceEngine),
				nextServiceDueEngineHour: text(service.nextServiceDueEngineHour),
				engineHourLeft: text(service.engineLeft),
				daysInterval: text(service.daysInterval),
				lastServiceOn: dateLabel(service.lastServiceDate),
				nextServiceDueOn: dateLabel(service.nextServiceDueOn),
				daysLeftForNext: daysUntil(service.nextServiceDueOn),
				daysLeft: text(service.daysLeft),
				updateRecord: service.updateRecord ? "Yes" : "No",
				remark: service.remark ?? "",
				uploadDoc: service.serviceDocument ? "Uploaded" : "",
				clone: "Clone",
				status: currentStatus(service.status),
				reason:
					currentStatus(service.status) === Status.INACTIVE
						? (service.reason?.trim() ?? "")
						: "",
				client,
				transporter,
				vehicleId: serviceVehicleId,
			};
		});
	}, [services, allVehicles]);
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(0);
	const [hiddenColumns, setHiddenColumns] = useState<ColumnKey[]>([]);
	const [showColumns, setShowColumns] = useState(false);
	const columnVisibilityRef = useRef<HTMLDivElement>(null);
	useCloseOnOutsideClick(columnVisibilityRef, showColumns, () => setShowColumns(false));
	const [sortKey, setSortKey] = useState<ColumnKey>("vehicleNo");
	const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
	const [formOpen, setFormOpen] = useState(false);
	const [editingId, setEditingId] = useState<string | null>(null);
	const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
	const [form, setForm] = useState<FormState>(emptyForm);
	const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } =
		useFieldErrors<ServiceFieldKey>(serviceFieldAliases);
	const [pendingStatus, setPendingStatus] = useState<ServiceRow | null>(null);
	const [pendingDelete, setPendingDelete] = useState<ServiceRow | null>(null);
	const [selectedStatus, setSelectedStatus] = useState<Status>(Status.INACTIVE);
	const [statusReason, setStatusReason] = useState("");

	const pageSize = 10;
	const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.key));

	const filteredRows = useMemo(() => {
		const query = search.trim().toLowerCase();
		const matched = rows.filter((row) => {
			const matchesFilters =
				(!applied.client || row.client === applied.client) &&
				(!applied.transporter || row.transporter === applied.transporter) &&
				(!applied.vehicle || row.vehicleId === applied.vehicle);
			const matchesSearch = !query || Object.values(row).join(" ").toLowerCase().includes(query);
			return matchesFilters && matchesSearch;
		});
		return [...matched].sort((left, right) => {
			const result = String(left[sortKey] ?? "").localeCompare(String(right[sortKey] ?? ""), undefined, { numeric: true });
			return sortDir === "asc" ? result : -result;
		});
	}, [rows, applied, search, sortKey, sortDir]);

	const pageRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize);

	const fieldClass = (disabled = false) =>
		`h-10 w-full rounded-lg border px-3 text-xs outline-none transition ${
			disabled
				? isDark
					? "cursor-not-allowed border-white/[0.06] bg-white/[0.03] text-slate-600 placeholder:text-slate-600"
					: "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 placeholder:text-slate-400"
				: isDark
					? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 [color-scheme:dark]"
					: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400"
		}`;

	const labelClass = `text-xs font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;
	const sectionClass = `border-t pt-5 text-[13px] font-semibold ${isDark ? "border-white/[0.08] text-white" : "border-slate-200 text-slate-900"}`;

	const patch = (next: Partial<FormState>) => {
		setForm((current) => ({ ...current, ...next }));
		// Editing a field clears its own error message.
		(Object.keys(next) as ServiceFieldKey[]).forEach((key) => clearFieldError(key));
	};

	const closeForm = () => {
		setFormOpen(false);
		setEditingId(null);
		setForm(emptyForm);
		clearFieldErrors();
		if (fileRef.current) fileRef.current.value = "";
	};

	const openForm = () => {
		setEditingId(null);
		setForm(emptyForm);
		clearFieldErrors();
		if (fileRef.current) fileRef.current.value = "";
		setFormOpen(true);
	};

	const openEdit = (row: ServiceRow) => {
		const record = services.find((service) => service.externalId === row.id);
		if (!record) {
			toast.error("Could not load this service for editing.");
			return;
		}
		setEditingId(row.id);
		setForm({
			serviceName: record.serviceName ?? "",
			vehicleNo: vehicleId(record.vehicle),
			remark: record.remark ?? "",
			odometerEnabled: Boolean(record.odometerIntervalEnabled),
			odometerInterval: text(record.odometerInterval),
			lastServiceOdometer: text(record.lastServiceOdometer),
			engineEnabled: Boolean(record.engineIntervalEnabled),
			engineInterval: text(record.engineInterval),
			lastServiceEngine: text(record.lastServiceEngine),
			daysEnabled: Boolean(record.daysIntervalEnabled),
			daysInterval: text(record.daysInterval),
			lastServiceDate: toDateInput(record.lastServiceDate),
			odometerLeftEnabled: Boolean(record.odometerLeftEnabled),
			odometerLeft: text(record.odometerLeft),
			engineLeftEnabled: Boolean(record.engineLeftEnabled),
			engineLeft: text(record.engineLeft),
			daysLeftEnabled: Boolean(record.daysLeftEnabled),
			daysLeft: text(record.daysLeft),
			updateRecord: Boolean(record.updateRecord),
			notifyMobile: Boolean(record.mobile),
			documentFile: null,
			visibleToDriver: Boolean(record.allowVisibilityToDriver),
		});
		if (fileRef.current) fileRef.current.value = "";
		clearFieldErrors();
		setFormOpen(true);
	};

	const buildPayload = (): CreateServiceMaintenanceRequest | null => {
		if (!form.serviceName.trim() || !form.vehicleNo) {
			const errors: Partial<Record<ServiceFieldKey, string>> = {};
			if (!form.serviceName.trim()) errors.serviceName = "Service Name is required.";
			if (!form.vehicleNo) errors.vehicleNo = "Vehicle is required.";
			setFieldErrors(errors);
			return null;
		}
		clearFieldErrors();
		const numbers = {
			odometerInterval: form.odometerEnabled ? optionalNumber(form.odometerInterval) : undefined,
			lastServiceOdometer: form.odometerEnabled ? optionalNumber(form.lastServiceOdometer) : undefined,
			engineInterval: form.engineEnabled ? optionalNumber(form.engineInterval) : undefined,
			lastServiceEngine: form.engineEnabled ? optionalNumber(form.lastServiceEngine) : undefined,
			daysInterval: form.daysEnabled ? optionalNumber(form.daysInterval) : undefined,
			odometerLeft: form.odometerLeftEnabled ? optionalNumber(form.odometerLeft) : undefined,
			engineLeft: form.engineLeftEnabled ? optionalNumber(form.engineLeft) : undefined,
			daysLeft: form.daysLeftEnabled ? optionalNumber(form.daysLeft) : undefined,
		};
		// if (Object.values(numbers).some((value) => value === null)) {
		// 	toast.error("Interval and trigger values must be valid non-negative numbers.");
		// 	return null;
		// }
		return {
			serviceName: form.serviceName.trim(),
			vehicle: form.vehicleNo,
			remark: form.remark.trim() || undefined,
			odometerIntervalEnabled: form.odometerEnabled,
			odometerInterval: numbers.odometerInterval ?? undefined,
			lastServiceOdometer: numbers.lastServiceOdometer ?? undefined,
			engineIntervalEnabled: form.engineEnabled,
			engineInterval: numbers.engineInterval ?? undefined,
			lastServiceEngine: numbers.lastServiceEngine ?? undefined,
			daysIntervalEnabled: form.daysEnabled,
			daysInterval: numbers.daysInterval ?? undefined,
			lastServiceDate: form.daysEnabled && form.lastServiceDate ? form.lastServiceDate : undefined,
			odometerLeftEnabled: form.odometerLeftEnabled,
			odometerLeft: numbers.odometerLeft ?? undefined,
			engineLeftEnabled: form.engineLeftEnabled,
			engineLeft: numbers.engineLeft ?? undefined,
			daysLeftEnabled: form.daysLeftEnabled,
			daysLeft: numbers.daysLeft ?? undefined,
			updateRecord: form.updateRecord,
			mobile: form.notifyMobile,
			serviceDocument: form.documentFile ?? undefined,
			allowVisibilityToDriver: form.visibleToDriver,
		};
	};

	const refreshTable = async (options?: { clearFilters?: boolean }) => {
		if (options?.clearFilters) {
			setApplied({ client: "", transporter: "", vehicle: "" });
			setClient("");
			setTransporter("");
			setVehicle("");
			setSearch("");
		}
		setPage(0);
		await refetch();
	};

	const saveForm = async () => {
		if (isSaving) return;
		const body = buildPayload();
		if (!body) return;
		try {
			if (editingId) {
				await updateService({ externalId: editingId, body }).unwrap();
				toast.success("Service updated.");
				closeForm();
				await refreshTable();
			} else {
				await createService(body).unwrap();
				toast.success("Service saved.");
				closeForm();
				// Clear filters/search so the new row is not hidden by a prior Search.
				await refreshTable({ clearFilters: true });
			}
		} catch (error) {
			const general = applyApiError(error, "Could not save the service.");
			if (general) toast.error(general);
		}
	};

	const cloneService = async (externalId: string) => {
		const record = services.find((service) => service.externalId === externalId);
		if (!record) return;
		try {
			await createService(toCreateRequest(record)).unwrap();
			toast.success("Service cloned.");
			await refreshTable({ clearFilters: true });
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not clone the service."));
		}
	};

	const closeStatusDialog = () => {
		setPendingStatus(null);
		setStatusReason("");
	};

	const confirmStatusChange = async () => {
		if (!pendingStatus?.id) return;
		if (selectedStatus === pendingStatus.status) {
			toast.error("Select a different status to change.");
			return;
		}
		if (selectedStatus === Status.INACTIVE && !statusReason.trim()) {
			toast.error("Please enter a reason when setting Inactive.");
			return;
		}
		try {
			await updateServiceStatus({
				externalId: pendingStatus.id,
				status: selectedStatus,
				reason: selectedStatus === Status.INACTIVE ? statusReason.trim() : "",
			}).unwrap();
			toast.success(`${pendingStatus.serviceName || "Service"} is now ${statusLabel(selectedStatus).toLowerCase()}.`);
			closeStatusDialog();
			await refreshTable();
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not update the service status."));
		}
	};

	const confirmDelete = async () => {
		if (!pendingDelete?.id) return;
		try {
			await deleteService(pendingDelete.id).unwrap();
			toast.success("Service deleted.");
			setPendingDelete(null);
			await refreshTable();
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not delete the service."));
		}
	};

	const sortBy = (key: ColumnKey) => {
		if (sortKey === key) setSortDir((current) => (current === "asc" ? "desc" : "asc"));
		else {
			setSortKey(key);
			setSortDir("asc");
		}
	};

	const checkField = (label: string, checked: boolean, onCheck: (checked: boolean) => void, control: ReactNode, errorKey?: ServiceFieldKey) => (
		<div>
			<label className={`flex items-center gap-2 ${labelClass}`}>
				<input type="checkbox" checked={checked} onChange={(event) => onCheck(event.target.checked)} className={checkboxClass} />
				{label}
			</label>
			<div className="mt-2">
				{control}
				{errorKey && <FieldError message={fieldErrors[errorKey]} isDark={isDark} />}
			</div>
		</div>
	);

	return (
		<div className={`relative min-h-screen overflow-x-hidden font-sans ${isDark ? "bg-[#03091c] text-white" : "bg-white text-slate-900"}`}>
			<div className="pointer-events-none fixed inset-0 overflow-hidden">
				<div className="absolute -left-52 -top-56 h-[620px] w-[620px] rounded-full bg-violet-700/[0.12] blur-[160px]" />
				<div className="absolute right-[-200px] top-[10%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.08] blur-[170px]" />
			</div>
			<Sidebar onLogout={logout} />

			<main className="relative mx-auto max-w-[1900px] px-4 pb-8 pt-6 sm:px-6 lg:px-7 lg:pt-7">
				<section className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<p className={`mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Alerts</p>
						<div className="flex items-center gap-3">
							<h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${isDark ? "text-white" : "text-slate-900"}`}>Service & Maintenance</h1>
							<span className={`rounded-full border px-2.5 py-1 text-[10px] ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{rows.length} records</span>
						</div>
					</div>
					<button type="button" onClick={() => window.location.reload()} aria-label="Refresh services" className={refreshButtonClass(isDark)}>
						<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
					</button>
				</section>

				<section aria-label="Service filters" className={filterCardClass(isDark)}>
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
						<label className="sr-only" htmlFor="service-client">Client</label>
						<select
							id="service-client"
							value={client}
							onChange={(event) => {
								setClient(event.target.value);
								setTransporter("");
								setVehicle("");
							}}
							className={inputClass(isDark)}
						>
							<option value="">Select Client</option>
							{clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
						</select>
						<label className="sr-only" htmlFor="service-transporter">Transporter</label>
						<select
							id="service-transporter"
							value={transporter}
							disabled={transportersLoading || transportersFetching}
							onChange={(event) => {
								setTransporter(event.target.value);
								setVehicle("");
							}}
							className={`${inputClass(isDark)} disabled:cursor-not-allowed disabled:opacity-55`}
						>
							<option value="">
								{!client
									? "Select Transporter"
									: transportersLoading || transportersFetching
										? "Loading transporters…"
										: "Select Transporter"}
							</option>
							{transporters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
						</select>
						<label className="sr-only" htmlFor="service-vehicle">Vehicle</label>
						<select
							id="service-vehicle"
							value={vehicle}
							disabled={false}
							onChange={(event) => setVehicle(event.target.value)}
							className={`${inputClass(isDark)} disabled:cursor-not-allowed disabled:opacity-55`}
						>
							<option value="">Select Vehicle</option>
							{filterVehicles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
						</select>
						<button
							type="button"
							onClick={() => {
								const next = { client, transporter, vehicle };
								setApplied(next);
								setPage(0);
								const query = search.trim().toLowerCase();
								const matched = rows.filter((row) => {
									const matchesFilters =
										(!next.client || row.client === next.client) &&
										(!next.transporter || row.transporter === next.transporter) &&
										(!next.vehicle || row.vehicleId === next.vehicle);
									const matchesSearch =
										!query || Object.values(row).join(" ").toLowerCase().includes(query);
									return matchesFilters && matchesSearch;
								});
								if (matched.length === 0) {
									toast.message("No services for this filter.");
								} else {
									toast.success("Service & maintenance loaded");
								}
							}}
							className={primaryButtonClass(isDark)}
						>
							<Search className="h-3.5 w-3.5" /> Search
						</button>
					</div>
				</section>

				<section className={cardClass(isDark)}>
					<div className={toolbarClass(isDark)}>
						<label className="relative block min-w-0 sm:w-[300px]">
							<Search className={searchIconClass(isDark)} />
							<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search vehicle, service..." aria-label="Search services" className={searchInputClass(isDark)} />
						</label>
						<div className="flex flex-wrap items-center gap-2">
							<div ref={columnVisibilityRef} className="relative">
								<button type="button" onClick={() => setShowColumns((open) => !open)} aria-expanded={showColumns} className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-[11px] font-medium ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300" : "border-slate-200 bg-white text-slate-700"}`}>
									<Columns3 className="h-3.5 w-3.5" /> Column Visibility <ChevronDown className="h-3 w-3" />
								</button>
								{showColumns && (
									<div className={`absolute right-0 z-30 mt-2 max-h-72 w-64 overflow-y-auto rounded-lg border p-2 shadow-xl ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}>
										{columns.map((column) => (
											<label key={column.key} className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs ${isDark ? "text-slate-300 hover:bg-white/[0.05]" : "text-slate-700 hover:bg-slate-50"}`}>
												<input type="checkbox" checked={!hiddenColumns.includes(column.key)} onChange={() => setHiddenColumns((current) => current.includes(column.key) ? current.filter((item) => item !== column.key) : [...current, column.key])} className="h-3.5 w-3.5 accent-cyan-400" />
												{column.label}
											</label>
										))}
									</div>
								)}
							</div>
							<button type="button" onClick={() => setBulkUploadOpen(true)} className={`${secondaryButtonClass(isDark)} h-9 text-[11px]`}>
								<Upload className="h-3.5 w-3.5" /> Bulk Upload
							</button>
							<button type="button" onClick={openForm} className={`${primaryButtonClass(isDark)} h-9 text-[11px]`}>
								<Plus className="h-3.5 w-3.5" /> Add Service
							</button>
						</div>
					</div>

					<div className="app-table-scroll">
						<table className="w-full min-w-[2200px] border-collapse text-left">
							<thead>
								<tr className={tableHeadRowClass(isDark)}>
									{visibleColumns.map((column) => (
										<th key={column.key} scope="col" className={thClass}>
											<button type="button" onClick={() => sortBy(column.key)} className="inline-flex items-center gap-1.5 uppercase">
												{column.label}
												<ArrowUpDown className={`h-3 w-3 ${sortKey === column.key ? "opacity-100" : "opacity-50"}`} />
											</button>
										</th>
									))}
									<th scope="col" className={`${thClass} text-center`}>Actions</th>
								</tr>
							</thead>
							<tbody>
								{pageRows.length === 0 ? (
									<EmptyTableRow
										isDark={isDark}
										colSpan={visibleColumns.length + 1}
										title={rows.length === 0 ? "No services yet" : "No services match these filters"}
										hint={rows.length === 0 ? "Click “Add Service” to create one." : "Try clearing a filter or changing your search."}
									/>
								) : (
									pageRows.map((row) => (
										<tr key={row.id} className={tableRowClass(isDark)}>
											{visibleColumns.map((column) => (
												<td key={column.key} className="whitespace-nowrap px-4 py-3">
													{column.key === "status" ? (
														<span
															className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
																row.status === Status.ACTIVE
																	? isDark
																		? "border-emerald-300/25 bg-emerald-300/[0.10] text-emerald-200"
																		: "border-emerald-200 bg-emerald-50 text-emerald-700"
																	: isDark
																		? "border-rose-300/25 bg-rose-300/[0.08] text-rose-200"
																		: "border-rose-200 bg-rose-50 text-rose-700"
															}`}
														>
															<span
																className={`h-1.5 w-1.5 rounded-full ${
																	row.status === Status.ACTIVE ? "bg-emerald-400" : "bg-rose-400"
																}`}
															/>
															{statusLabel(row.status)}
														</span>
													) : (
														row[column.key] || "—"
													)}
												</td>
											))}
											<td className="px-4 py-2.5">
												<div className="flex items-center justify-center gap-1.5">
													<button
														type="button"
														title="Edit service"
														aria-label={`Edit ${row.serviceName || "service"}`}
														onClick={() => openEdit(row)}
														className={actionIconButtonClass(isDark, "cyan")}
													>
														<Pencil className="h-3.5 w-3.5" />
													</button>
													<button
														type="button"
														title="Change status"
														aria-label={`Change status of ${row.serviceName || "service"}`}
														onClick={() => {
															setSelectedStatus(row.status === Status.ACTIVE ? Status.INACTIVE : Status.ACTIVE);
															setStatusReason("");
															setPendingStatus(row);
														}}
														className={actionIconButtonClass(isDark, "violet")}
													>
														<Power className="h-3.5 w-3.5" />
													</button>
													<button
														type="button"
														title="Clone service"
														aria-label={`Clone ${row.serviceName || "service"}`}
														onClick={() => void cloneService(row.id)}
														className={actionIconButtonClass(isDark, "neutral")}
													>
														<Copy className="h-3.5 w-3.5" />
													</button>
													<button
														type="button"
														title="Delete service"
														aria-label={`Delete ${row.serviceName || "service"}`}
														onClick={() => setPendingDelete(row)}
														className={actionIconButtonClass(isDark, "rose")}
													>
														<Trash2 className="h-3.5 w-3.5" />
													</button>
												</div>
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>

					<TableFooter isDark={isDark} page={page} pageSize={pageSize} total={filteredRows.length} onPageChange={setPage} />
				</section>
			</main>

			<BulkUploadDialog open={bulkUploadOpen} onOpenChange={setBulkUploadOpen} />
			{formOpen && (
				<AlertModal
					isDark={isDark}
					title={editingId ? "Edit Service" : "Add Service"}
					onClose={closeForm}
					onSubmit={saveForm}
					footer={
						<>
							<button
								type="button"
								onClick={() => {
									if (editingId) {
										const row = rows.find((item) => item.id === editingId);
										if (row) openEdit(row);
										return;
									}
									setForm(emptyForm);
									clearFieldErrors();
									if (fileRef.current) fileRef.current.value = "";
								}}
								className={secondaryButtonClass(isDark)}
							>
								Reset
							</button>
							<button type="submit" disabled={isSaving} className={primaryButtonClass(isDark)}>
								{isSaving ? "Saving..." : editingId ? "Update" : "Save"}
							</button>
						</>
					}
				>
					<div className="space-y-6">
						<section>
							<h3 className={`mb-4 text-[13px] font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>Service Info</h3>
							<div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
								<label className={labelClass}>
									<span className="mb-1.5 block">Service Name <span className="text-rose-400">*</span></span>
									<input value={form.serviceName} placeholder="Service Name" aria-invalid={Boolean(fieldErrors.serviceName)} onChange={(event) => patch({ serviceName: event.target.value })} className={fieldClass()} />
									<FieldError message={fieldErrors.serviceName} isDark={isDark} />
								</label>
								<label className={labelClass}>
									<span className="mb-1.5 block">Vehicle <span className="text-rose-400">*</span></span>
									<select value={form.vehicleNo} aria-invalid={Boolean(fieldErrors.vehicleNo)} onChange={(event) => patch({ vehicleNo: event.target.value })} className={fieldClass()}>
										<option value="">Select Vehicles</option>
										{allVehicles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
									</select>
									<FieldError message={fieldErrors.vehicleNo} isDark={isDark} />
								</label>
								<label className={labelClass}>
									<span className="mb-1.5 block">Remark</span>
									<input value={form.remark} placeholder="Remark" aria-invalid={Boolean(fieldErrors.remark)} onChange={(event) => patch({ remark: event.target.value })} className={fieldClass()} />
									<FieldError message={fieldErrors.remark} isDark={isDark} />
								</label>
							</div>
						</section>

						<section>
							<h3 className={sectionClass}>Service Interval</h3>
							<div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
								{checkField("Odometer Interval", form.odometerEnabled, (checked) => patch({ odometerEnabled: checked, odometerInterval: checked ? form.odometerInterval : "", lastServiceOdometer: checked ? form.lastServiceOdometer : "" }), <input disabled={!form.odometerEnabled} value={form.odometerInterval} placeholder="Odometer Interval" aria-invalid={Boolean(fieldErrors.odometerInterval)} onChange={(event) => patch({ odometerInterval: event.target.value })} className={fieldClass(!form.odometerEnabled)} />, "odometerInterval")}
								<label className={labelClass}>
									<span className="mb-1.5 block">Last Service Odometer</span>
									<input disabled={!form.odometerEnabled} value={form.lastServiceOdometer} placeholder="Last Service Odometer" aria-invalid={Boolean(fieldErrors.lastServiceOdometer)} onChange={(event) => patch({ lastServiceOdometer: event.target.value })} className={fieldClass(!form.odometerEnabled)} />
									<FieldError message={fieldErrors.lastServiceOdometer} isDark={isDark} />
								</label>
								{checkField("Engine Interval", form.engineEnabled, (checked) => patch({ engineEnabled: checked, engineInterval: checked ? form.engineInterval : "", lastServiceEngine: checked ? form.lastServiceEngine : "" }), <input disabled={!form.engineEnabled} value={form.engineInterval} placeholder="Engine Interval" aria-invalid={Boolean(fieldErrors.engineInterval)} onChange={(event) => patch({ engineInterval: event.target.value })} className={fieldClass(!form.engineEnabled)} />, "engineInterval")}
								<label className={labelClass}>
									<span className="mb-1.5 block">Last Service Engine</span>
									<input disabled={!form.engineEnabled} value={form.lastServiceEngine} placeholder="Last Service Engine" aria-invalid={Boolean(fieldErrors.lastServiceEngine)} onChange={(event) => patch({ lastServiceEngine: event.target.value })} className={fieldClass(!form.engineEnabled)} />
									<FieldError message={fieldErrors.lastServiceEngine} isDark={isDark} />
								</label>
								{checkField("Days Interval", form.daysEnabled, (checked) => patch({ daysEnabled: checked, daysInterval: checked ? form.daysInterval : "", lastServiceDate: checked ? form.lastServiceDate : "" }), <input disabled={!form.daysEnabled} value={form.daysInterval} placeholder="Days Interval" aria-invalid={Boolean(fieldErrors.daysInterval)} onChange={(event) => patch({ daysInterval: event.target.value })} className={fieldClass(!form.daysEnabled)} />, "daysInterval")}
								<label className={labelClass}>
									<span className="mb-1.5 block">Last Service Date</span>
									<input disabled={!form.daysEnabled} type="date" value={form.lastServiceDate} aria-invalid={Boolean(fieldErrors.lastServiceDate)} onChange={(event) => patch({ lastServiceDate: event.target.value })} className={fieldClass(!form.daysEnabled)} />
									<FieldError message={fieldErrors.lastServiceDate} isDark={isDark} />
								</label>
							</div>
						</section>

						<section>
							<h3 className={sectionClass}>Service Trigger</h3>
							<div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
								{checkField("Odometer Left", form.odometerLeftEnabled, (checked) => patch({ odometerLeftEnabled: checked, odometerLeft: checked ? form.odometerLeft : "" }), <input disabled={!form.odometerLeftEnabled} value={form.odometerLeft} placeholder="Odometer Left" aria-invalid={Boolean(fieldErrors.odometerLeft)} onChange={(event) => patch({ odometerLeft: event.target.value })} className={fieldClass(!form.odometerLeftEnabled)} />, "odometerLeft")}
								{checkField("Engine Left", form.engineLeftEnabled, (checked) => patch({ engineLeftEnabled: checked, engineLeft: checked ? form.engineLeft : "" }), <input disabled={!form.engineLeftEnabled} value={form.engineLeft} placeholder="Engine Left" aria-invalid={Boolean(fieldErrors.engineLeft)} onChange={(event) => patch({ engineLeft: event.target.value })} className={fieldClass(!form.engineLeftEnabled)} />, "engineLeft")}
								{checkField("Days Left", form.daysLeftEnabled, (checked) => patch({ daysLeftEnabled: checked, daysLeft: checked ? form.daysLeft : "" }), <input disabled={!form.daysLeftEnabled} value={form.daysLeft} placeholder="Days Left" aria-invalid={Boolean(fieldErrors.daysLeft)} onChange={(event) => patch({ daysLeft: event.target.value })} className={fieldClass(!form.daysLeftEnabled)} />, "daysLeft")}
								<label className={`flex items-center gap-2 self-start pt-1 ${labelClass}`}>
									<input type="checkbox" checked={form.updateRecord} onChange={(event) => patch({ updateRecord: event.target.checked })} className={checkboxClass} />
									Update Record
								</label>
							</div>
						</section>

						<section>
							<h3 className={sectionClass}>Service Notifications</h3>
							<label className={`mt-4 flex items-center gap-2 ${labelClass}`}>
								<input type="checkbox" checked={form.notifyMobile} onChange={(event) => patch({ notifyMobile: event.target.checked })} className={checkboxClass} />
								Mobile
							</label>
						</section>

						<section>
							<h3 className={sectionClass}>Service Documents</h3>
							<label className={`mt-4 block ${labelClass}`}>
								<span className="mb-1.5 block">Upload Document <span className="font-normal text-slate-500">(Optional)</span></span>
								<span className="flex flex-wrap items-center gap-3">
									<input ref={fileRef} type="file" aria-label="Upload Document" onChange={(event) => patch({ documentFile: event.target.files?.[0] ?? null })} className={`h-10 min-w-[240px] flex-1 rounded-lg border px-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-transparent file:text-xs file:font-medium ${isDark ? "border-white/[0.09] bg-[#03091c]/70 text-slate-400 file:text-slate-200" : "border-slate-200 bg-white text-slate-600 file:text-slate-700"}`} />
									<button type="button" onClick={() => { patch({ documentFile: null }); if (fileRef.current) fileRef.current.value = ""; }} className={dangerButtonClass(isDark)}>Delete</button>
									<label className="flex items-center gap-2">
										<input type="checkbox" checked={form.visibleToDriver} onChange={(event) => patch({ visibleToDriver: event.target.checked })} className={checkboxClass} />
										Allow visibility to driver
									</label>
								</span>
								<FieldError message={fieldErrors.documentFile} isDark={isDark} />
							</label>
						</section>
					</div>
				</AlertModal>
			)}

			<ChangeStatusDialog
				isDark={isDark}
				open={Boolean(pendingStatus)}
				title="Change service status"
				entityName={pendingStatus?.serviceName || "this service"}
				entityNoun="service"
				currentStatus={pendingStatus?.status ?? Status.ACTIVE}
				selectedStatus={selectedStatus}
				onSelectedStatusChange={setSelectedStatus}
				reason={statusReason}
				onReasonChange={setStatusReason}
				isSubmitting={isUpdatingStatus}
				onCancel={closeStatusDialog}
				onConfirm={() => void confirmStatusChange()}
				titleId="service-status-title"
				zIndexClassName="z-[810]"
			/>

			<DeleteConfirmDialog
				isDark={isDark}
				open={!!pendingDelete}
				title="Delete service?"
				entityName={pendingDelete?.serviceName || "this service"}
				isSubmitting={isDeleting}
				onCancel={() => {
					if (!isDeleting) setPendingDelete(null);
				}}
				onConfirm={() => void confirmDelete()}
				titleId="service-delete-title"
				zIndexClassName="z-[810]"
			/>
		</div>
	);
}
