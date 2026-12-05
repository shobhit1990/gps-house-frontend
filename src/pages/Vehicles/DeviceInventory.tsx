import {useMemo, useState, useRef} from "react";
import { useCloseDetailsOnOutsideClick } from "@/hooks/useCloseOnOutsideClick";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Activity, ChevronDown, ChevronLeft, ChevronRight, Columns3, Download, Pencil, Plus, Power, RotateCcw, Search, Trash2, Upload, X } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { AddInventory, type InventoryFormValues } from "@/components/DeviceInventory/AddInventory";
import { UploadInventory, type UploadInventoryValues } from "@/components/DeviceInventory/UploadInventory";
import { ChangeStatusDialog } from "@/components/common/ChangeStatusDialog";
import { DeleteConfirmDialog } from "@/components/common/DeleteConfirmDialog";
import { useAuth } from "@/contexts/AuthContext";
import { actionIconButtonClass } from "@/lib/actionIconButtonClass";
import { AssignType } from "@/enums/AssignType";
import { Status, statusLabel } from "@/enums/Status";
import { useGetClientMasterQuery, useGetDeviceTypeMasterQuery, useGetTechnicianMasterQuery } from "@/store/services/api/Master";
import {
	useBulkUploadInventoryMutation,
	useCreateInventoryMutation,
	useDeleteInventoryMutation,
	useExportInventoryMutation,
	useGetInventoryQuery,
	useUpdateInventoryMutation,
} from "@/store/services/api/Inventory";
import type { CreateInventoryRequest, Inventory, InventoryStatus } from "@/interfaces/Inventory";
import { apiErrorMessage } from "@/lib/apiErrorMessage";

type InventoryRecord = InventoryFormValues & {
	id: string | number;
	externalId?: string;
	clientId?: string;
	deviceTypeId?: string;
	technicianId?: string;
	technician: string;
	inventoryStatus: string;
	added: string;
	packet: string;
	prt: string;
	transfer: string;
	reason: string;
};

type ColumnKey =
	| "inventoryType"
	| "imei"
	| "sim"
	| "operator"
	| "secondarySim"
	| "secondarySimOperator"
	| "deviceType"
	| "client"
	| "technician"
	| "inventoryStatus"
	| "status"
	| "reason"
	| "wirePlus"
	| "assigned"
	| "added"
	| "packet"
	| "prt"
	| "transfer";

type SummaryRow = {
	client: string;
	technician: string;
	inStock: number;
	used: number;
};

const columns: { key: ColumnKey; label: string }[] = [
	{ key: "inventoryType", label: "Inventory Type" },
	{ key: "imei", label: "Imei" },
	{ key: "sim", label: "Sim" },
	{ key: "operator", label: "Operator" },
	{ key: "secondarySim", label: "Secondary Sim Number" },
	{ key: "secondarySimOperator", label: "Secondary Sim Operator" },
	{ key: "deviceType", label: "Device Type" },
	{ key: "client", label: "Client" },
	{ key: "technician", label: "Technician" },
	{ key: "inventoryStatus", label: "Inventory Status" },
	{ key: "wirePlus", label: "Wire+" },
	{ key: "assigned", label: "Assigned" },
	{ key: "added", label: "Added" },
	{ key: "packet", label: "Packet" },
	{ key: "prt", label: "PRT" },
	{ key: "transfer", label: "Transfer" },
	{ key: "status", label: "Status" },
	{ key: "reason", label: "Reason" },
];

const statusOptions = ["All", "In Stock", "Used"];

const textValue = (value: unknown) => {
	if (typeof value === "string") return value.trim() ? value : "—";
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return "—";
};

const displayMonth = (value: string) => {
	const [year, month] = value.split("-");
	if (!year || !month) return textValue(value);
	return `${month}/${year}`;
};

const masterName = (
	options: { id: string; externalId?: string; name: string }[],
	id?: string | null,
	fallback = "",
) => {
	if (!id) return fallback;
	return options.find((option) => option.id === id || option.externalId === id)?.name || fallback;
};

const assignTypeLabel = (value?: string) => {
	const raw = String(value ?? "").trim().toLowerCase();
	if (raw === AssignType.CLIENT || raw === "client") return "Client";
	if (raw === AssignType.TECHNICIAN || raw === "technician") return "Technician";
	if (!raw) return "";
	return value ?? "";
};

/** Client assignment sends only `client`. Technician assignment sends only `technician`. */
const assignmentPayload = (assignType: string, clientId: string, technicianId: string) => {
	const type = assignType.trim().toLowerCase();
	if (type === AssignType.TECHNICIAN) {
		return { assignType: AssignType.TECHNICIAN, technician: technicianId.trim() || clientId.trim() };
	}
	return { assignType: type, client: clientId.trim() };
};

export default function DeviceInventory() {
	const { data: clientMaster = [] } = useGetClientMasterQuery();
	const { data: deviceTypeMaster = [] } = useGetDeviceTypeMasterQuery();
	const { data: technicianMaster = [] } = useGetTechnicianMasterQuery();
	const clients = clientMaster.map((client) => client.name);
	const { data: inventoryData = [], isLoading, isError, refetch } = useGetInventoryQuery();
	const [createInventory, { isLoading: isSavingInventory }] = useCreateInventoryMutation();
	const [updateInventory, { isLoading: isUpdatingInventory }] = useUpdateInventoryMutation();
	const [deleteInventory, { isLoading: isDeletingInventory }] = useDeleteInventoryMutation();
	const [bulkUploadInventory, { isLoading: isUploadingInventory }] = useBulkUploadInventoryMutation();
	const [exportInventory, { isLoading: isExportingInventory }] = useExportInventoryMutation();
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const [tab, setTab] = useState<"Details" | "Summary">("Details");
	const columnVisibilityRef = useRef<HTMLDetailsElement>(null);
	useCloseDetailsOnOutsideClick(columnVisibilityRef);
	const [search, setSearch] = useState("");
	const [summarySearch, setSummarySearch] = useState("");
	const [clientFilter, setClientFilter] = useState("");
	const [statusFilter, setStatusFilter] = useState("All");
	const [month, setMonth] = useState("");
	const [pageSize, setPageSize] = useState(10);
	const [page, setPage] = useState(0);
	const [summaryPage, setSummaryPage] = useState(0);
	const [hiddenColumns, setHiddenColumns] = useState<ColumnKey[]>([]);
	const [showAddDialog, setShowAddDialog] = useState(false);
	const [showUploadDialog, setShowUploadDialog] = useState(false);
	const [editingInventory, setEditingInventory] = useState<InventoryRecord | null>(null);
	const [uploadError, setUploadError] = useState("");
	const [inventoryError, setInventoryError] = useState("");
	const [pendingStatusInventory, setPendingStatusInventory] = useState<InventoryRecord | null>(null);
	const [pendingDelete, setPendingDelete] = useState<InventoryRecord | null>(null);
	const [selectedStatus, setSelectedStatus] = useState<Status>(Status.INACTIVE);
	const [statusReason, setStatusReason] = useState("");
	const isUpdatingStatus = isUpdatingInventory && Boolean(pendingStatusInventory);

	const deviceTypeNames = useMemo(
		() =>
			deviceTypeMaster.map((deviceType) => ({
				id: String(deviceType.externalId ?? deviceType.id ?? ""),
				externalId: deviceType.externalId,
				name: deviceType.deviceName ?? deviceType.deviceTypeName ?? "",
			})).filter((deviceType) => deviceType.id && deviceType.name),
		[deviceTypeMaster],
	);

	const apiRows = useMemo<InventoryRecord[]>(() => inventoryData.map((item: Inventory) => {
		const text = (value: unknown) => (value == null ? "" : String(value));
		const addedDate = item.createdAt ? new Date(item.createdAt) : null;
		const added = addedDate && !Number.isNaN(addedDate.getTime())
			? `${addedDate.getFullYear()}-${String(addedDate.getMonth() + 1).padStart(2, "0")}`
			: "";
		const clientName = text(item.clientName).trim() || masterName(clientMaster, item.client);
		const assignType = text(item.assignType);
		const technicianId =
			text(item.technician) ||
			(assignType.toLowerCase() === AssignType.TECHNICIAN ? text(item.client) : "");
		const technicianName =
			text(item.technicianName).trim() ||
			masterName(technicianMaster, technicianId);
		const deviceTypeName =
			text(item.deviceTypeName).trim() ||
			masterName(deviceTypeNames, item.deviceType);
		return {
			id: item.id ?? item.externalId,
			externalId: item.externalId,
			inventoryType: text(item.inventoryType),
			imei: text(item.imei),
			sim: text(item.simNumber),
			operator: text(item.simOperator),
			secondarySim: text(item.secondarySimNumber),
			secondarySimOperator: text(item.secondarySimOperator),
			deviceType: deviceTypeName || text(item.deviceType),
			assignType,
			client: clientName || "",
			clientId: assignType.toLowerCase() === AssignType.TECHNICIAN ? "" : text(item.client),
			technicianId,
			deviceTypeId: text(item.deviceType),
			active: item.status === "active",
			ignitionWire: Boolean(item.ignitionWireConnected),
			airConditionWire: Boolean(item.airConditionWireConnected),
			analogSensor: Boolean(item.analogSensor),
			technician: technicianName,
			inventoryStatus: assignType ? "Used" : "In Stock",
			added,
			packet: "",
			prt: "",
			transfer: "",
			reason: item.status === "active" ? "" : text(item.reason).trim(),
		};
	}), [clientMaster, deviceTypeNames, inventoryData, technicianMaster]);
	const rows = apiRows;

	const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.key));
	const filteredRows = useMemo(() => {
		const query = search.trim().toLowerCase();
		return rows.filter((row) => {
			if (clientFilter && row.client !== clientFilter) return false;
			if (statusFilter !== "All" && row.inventoryStatus !== statusFilter) return false;
			if (month && row.added !== month) return false;
			if (!query) return true;
			return [row.inventoryType, row.imei, row.sim, row.operator, row.deviceType, row.client, row.technician, row.inventoryStatus].join(" ").toLowerCase().includes(query);
		});
	}, [clientFilter, month, rows, search, statusFilter]);
	const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
	const safePage = Math.min(page, pageCount - 1);
	const pageRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

	const summaryRows = useMemo(() => {
		const groups = new Map<string, SummaryRow>();
		rows.forEach((row) => {
			const key = `${row.client}|${row.technician}`;
			const current = groups.get(key) ?? { client: row.client, technician: row.technician, inStock: 0, used: 0 };
			if (row.inventoryStatus === "Used") current.used += 1;
			else current.inStock += 1;
			groups.set(key, current);
		});
		const query = summarySearch.trim().toLowerCase();
		return [...groups.values()].filter((row) => !query || `${row.client} ${row.technician}`.toLowerCase().includes(query));
	}, [rows, summarySearch]);
	const summaryPageCount = Math.max(1, Math.ceil(summaryRows.length / pageSize));
	const safeSummaryPage = Math.min(summaryPage, summaryPageCount - 1);
	const summaryPageRows = summaryRows.slice(safeSummaryPage * pageSize, (safeSummaryPage + 1) * pageSize);
	const inStock = rows.filter((row) => row.inventoryStatus !== "Used").length;
	const used = rows.filter((row) => row.inventoryStatus === "Used").length;
	const totalAssigned = rows.filter((row) => (row.assignType ?? "").trim()).length;
	const assignedToSelf = rows.filter((row) => row.assignType === "Self").length;
	const assignedToTechnician = rows.filter((row) => row.assignType === "Technician" || row.assignType === AssignType.TECHNICIAN).length;

	const saveInventory = async (values: InventoryFormValues) => {
		const text = (value: unknown) => String(value ?? "").trim();
		const secondarySim = text(values.secondarySim);
		if (secondarySim && secondarySim.length !== 24) {
			setInventoryError("Secondary Sim Number must contain exactly 24 digits.");
			throw new Error("Secondary Sim Number must contain exactly 24 digits.");
		}
		const body: CreateInventoryRequest = {
			inventoryType: text(values.inventoryType),
			imei: text(values.imei),
			simNumber: text(values.sim),
			simOperator: text(values.operator),
			...(secondarySim
				? {
						secondarySimNumber: secondarySim,
						secondarySimOperator: text(values.secondarySimOperator) || undefined,
					}
				: {}),
			deviceType: text(values.deviceType),
			...assignmentPayload(text(values.assignType), text(values.client), text(values.technician)),
			ignitionWireConnected: Boolean(values.ignitionWire),
			airConditionWireConnected: Boolean(values.airConditionWire),
			analogSensor: Boolean(values.analogSensor),
			status: values.active ? "active" : "inactive",
			reason: "New inventory registration",
		};
		try {
			if (editingInventory?.externalId) {
				await updateInventory({ externalId: editingInventory.externalId, body }).unwrap();
			} else {
				await createInventory(body).unwrap();
			}
			setInventoryError("");
			setSearch("");
			setPage(0);
			setShowAddDialog(false);
			setEditingInventory(null);
		} catch (error) {
			setInventoryError(apiErrorMessage(error, "Could not save inventory. Please try again."));
			throw error;
		}
	};

	const downloadExport = async () => {
		try {
			const blob = await exportInventory().unwrap();
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.download = "inventory-export.xlsx";
			document.body.appendChild(link);
			link.click();
			link.remove();
			window.setTimeout(() => URL.revokeObjectURL(url), 0);
			toast.success("Inventory export downloaded.");
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not download inventory export."));
		}
	};

	const uploadInventory = async ({ assignType, assigneeId, inventoryType, file }: UploadInventoryValues) => {
		try {
			await bulkUploadInventory({
				assignType,
				inventoryType,
				file,
				...(assignType === AssignType.CLIENT ? { client: assigneeId } : {}),
				...(assignType === AssignType.TECHNICIAN ? { technician: assigneeId } : {}),
			}).unwrap();
			toast.success("Inventory uploaded successfully.");
			setUploadError("");
			setPage(0);
			setShowUploadDialog(false);
			void refetch();
		} catch (error) {
			const message = apiErrorMessage(error, "Could not upload inventory. Please try again.");
			setUploadError(message);
			// Re-throw the original error so the dialog can place backend field errors under their inputs.
			throw error;
		}
	};

	const resetFilters = () => {
		setClientFilter("");
		setStatusFilter("All");
		setMonth("");
		setSearch("");
		setSummarySearch("");
		setPage(0);
		setSummaryPage(0);
	};

	const confirmDeleteInventory = async () => {
		if (!pendingDelete?.externalId) return;
		try {
			await deleteInventory(pendingDelete.externalId).unwrap();
			setInventoryError("");
			toast.success("Inventory deleted.");
			setPendingDelete(null);
		} catch (error: unknown) {
			const message = apiErrorMessage(error, "Could not delete inventory.");
			setInventoryError(message);
			toast.error(message);
		}
	};

	const closeStatusDialog = () => {
		setPendingStatusInventory(null);
		setStatusReason("");
	};

	const openStatusChange = (row: InventoryRecord) => {
		const currentStatus = row.active ? Status.ACTIVE : Status.INACTIVE;
		setSelectedStatus(currentStatus === Status.ACTIVE ? Status.INACTIVE : Status.ACTIVE);
		setStatusReason("");
		setPendingStatusInventory(row);
	};

	const confirmInventoryStatusChange = async () => {
		if (!pendingStatusInventory?.externalId) return;
		const currentStatus = pendingStatusInventory.active ? Status.ACTIVE : Status.INACTIVE;
		if (selectedStatus === currentStatus) {
			toast.error("Select a different status to change.");
			return;
		}
		if (selectedStatus === Status.INACTIVE && !statusReason.trim()) {
			toast.error("Please enter a reason when setting Inactive.");
			return;
		}
		const reason = selectedStatus === Status.INACTIVE ? statusReason.trim() : "";
		const nextStatus: InventoryStatus =
			selectedStatus === Status.ACTIVE ? "active" : "inactive";
		const source = inventoryData.find(
			(item) =>
				item.externalId === pendingStatusInventory.externalId ||
				String(item.id) === String(pendingStatusInventory.id),
		);
		try {
			if (source) {
				const secondarySim = String(source.secondarySimNumber ?? "").trim();
				await updateInventory({
					externalId: pendingStatusInventory.externalId,
					body: {
						inventoryType: source.inventoryType,
						imei: source.imei,
						simNumber: source.simNumber,
						simOperator: source.simOperator,
						...(secondarySim
							? {
									secondarySimNumber: secondarySim,
									secondarySimOperator: source.secondarySimOperator || undefined,
								}
							: {}),
						deviceType: source.deviceType,
						...assignmentPayload(
							source.assignType ?? "",
							source.client ?? "",
							source.technician ?? "",
						),
						password: source.password,
						ignitionWireConnected: Boolean(source.ignitionWireConnected),
						airConditionWireConnected: Boolean(source.airConditionWireConnected),
						analogSensor: Boolean(source.analogSensor),
						status: nextStatus,
						reason,
					},
				}).unwrap();
			} else {
				await updateInventory({
					externalId: pendingStatusInventory.externalId,
					body: {
						status: nextStatus,
						reason,
					},
				}).unwrap();
			}
			toast.success(
				`${pendingStatusInventory.imei || "Inventory"} is now ${statusLabel(selectedStatus).toLowerCase()}.`,
			);
			closeStatusDialog();
		} catch (error) {
			console.error("Failed to update inventory status.", error);
			toast.error(apiErrorMessage(error, "Could not update the inventory status."));
		}
	};

	const cell = (key: ColumnKey, row: InventoryRecord) => {
		if (key === "imei") return <span className={`font-semibold ${isDark ? "text-cyan-200" : "text-cyan-700"}`}>{textValue(row.imei)}</span>;
		if (key === "status") {
			const active = row.active;
			return (
				<span
					className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
						active
							? isDark
								? "border-emerald-300/25 bg-emerald-300/[0.10] text-emerald-200"
								: "border-emerald-200 bg-emerald-50 text-emerald-700"
							: isDark
								? "border-rose-300/25 bg-rose-300/[0.08] text-rose-200"
								: "border-rose-200 bg-rose-50 text-rose-700"
					}`}
				>
					<span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-400" : "bg-rose-400"}`} />
					{active ? "Active" : "Inactive"}
				</span>
			);
		}
		if (key === "reason") {
			const reason = row.reason.trim();
			return (
				<span
					className={`block max-w-[220px] truncate ${isDark ? "text-slate-400" : "text-slate-600"}`}
					title={reason || undefined}
				>
					{reason || "—"}
				</span>
			);
		}
		if (key === "wirePlus") return row.ignitionWire ? "Yes" : "No";
		if (key === "assigned") return textValue(assignTypeLabel(row.assignType) || row.assignType);
		if (key === "added") return displayMonth(row.added);
		return textValue(String(row[key] ?? ""));
	};

	const selectClass = `h-10 w-full appearance-none rounded-lg border pl-3 pr-8 text-xs outline-none ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 [color-scheme:dark] focus:border-cyan-300/35" : "border-slate-200 bg-white text-slate-700 focus:border-cyan-400"}`;
	const cardClass = `overflow-hidden rounded-xl border shadow-[0_24px_80px_rgba(0,0,0,0.24)] ${isDark ? "border-white/[0.09] bg-gradient-to-br from-[#0b1835]/95 via-[#08142e]/95 to-[#10102d]/90" : "border-slate-200 bg-white/90 shadow-[0_20px_50px_rgba(15,23,42,0.06)]"}`;
	const quietButton = `flex h-9 items-center gap-2 rounded-lg border px-3 text-[11px] font-medium transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-white/[0.15]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`;
	const cyanButton = `flex h-9 items-center gap-2 rounded-lg border px-3 text-[11px] font-semibold transition ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`;

	const pager = (currentPage: number, count: number, total: number, onPage: (page: number) => void, label: string) => (
		<footer className={`flex flex-col gap-3 border-t px-4 py-3 text-[10px] sm:flex-row sm:items-center sm:justify-between ${isDark ? "border-white/[0.07] text-slate-500" : "border-slate-200 text-slate-500"}`}>
			<span>
				Showing <span className={`font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>{total === 0 ? 0 : currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, total)}</span> of {total} {label}
			</span>
			<div className="flex items-center gap-1.5">
				<button type="button" onClick={() => onPage(Math.max(0, currentPage - 1))} disabled={currentPage === 0} aria-label="Previous page" className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? "border-white/[0.08] text-slate-400 hover:bg-white/[0.05]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
					<ChevronLeft className="h-4 w-4" />
				</button>
				<span className={`min-w-12 text-center ${isDark ? "text-slate-300" : "text-slate-700"}`}>{currentPage + 1} / {count}</span>
				<button type="button" onClick={() => onPage(Math.min(count - 1, currentPage + 1))} disabled={currentPage >= count - 1} aria-label="Next page" className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? "border-white/[0.08] text-slate-400 hover:bg-white/[0.05]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
					<ChevronRight className="h-4 w-4" />
				</button>
			</div>
		</footer>
	);

	return (
		<div className={`relative min-h-screen overflow-x-hidden font-sans ${isDark ? "bg-[#03091c] text-white" : "bg-white text-slate-900"}`}>
			<div className="pointer-events-none fixed inset-0 overflow-hidden">
				<div className="absolute -left-52 -top-56 h-[620px] w-[620px] rounded-full bg-violet-700/[0.12] blur-[160px]" />
				<div className="absolute right-[-200px] top-[10%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.08] blur-[170px]" />
			</div>
			<Sidebar onLogout={logout} />

			<main className="relative mx-auto max-w-[1900px] px-4 pb-8 pt-6 sm:px-6 lg:px-7 lg:pt-7">
				<section className="mb-5">
					<p className={`mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>
						<Activity className="h-3.5 w-3.5" /> Fleet operations
					</p>
					<div className="flex items-center gap-3">
						<h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${isDark ? "text-white" : "text-slate-900"}`}>Device Inventory</h1>
						<span className={`rounded-full border px-2.5 py-1 text-[10px] ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{rows.length} records</span>
					</div>
				</section>

				<div className={`mb-4 flex w-full rounded-lg border p-1 sm:w-fit ${isDark ? "border-white/[0.08] bg-[#0a1630]" : "border-slate-200 bg-white"}`} role="tablist" aria-label="Inventory views">
					{(["Details", "Summary"] as const).map((item) => (
						<button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`h-8 rounded-md px-4 text-[12px] font-medium transition ${tab === item ? (isDark ? "bg-cyan-300/[0.12] text-cyan-100" : "bg-cyan-50 text-cyan-800") : (isDark ? "text-slate-400 hover:text-slate-200" : "text-slate-600 hover:text-slate-900")}`}>
							{item}
						</button>
					))}
				</div>

				{tab === "Details" ? (
					<>
						<div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
							<div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
								<div className="relative">
									<select aria-label="Select Client" value={clientFilter} onChange={(event) => { setClientFilter(event.target.value); setPage(0); }} className={selectClass}>
										<option value="">Select Client</option>
										{clients.map((name) => <option key={name} value={name}>{name}</option>)}
									</select>
									<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
								</div>
								<div className="relative">
									<select aria-label="Inventory status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }} className={selectClass}>
										{statusOptions.map((option) => <option key={option} value={option}>{option}</option>)}
									</select>
									<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
								</div>
								<input type="month" aria-label="Select Month" value={month} onChange={(event) => { setMonth(event.target.value); setPage(0); }} className={selectClass} />
							</div>
							<button type="button" onClick={resetFilters} className={`h-10 shrink-0 rounded-lg border px-4 text-[12px] font-semibold transition ${isDark ? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
								<span className="inline-flex items-center gap-2"><RotateCcw className="h-3.5 w-3.5" /> Reset</span>
							</button>
						</div>

						<section className={cardClass}>
							<div className={`flex flex-col gap-3 border-b p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between ${isDark ? "border-white/[0.07] bg-gradient-to-r from-cyan-300/[0.035] via-transparent to-violet-400/[0.04]" : "border-slate-200 bg-gradient-to-r from-cyan-50 via-white to-violet-50"}`}>
								<label className="relative block w-full min-w-0 sm:w-[300px]">
									<Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-cyan-200/50" : "text-cyan-600/70"}`} />
									<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search" aria-label="Search inventory" className={`h-10 w-full rounded-lg border pl-9 pr-9 text-xs outline-none transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-white placeholder:text-slate-600 focus:border-cyan-300/35 focus:ring-2 focus:ring-cyan-300/[0.08]" : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"}`} />
									{search && (
										<button type="button" onClick={() => setSearch("")} aria-label="Clear search" className={`absolute right-2.5 top-1/2 -translate-y-1/2 ${isDark ? "text-slate-500 hover:text-white" : "text-slate-500 hover:text-slate-900"}`}>
											<X className="h-3.5 w-3.5" />
										</button>
									)}
								</label>
								<div className="flex flex-wrap items-center gap-2">
									<button type="button" onClick={() => void downloadExport()} disabled={isExportingInventory} className={`${quietButton} disabled:opacity-60`}>
										<Download className={`h-3.5 w-3.5 ${isExportingInventory ? "animate-pulse" : ""}`} />
										{isExportingInventory ? "Downloading…" : "Download Demo Inventory"}
									</button>
									<button type="button" onClick={() => { setUploadError(""); setShowUploadDialog(true); }} className={cyanButton}><Upload className="h-3.5 w-3.5" /> Upload Inventory</button>
									<div className="relative">
										<select aria-label="Rows per page" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); setSummaryPage(0); }} className={`h-9 appearance-none rounded-lg border pl-3 pr-8 text-[11px] outline-none ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 [color-scheme:dark]" : "border-slate-200 bg-white text-slate-700"}`}>
											{[10, 25, 50].map((size) => <option key={size} value={size}>{size} rows</option>)}
										</select>
										<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
									</div>
									<details ref={columnVisibilityRef} className="relative">
										<summary className={quietButton}><Columns3 className="h-3.5 w-3.5" /> Column Visibility <ChevronDown className="h-3 w-3 text-slate-500" /></summary>
										<div className={`absolute right-0 top-11 z-30 max-h-52 w-56 overflow-y-auto rounded-xl border p-2 shadow-[0_18px_40px_rgba(0,0,0,0.4)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}>
											{columns.map((column) => (
												<label key={column.key} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-xs ${isDark ? "text-slate-300 hover:bg-white/[0.04]" : "text-slate-700 hover:bg-slate-100"}`}>
													<input type="checkbox" checked={!hiddenColumns.includes(column.key)} onChange={() => setHiddenColumns((current) => (current.includes(column.key) ? current.filter((item) => item !== column.key) : [...current, column.key]))} className="h-3.5 w-3.5 accent-cyan-300" />
													{column.label}
												</label>
											))}
										</div>
									</details>
									<button type="button" onClick={() => setShowAddDialog(true)} className={cyanButton}><Plus className="h-3.5 w-3.5" /> Add</button>
								</div>
							</div>
							{uploadError && <p role="alert" className={`mx-4 mt-3 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>{uploadError}</p>}
							{inventoryError && <p role="alert" className={`mx-4 mt-3 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>{inventoryError}</p>}
							{isError && (
								<p role="alert" className={`mx-4 mt-3 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
									Could not load inventory.
									<button type="button" onClick={() => void refetch()} className="ml-2 underline">Retry</button>
								</p>
							)}
							<div className="app-table-scroll">
								<table className="w-full min-w-[1800px] border-collapse text-left">
									<thead>
										<tr className={`border-b text-[9px] font-semibold uppercase tracking-[0.12em] ${isDark ? "border-white/[0.08] bg-white/[0.025] text-slate-500" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
											{visibleColumns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap px-3 py-3 font-medium first:px-4">{column.label}</th>)}
											<th scope="col" className="whitespace-nowrap px-3 py-3 text-center font-medium">Actions</th>
										</tr>
									</thead>
									<tbody>
										{pageRows.map((row) => (
											<tr key={row.id} className={`border-b text-[11px] transition last:border-0 ${isDark ? "border-white/[0.055] text-slate-300 hover:bg-white/[0.035]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
												{visibleColumns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-3 first:px-4">{cell(column.key, row)}</td>)}
												<td className="px-3 py-3">
													<div className="flex items-center justify-center gap-1.5">
														{row.externalId ? (
															<button
																type="button"
																aria-label={`Edit ${row.imei || row.inventoryType || "inventory"}`}
																title="Edit"
																onClick={() => {
																	setEditingInventory(row);
																	setShowAddDialog(true);
																}}
																className={actionIconButtonClass(isDark, "cyan")}
															>
																<Pencil className="h-3.5 w-3.5" />
															</button>
														) : null}
														{row.externalId ? (
															<button
																type="button"
																onClick={() => openStatusChange(row)}
																disabled={isUpdatingStatus}
																aria-label={`Change status of ${row.imei || row.inventoryType || "inventory"}`}
																title="Change status"
																className={actionIconButtonClass(isDark, "violet")}
															>
																<Power className="h-3.5 w-3.5" />
															</button>
														) : null}
														<button
															type="button"
															disabled={isDeletingInventory || !row.externalId}
															aria-label={`Delete ${row.imei || row.inventoryType || "inventory"}`}
															title="Delete"
															onClick={() => {
																if (!row.externalId) {
																	toast.error("This inventory item cannot be deleted.");
																	return;
																}
																setPendingDelete(row);
															}}
															className={actionIconButtonClass(isDark, "rose")}
														>
															<Trash2 className="h-3.5 w-3.5" />
														</button>
													</div>
												</td>
											</tr>
										))}
										{isLoading && (
											<tr><td colSpan={visibleColumns.length + 1} className="px-6 py-16 text-center text-xs text-slate-500">Loading inventory...</td></tr>
										)}
										{!isLoading && pageRows.length === 0 && (
											<tr>
												<td colSpan={visibleColumns.length + 1} className="px-6 py-16 text-center">
													<p className={`text-sm font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>No inventory available</p>
													<p className="mt-1 text-xs text-slate-500">Add a device or change the filters.</p>
												</td>
											</tr>
										)}
									</tbody>
								</table>
							</div>
							{pager(safePage, pageCount, filteredRows.length, setPage, "devices")}
						</section>
					</>
				) : (
					<div className="grid grid-cols-1 gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
						<section className={`${cardClass} p-4`}>
							<div className="flex flex-col items-center py-4">
								<StockDonut inStock={inStock} used={used} isDark={isDark} />
								<div className="mt-4 flex items-center gap-4 text-[10px] font-semibold tracking-wide">
									<span className="inline-flex items-center gap-1.5 text-emerald-300"><span className="h-2 w-2 rounded-sm bg-emerald-400" /> In Stock</span>
									<span className="inline-flex items-center gap-1.5 text-rose-300"><span className="h-2 w-2 rounded-sm bg-rose-400" /> Used</span>
								</div>
							</div>
							<div className="mt-2 space-y-2">
								{[
									["Total Assigned", totalAssigned],
									["Assigned to Self", assignedToSelf],
									["Assigned to Technician", assignedToTechnician],
								].map(([label, value]) => (
									<div key={String(label)} className={`rounded-lg border px-3 py-2.5 ${isDark ? "border-white/[0.08] bg-white/[0.03]" : "border-slate-200 bg-slate-50"}`}>
										<p className="text-[10px] uppercase tracking-[0.08em] text-slate-500">{label}</p>
										<p className={`mt-1 text-lg font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>{value}</p>
									</div>
								))}
							</div>
						</section>

						<section className={cardClass}>
							<div className={`flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:p-4 ${isDark ? "border-white/[0.07]" : "border-slate-200"}`}>
								<label className="relative block min-w-0 sm:w-[280px]">
									<Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-cyan-200/50" : "text-cyan-600/70"}`} />
									<input type="search" value={summarySearch} onChange={(event) => { setSummarySearch(event.target.value); setSummaryPage(0); }} placeholder="Search" aria-label="Search summary" className={`h-10 w-full rounded-lg border pl-9 pr-3 text-xs outline-none transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-white placeholder:text-slate-600 focus:border-cyan-300/35" : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400"}`} />
								</label>
								<button type="button" onClick={resetFilters} className={`h-10 shrink-0 rounded-lg border px-4 text-[12px] font-semibold transition ${isDark ? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
									<span className="inline-flex items-center gap-2"><RotateCcw className="h-3.5 w-3.5" /> Reset</span>
								</button>
							</div>
							<div className="app-table-scroll">
								<table className="w-full min-w-[640px] border-collapse text-left">
									<thead>
										<tr className={`border-b text-[9px] font-semibold uppercase tracking-[0.12em] ${isDark ? "border-white/[0.08] bg-white/[0.025] text-slate-500" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
											{["SN", "Client", "Technician", "In Stock", "Used", "Total"].map((label) => <th key={label} scope="col" className="whitespace-nowrap px-3 py-3 font-medium first:px-4">{label}</th>)}
										</tr>
									</thead>
									<tbody>
										{summaryPageRows.map((row, index) => (
											<tr key={`${row.client}-${row.technician}`} className={`border-b text-[11px] last:border-0 ${isDark ? "border-white/[0.055] text-slate-300" : "border-slate-200 text-slate-700"}`}>
												<td className="px-4 py-3 text-slate-500">{String(safeSummaryPage * pageSize + index + 1).padStart(2, "0")}</td>
												<td className={`px-3 py-3 font-semibold ${isDark ? "text-cyan-200" : "text-cyan-700"}`}>{textValue(row.client)}</td>
												<td className="px-3 py-3">{textValue(row.technician)}</td>
												<td className="px-3 py-3">{row.inStock}</td>
												<td className="px-3 py-3">{row.used}</td>
												<td className="px-3 py-3">{row.inStock + row.used}</td>
											</tr>
										))}
										{summaryPageRows.length === 0 && (
											<tr>
												<td colSpan={6} className="px-6 py-16 text-center">
													<p className={`text-sm font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>No summary available</p>
													<p className="mt-1 text-xs text-slate-500">Add inventory to see stock by client.</p>
												</td>
											</tr>
										)}
									</tbody>
								</table>
							</div>
							{pager(safeSummaryPage, summaryPageCount, summaryRows.length, setSummaryPage, "rows")}
						</section>
					</div>
				)}
			</main>

			{showAddDialog && (
				<AddInventory
					key={editingInventory?.externalId ?? "new-inventory"}
					onClose={() => { setShowAddDialog(false); setEditingInventory(null); }}
					onSubmit={saveInventory}
					isSaving={isSavingInventory || isUpdatingInventory}
					initialValues={editingInventory ? {
						inventoryType: editingInventory.inventoryType || "",
						imei: editingInventory.imei || "",
						sim: editingInventory.sim || "",
						operator: editingInventory.operator || "",
						secondarySim: editingInventory.secondarySim || "",
						secondarySimOperator: editingInventory.secondarySimOperator || "",
						deviceType: editingInventory.deviceTypeId || editingInventory.deviceType || "",
						assignType: editingInventory.assignType || "",
						client: editingInventory.clientId || "",
						technician: editingInventory.technicianId || "",
						active: editingInventory.active,
						ignitionWire: editingInventory.ignitionWire,
						airConditionWire: editingInventory.airConditionWire,
						analogSensor: editingInventory.analogSensor,
					} : undefined}
				/>
			)}

			{showUploadDialog && (
				<UploadInventory
					onClose={() => setShowUploadDialog(false)}
					onSubmit={uploadInventory}
					isSaving={isUploadingInventory}
				/>
			)}

			<DeleteConfirmDialog
				isDark={isDark}
				open={Boolean(pendingDelete)}
				title="Delete inventory item?"
				entityName={pendingDelete?.imei || pendingDelete?.inventoryType || "this inventory item"}
				isSubmitting={isDeletingInventory}
				onCancel={() => setPendingDelete(null)}
				onConfirm={() => void confirmDeleteInventory()}
				titleId="inventory-delete-title"
			/>

			<ChangeStatusDialog
				isDark={isDark}
				open={Boolean(pendingStatusInventory)}
				title="Change inventory status"
				entityName={pendingStatusInventory?.imei || "this inventory item"}
				entityNoun="inventory item"
				currentStatus={pendingStatusInventory?.active ? Status.ACTIVE : Status.INACTIVE}
				selectedStatus={selectedStatus}
				onSelectedStatusChange={setSelectedStatus}
				reason={statusReason}
				onReasonChange={setStatusReason}
				isSubmitting={isUpdatingStatus}
				onCancel={closeStatusDialog}
				onConfirm={() => void confirmInventoryStatusChange()}
				titleId="inventory-status-title"
			/>
		</div>
	);
}

function StockDonut({ inStock, used, isDark }: { inStock: number; used: number; isDark: boolean }) {
	const total = inStock + used;
	const radius = 68;
	const circumference = 2 * Math.PI * radius;
	const stockLength = total === 0 ? 0 : (inStock / total) * circumference;
	const usedLength = total === 0 ? 0 : circumference - stockLength;
	return (
		<svg viewBox="0 0 180 180" className="h-44 w-44" role="img" aria-label={`${inStock} in stock, ${used} used`}>
			<circle cx="90" cy="90" r={radius} fill="none" stroke={isDark ? "rgba(255,255,255,0.12)" : "#cbd5e1"} strokeWidth="12" />
			{total > 0 && (
				<>
					<circle cx="90" cy="90" r={radius} fill="none" stroke="#34d399" strokeWidth="12" strokeDasharray={`${stockLength} ${circumference - stockLength}`} transform="rotate(-90 90 90)" />
					<circle cx="90" cy="90" r={radius} fill="none" stroke="#fb7185" strokeWidth="12" strokeDasharray={`${usedLength} ${circumference - usedLength}`} strokeDashoffset={-stockLength} transform="rotate(-90 90 90)" />
				</>
			)}
		</svg>
	);
}
