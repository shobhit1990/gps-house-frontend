import {useMemo, useState, useRef} from "react";
import { useCloseOnOutsideClick } from "@/hooks/useCloseOnOutsideClick";
import { useTheme } from "next-themes";
import { autoTable } from "jspdf-autotable";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { ChevronDown, ChevronLeft, ChevronRight, Columns3, FileDown, FileSpreadsheet, Plus, Power, RefreshCw, Search, Trash2 } from "lucide-react";
import { ChangeStatusDialog } from "@/components/common/ChangeStatusDialog";
import { DeleteConfirmDialog } from "@/components/common/DeleteConfirmDialog";
import { Sidebar } from "@/components/layout/Sidebar";
import { AddPayment, type PaymentFormValues } from "@/components/Payment/AddPayment";
import { AddTransporterDialog } from "@/components/Transporter/AddTransporterDialog";
import { ChangeTransporterClientDialog } from "@/components/Transporter/ChangeTransporterClientDialog";
import { useAuth } from "@/contexts/AuthContext";
import { mergePaymentDetails } from "@/components/Payment/paymentFormHelpers";
import { paymentTermLabel } from "@/enums/PaymentTerm";
import { Status, statusLabel } from "@/enums/Status";
import type { PaymentDetails } from "@/interfaces/PaymentDetails";
import { actionIconButtonClass } from "@/lib/actionIconButtonClass";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import type { ApplyApiError } from "@/hooks/useFieldErrors";
import { indexMasterNames, masterLabel } from "@/lib/masterRef";
import {
	useGetClientMasterQuery,
	useGetLanguagesQuery,
	useGetTimezonesQuery,
	useGetTransporterMasterQuery,
} from "@/store/services/api/Master";
import {
	useCreatePaymentDetailsMutation,
	useGetPaymentDetailsListQuery,
	useLazyGetPaymentDetailsByIdQuery,
	useUpdatePaymentDetailsMutation,
} from "@/store/services/api/PaymentDetails";
import {
	useDeleteTransporterMutation,
	useGetTransportersQuery,
	useUpdateTransporterStatusMutation,
} from "@/store/services/api/Transporter";

type TransporterRecord = {
	id: string;
	sn: number;
	username: string;
	client: string;
	clientId: string;
	vehicleCount: number;
	payment: string;
	paymentId: string;
	contactPerson: string;
	phone: string;
	email: string;
	company: string;
	inactiveTime: string;
	timezone: string;
	status: string;
	reason: string;
	autoExp: string;
	subStart: string;
	subDue: string;
	subExtended: string;
	inactiveDate: string;
	language: string;
	subOverride: string;
	suspension: string;
	address: string;
};

type ColumnKey =
	| "sn"
	| "username"
	| "client"
	| "vehicleCount"
	| "payment"
	| "contactPerson"
	| "phone"
	| "email"
	| "company"
	| "inactiveTime"
	| "timezone"
	| "status"
	| "reason"
	| "autoExp"
	| "subStart"
	| "subDue"
	| "subExtended"
	| "inactiveDate"
	| "language"
	| "subOverride"
	| "suspension"
	| "address"
	| "action";

const columns: { key: ColumnKey; label: string }[] = [
	{ key: "sn", label: "SN" },
	{ key: "username", label: "Username" },
	{ key: "client", label: "Client" },
	{ key: "vehicleCount", label: "No. of vehicles" },
	{ key: "payment", label: "Payment" },
	{ key: "contactPerson", label: "Contact Person" },
	{ key: "phone", label: "Phone No." },
	{ key: "email", label: "Email" },
	{ key: "company", label: "Company" },
	{ key: "inactiveTime", label: "Inactive Time" },
	{ key: "timezone", label: "Timezone" },
	{ key: "status", label: "Status" },
	{ key: "reason", label: "Reason" },
	{ key: "autoExp", label: "Auto_EXP" },
	{ key: "subStart", label: "Sub_Start" },
	{ key: "subDue", label: "Sub_Due" },
	{ key: "subExtended", label: "Sub_Extended" },
	{ key: "inactiveDate", label: "Inactive Date" },
	{ key: "language", label: "Language" },
	{ key: "subOverride", label: "Sub_Override" },
	{ key: "suspension", label: "Suspension" },
	{ key: "address", label: "Address" },
	{ key: "action", label: "Action" },
];

const exportKeys: ColumnKey[] = columns
	.map((column) => column.key)
	.filter((key) => key !== "action");

const inputClass = (isDark: boolean) =>
	`h-10 w-full rounded-lg border px-3 text-xs outline-none transition ${
		isDark
			? "border-white/[0.08] bg-[#03091c]/70 text-slate-200 placeholder:text-slate-500 focus:border-cyan-300/35 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:border-cyan-400 [color-scheme:light]"
	}`;

const actionButtonClass = (isDark: boolean) =>
	`inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-xs font-semibold transition ${
		isDark
			? "border-cyan-300/30 bg-cyan-300/[0.14] text-cyan-50 hover:bg-cyan-300/[0.22]"
			: "border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"
	}`;

const formatDate = (value?: string) => {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) {
		const [year, month, day] = value.slice(0, 10).split("-");
		if (year && month && day) return `${day}/${month}/${year}`;
		return value;
	}
	const dd = String(date.getDate()).padStart(2, "0");
	const mm = String(date.getMonth() + 1).padStart(2, "0");
	return `${dd}/${mm}/${date.getFullYear()}`;
};

const yesNo = (value?: boolean) => (value ? "Yes" : "No");

const clientRefText = (client: unknown): string => {
	if (typeof client === "string" || typeof client === "number") return String(client).trim();
	if (client && typeof client === "object") {
		const record = client as { externalId?: string | number; id?: string | number; name?: string; userName?: string };
		return String(record.externalId ?? record.id ?? record.userName ?? record.name ?? "").trim();
	}
	return "";
};

export default function Transporter() {
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const { data: transporterList = [], isFetching, refetch } = useGetTransportersQuery();
	const { data: clientMaster = [] } = useGetClientMasterQuery();
	const { data: languages = [] } = useGetLanguagesQuery();
	const { data: timezones = [] } = useGetTimezonesQuery();
	const { data: paymentList = [] } = useGetPaymentDetailsListQuery();
	const [deleteTransporter, { isLoading: isDeleting }] = useDeleteTransporterMutation();
	const [updateTransporterStatus, { isLoading: isUpdatingStatus }] =
		useUpdateTransporterStatusMutation();
	const [createPaymentDetails, { isLoading: isCreatingPayment }] = useCreatePaymentDetailsMutation();
	const [updatePaymentDetails, { isLoading: isUpdatingPayment }] = useUpdatePaymentDetailsMutation();
	const [loadPaymentDetails] = useLazyGetPaymentDetailsByIdQuery();
	const [pendingStatusTransporter, setPendingStatusTransporter] = useState<TransporterRecord | null>(null);
	const [pendingDelete, setPendingDelete] = useState<TransporterRecord | null>(null);
	const [selectedStatus, setSelectedStatus] = useState<Status>(Status.INACTIVE);
	const [statusReason, setStatusReason] = useState("");
	const [clientFilter, setClientFilter] = useState("");
	const [transporterFilter, setTransporterFilter] = useState("");
	const [activeFilters, setActiveFilters] = useState({ client: "", transporter: "" });
	const { data: allTransporterMaster = [] } = useGetTransporterMasterQuery();
	const { data: transporterMaster = [], isFetching: transportersLoading } = useGetTransporterMasterQuery(
		clientFilter ? { client: clientFilter } : undefined,
	);
	const rows = useMemo<TransporterRecord[]>(() => {
		const resolveClient = (clientRef: unknown): { id: string; label: string } => {
			const raw = clientRefText(clientRef);
			if (!raw) return { id: "", label: "" };
			const key = raw.toLowerCase();
			const match = clientMaster.find(
				(client) =>
					client.id === raw ||
					String(client.externalId ?? "") === raw ||
					client.name === raw ||
					(client.aliases ?? []).includes(key),
			);
			return { id: match?.id ?? raw, label: match?.name ?? raw };
		};
		const languageNames = indexMasterNames(
			languages.map((language) => ({
				id: language.id,
				externalId: language.externalId,
				label: language.language,
			})),
		);
		const timezoneNames = indexMasterNames(
			timezones.map((timezone) => ({
				id: timezone.id,
				externalId: timezone.externalId,
				label: timezone.timezone ?? "",
			})),
		);
		const paymentByTransporter = new Map<string, PaymentDetails>();
		for (const payment of paymentList) {
			const transporterKey = String(payment.transporter ?? "").trim();
			if (!transporterKey || paymentByTransporter.has(transporterKey)) continue;
			paymentByTransporter.set(transporterKey, payment);
			if (payment.transporterName) {
				paymentByTransporter.set(payment.transporterName.trim().toLowerCase(), payment);
			}
		}
		return transporterList.map((transporter, index) => {
			const languageId = transporter.language != null ? String(transporter.language) : "";
			const timezoneId = transporter.timezone != null ? String(transporter.timezone) : "";
			const isActive =
				transporter.active !== false &&
				String(transporter.status ?? "").toLowerCase() !== Status.INACTIVE;
			const transporterId = transporter.externalId || String(transporter.id || index);
			const username = transporter.userName ?? "";
			const resolvedClient = resolveClient(transporter.client);
			const matchedPayment =
				paymentByTransporter.get(transporterId) ||
				paymentByTransporter.get(String(transporter.id ?? "").trim()) ||
				paymentByTransporter.get(username.trim().toLowerCase());
			return {
				id: transporterId,
				sn: index + 1,
				username,
				client: resolvedClient.label,
				clientId: resolvedClient.id,
				vehicleCount: 0,
				payment: matchedPayment
					? paymentTermLabel(matchedPayment.paymentTerm) || "Payment"
					: "Add Payment",
				paymentId: matchedPayment?.externalId ?? "",
				contactPerson: transporter.name ?? "",
				phone: transporter.phone != null ? String(transporter.phone) : "",
				email: transporter.email ?? "",
				company: transporter.companyName ?? "",
				inactiveTime: transporter.inactiveTime == null ? "" : String(transporter.inactiveTime),
				timezone: masterLabel(timezoneId, transporter.timezoneName, timezoneNames),
				status: isActive ? "Active" : "Inactive",
				reason: isActive ? "" : transporter.reason?.trim() ?? "",
				autoExp: yesNo(transporter.inactiveAfterExpiry),
				subStart: formatDate(transporter.subscriptionStartDate),
				subDue: formatDate(transporter.subscriptionDueDate),
				subExtended: formatDate(transporter.subscriptionExtendDate),
				inactiveDate: formatDate(transporter.inactiveDate),
				language: masterLabel(languageId, transporter.languageName, languageNames),
				subOverride: yesNo(transporter.overwriteSubscription),
				suspension: transporter.suspended ? "Suspended" : "Active",
				address: transporter.address ?? "",
			};
		});
	}, [transporterList, clientMaster, languages, timezones, paymentList]);
	const [search, setSearch] = useState("");
	const [pageSize, setPageSize] = useState(10);
	const [page, setPage] = useState(0);
	const [hiddenColumns, setHiddenColumns] = useState<ColumnKey[]>([]);
	const [showColumns, setShowColumns] = useState(false);
	const columnVisibilityRef = useRef<HTMLDivElement>(null);
	useCloseOnOutsideClick(columnVisibilityRef, showColumns, () => setShowColumns(false));
	const [showAddDialog, setShowAddDialog] = useState(false);
	const [editingTransporterId, setEditingTransporterId] = useState<string | undefined>();
	const [changeClientRow, setChangeClientRow] = useState<TransporterRecord | null>(null);
	const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
	const [paymentSeedTransporterId, setPaymentSeedTransporterId] = useState("");
	const [editingPayment, setEditingPayment] = useState<PaymentDetails | null>(null);
	const isSavingPayment = isCreatingPayment || isUpdatingPayment;

	const clients = clientMaster;
	const transporters = transporterMaster;
	const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.key));
	const filteredRows = useMemo(() => {
		const query = search.trim().toLowerCase();
		const selectedClient = clientMaster.find((client) => client.id === activeFilters.client);
		const clientKeys = new Set(
			[
				activeFilters.client,
				selectedClient?.id,
				selectedClient?.externalId,
				selectedClient?.name,
				...(selectedClient?.aliases ?? []),
			]
				.map((value) => String(value ?? "").trim().toLowerCase())
				.filter(Boolean),
		);
		const selectedTransporter = allTransporterMaster.find(
			(item) => item.id === activeFilters.transporter,
		);
		const transporterKeys = new Set(
			[
				activeFilters.transporter,
				selectedTransporter?.id,
				selectedTransporter?.externalId,
				selectedTransporter?.name,
				// transporterMasterLabel is the bare username — also match the username
				// part and any legacy "username (company)" suffix from table rows
				selectedTransporter?.name?.match(/^([^(]+)/)?.[1],
				selectedTransporter?.name?.match(/\(([^)]+)\)\s*$/)?.[1],
			]
				.map((value) => String(value ?? "").trim().toLowerCase())
				.filter(Boolean),
		);
		return rows.filter((row) => {
			const matchesSearch = !query || Object.values(row).join(" ").toLowerCase().includes(query);
			const matchesClient =
				!activeFilters.client ||
				clientKeys.has(row.client.trim().toLowerCase()) ||
				row.client === selectedClient?.name;
			const matchesTransporter =
				!activeFilters.transporter ||
				transporterKeys.has(row.username.trim().toLowerCase()) ||
				row.id === activeFilters.transporter ||
				row.username === selectedTransporter?.name;
			return matchesSearch && matchesClient && matchesTransporter;
		});
	}, [rows, search, activeFilters, clientMaster, allTransporterMaster]);
	const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
	const pageRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize);

	const closeTransporterDialog = () => {
		setShowAddDialog(false);
		setEditingTransporterId(undefined);
	};

	const openAddTransporter = () => {
		setEditingTransporterId(undefined);
		setShowAddDialog(true);
	};

	const openEditTransporter = (row: TransporterRecord) => {
		setEditingTransporterId(row.id);
		setShowAddDialog(true);
	};

	const openChangeClient = (row: TransporterRecord) => {
		setChangeClientRow(row);
	};

	const closePaymentDialog = () => {
		setPaymentDialogOpen(false);
		setPaymentSeedTransporterId("");
		setEditingPayment(null);
	};

	const openPaymentEditor = async (row: TransporterRecord) => {
		setPaymentSeedTransporterId(row.id);
		setPaymentDialogOpen(true);
		if (!row.paymentId) {
			setEditingPayment(null);
			return;
		}
		const fromList = paymentList.find((item) => item.externalId === row.paymentId) ?? null;
		setEditingPayment(fromList);
		try {
			const payment = await loadPaymentDetails(row.paymentId).unwrap();
			setEditingPayment((current) => mergePaymentDetails(current ?? payment, payment));
		} catch (error) {
			console.error("Failed to refresh payment details by id.", error);
			if (!fromList) {
				toast.error(apiErrorMessage(error, "Could not load payment details."));
			}
		}
	};

	const savePayment = async (values: PaymentFormValues, applyApiError?: ApplyApiError) => {
		try {
			if (editingPayment?.externalId) {
				await updatePaymentDetails({
					externalId: editingPayment.externalId,
					body: values,
				}).unwrap();
				toast.success("Payment details updated.");
			} else {
				await createPaymentDetails(values).unwrap();
				toast.success("Payment details created.");
			}
			closePaymentDialog();
		} catch (error) {
			console.error("Failed to save payment details.", error);
			// Field-related backend errors render under their inputs in the form; only the rest is toasted.
			const message = applyApiError
				? applyApiError(error, "Could not save payment details.")
				: apiErrorMessage(error, "Could not save payment details.");
			if (message) toast.error(message);
		}
	};

	const saveTransporter = () => {
		closeTransporterDialog();
	};

	const linkButtonClass = `font-medium transition hover:underline ${
		isDark ? "text-cyan-200 hover:text-cyan-100" : "text-cyan-700 hover:text-cyan-800"
	}`;

	const toggleColumn = (key: ColumnKey) => {
		setHiddenColumns((current) =>
			current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
		);
	};

	const confirmDelete = async () => {
		if (!pendingDelete) return;
		try {
			await deleteTransporter(pendingDelete.id).unwrap();
			toast.success(`${pendingDelete.username || "Transporter"} deleted.`);
			setPendingDelete(null);
		} catch (error) {
			console.error("Failed to delete transporter.", error);
			toast.error(apiErrorMessage(error, "Could not delete the transporter."));
		}
	};

	const closeStatusDialog = () => {
		setPendingStatusTransporter(null);
		setStatusReason("");
	};

	const openStatusChange = (row: TransporterRecord) => {
		const currentStatus = row.status === "Active" ? Status.ACTIVE : Status.INACTIVE;
		setSelectedStatus(currentStatus === Status.ACTIVE ? Status.INACTIVE : Status.ACTIVE);
		setStatusReason("");
		setPendingStatusTransporter(row);
	};

	const confirmTransporterStatusChange = async () => {
		if (!pendingStatusTransporter) return;
		const currentStatus =
			pendingStatusTransporter.status === "Active" ? Status.ACTIVE : Status.INACTIVE;
		if (selectedStatus === currentStatus) {
			toast.error("Select a different status to change.");
			return;
		}
		if (selectedStatus === Status.INACTIVE && !statusReason.trim()) {
			toast.error("Please enter a reason when setting Inactive.");
			return;
		}
		const reason = selectedStatus === Status.INACTIVE ? statusReason.trim() : "";
		try {
			// Status-only payload — avoid re-sending unresolved client refs from getAll.
			await updateTransporterStatus({
				externalId: pendingStatusTransporter.id,
				status: selectedStatus,
				reason,
			}).unwrap();
			toast.success(
				`${pendingStatusTransporter.username || "Transporter"} is now ${statusLabel(selectedStatus).toLowerCase()}.`,
			);
			closeStatusDialog();
			void refetch();
		} catch (error) {
			console.error("Failed to update transporter status.", error);
			toast.error(apiErrorMessage(error, "Could not update the transporter status."));
		}
	};

	const exportValue = (row: TransporterRecord, key: ColumnKey) => {
		if (key === "sn") return String(row.sn);
		if (key === "action") return "";
		return String(row[key as keyof TransporterRecord] ?? "");
	};

	const cell = (key: ColumnKey, row: TransporterRecord) => {
		if (key === "status") {
			const active = row.status === "Active";
			return (
				<span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${active ? (isDark ? "border-emerald-300/25 bg-emerald-300/[0.10] text-emerald-200" : "border-emerald-200 bg-emerald-50 text-emerald-700") : (isDark ? "border-rose-300/25 bg-rose-300/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700")}`}>
					<span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-400" : "bg-rose-400"}`} />
					{row.status}
				</span>
			);
		}
		if (key === "reason") {
			return row.reason.trim() ? row.reason : "—";
		}
		if (key === "username") {
			return (
				<button
					type="button"
					onClick={() => openEditTransporter(row)}
					title={`Edit ${row.username || "transporter"}`}
					aria-label={`Edit transporter ${row.username || row.id}`}
					className={linkButtonClass}
				>
					{row.username || "—"}
				</button>
			);
		}
		if (key === "client") {
			return (
				<button
					type="button"
					onClick={() => openChangeClient(row)}
					title={row.client ? `Change client (${row.client})` : "Change client"}
					aria-label={`Change client for ${row.username || row.id}`}
					className={linkButtonClass}
				>
					{row.client || "—"}
				</button>
			);
		}
		if (key === "payment") {
			return (
				<button
					type="button"
					onClick={() => void openPaymentEditor(row)}
					title={row.paymentId ? "Edit payment" : "Add payment"}
					aria-label={`${row.paymentId ? "Edit" : "Add"} payment for ${row.username || row.id}`}
					className={linkButtonClass}
				>
					{row.payment || "Add Payment"}
				</button>
			);
		}
		if (key === "action") {
			return (
				<div className="flex items-center gap-1.5">
					<button
						type="button"
						title="Change status"
						aria-label={`Change status of ${row.username}`}
						onClick={() => openStatusChange(row)}
						disabled={isUpdatingStatus}
						className={actionIconButtonClass(isDark, "violet")}
					>
						<Power className="h-3.5 w-3.5" />
					</button>
					<button
						type="button"
						title="Delete transporter"
						aria-label={`Delete ${row.username}`}
						onClick={() => setPendingDelete(row)}
						disabled={isDeleting}
						className={actionIconButtonClass(isDark, "rose")}
					>
						<Trash2 className="h-3.5 w-3.5" />
					</button>
				</div>
			);
		}
		if (key === "sn") return String(row.sn);
		const value = row[key as keyof TransporterRecord];
		return value === "" || value == null ? "—" : String(value);
	};

	const downloadPdf = () => {
		try {
			const exportColumns = columns.filter((column) => exportKeys.includes(column.key) && !hiddenColumns.includes(column.key));
			const pdf = new jsPDF({ orientation: "landscape" });
			autoTable(pdf, {
				head: [exportColumns.map((column) => column.label)],
				body: filteredRows.map((row) =>
					exportColumns.map((column) => exportValue(row, column.key)),
				),
				styles: { fontSize: 8 },
				headStyles: { fillColor: [74, 32, 99] },
			});
			pdf.save("transporters.pdf");
		} catch (error) {
			console.error("Failed to export transporter data as PDF.", error);
			toast.error("Could not download the transporter PDF.");
		}
	};

	const downloadExcel = () => {
		try {
			const exportColumns = columns.filter((column) => exportKeys.includes(column.key) && !hiddenColumns.includes(column.key));
			const data = filteredRows.map((row) =>
				Object.fromEntries(
					exportColumns.map((column) => [column.label, exportValue(row, column.key)]),
				),
			);
			const worksheet = XLSX.utils.json_to_sheet(data);
			const workbook = XLSX.utils.book_new();
			XLSX.utils.book_append_sheet(workbook, worksheet, "Transporters");
			XLSX.writeFile(workbook, "transporters.xlsx");
		} catch (error) {
			console.error("Failed to export transporter data as Excel.", error);
			toast.error("Could not download the transporter Excel file.");
		}
	};

	return (
		<div className={`relative min-h-screen overflow-x-hidden font-sans ${isDark ? "bg-[#03091c] text-white" : "bg-white text-slate-900"}`}>
			<div className="pointer-events-none fixed inset-0 overflow-hidden">
				<div className="absolute -left-52 -top-56 h-[620px] w-[620px] rounded-full bg-violet-700/[0.12] blur-[160px]" />
				<div className="absolute right-[-200px] top-[10%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.08] blur-[170px]" />
			</div>
			<Sidebar onLogout={logout} />

			<main className="relative mx-auto max-w-[1900px] px-4 pb-8 pt-6 sm:px-6 lg:px-7 lg:pt-7">
				<section className="mb-5 flex items-center justify-between">
					<div>
						<p className={`mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Fleet operations</p>
						<div className="flex items-center gap-3">
							<h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${isDark ? "text-white" : "text-slate-900"}`}>Transporter</h1>
							<span className={`rounded-full border px-2.5 py-1 text-[10px] ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{rows.length} records</span>
						</div>
					</div>
					<button type="button" onClick={() => void refetch()} aria-label="Refresh transporters" className={`flex h-9 w-9 items-center justify-center rounded-lg border disabled:opacity-60 ${isDark ? "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-cyan-100" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
						<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
					</button>
				</section>

				<section aria-label="Transporter filters" className={`mb-4 rounded-xl border p-3 ${isDark ? "border-white/[0.08] bg-[#08142e]/65" : "border-slate-200 bg-white/90 shadow-sm"}`}>
					<div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
						<label className="sr-only" htmlFor="transporter-client-filter">Client</label>
						<select
							id="transporter-client-filter"
							value={clientFilter}
							onChange={(event) => {
								setClientFilter(event.target.value);
								setTransporterFilter("");
							}}
							className={inputClass(isDark)}
						>
							<option value="">Select Client</option>
							{clients.map((client) => (
								<option key={client.id} value={client.id}>{client.name}</option>
							))}
						</select>
						<label className="sr-only" htmlFor="transporter-name-filter">Transporter</label>
						<select
							id="transporter-name-filter"
							value={transporterFilter}
							onChange={(event) => setTransporterFilter(event.target.value)}
							className={inputClass(isDark)}
						>
							<option value="">{transportersLoading ? "Loading…" : "Select Transporter"}</option>
							{transporters.map((transporter) => (
								<option key={transporter.id} value={transporter.id}>{transporter.name}</option>
							))}
						</select>
						<button type="button" onClick={() => { setActiveFilters({ client: clientFilter, transporter: transporterFilter }); setPage(0); }} className={actionButtonClass(isDark)}>
							<Search className="h-3.5 w-3.5" /> Search
						</button>
					</div>
				</section>

				<section className={`overflow-hidden rounded-xl border shadow-[0_24px_80px_rgba(0,0,0,0.24)] ${isDark ? "border-white/[0.09] bg-gradient-to-br from-[#0b1835]/95 via-[#08142e]/95 to-[#10102d]/90" : "border-slate-200 bg-white/90 shadow-[0_20px_50px_rgba(15,23,42,0.06)]"}`}>
					<div className={`flex flex-col gap-3 border-b p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between ${isDark ? "border-white/[0.07] bg-gradient-to-r from-cyan-300/[0.035] via-transparent to-violet-400/[0.04]" : "border-slate-200 bg-gradient-to-r from-cyan-50 via-white to-violet-50"}`}>
						<label className="relative block w-full min-w-0 sm:w-[300px]">
							<Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-cyan-200/50" : "text-cyan-600/70"}`} />
							<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search transporter, client, phone..." aria-label="Search transporters" className={`h-10 w-full rounded-lg border pl-9 pr-3 text-xs outline-none ${isDark ? "border-white/[0.12] bg-[#03091c]/80 text-white placeholder:text-slate-400 focus:border-cyan-300/40 focus:ring-2 focus:ring-cyan-300/[0.08]" : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-500 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"}`} />
						</label>
						<div className="flex flex-wrap items-center gap-2">
							<div className="relative">
								<select aria-label="Rows per page" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className={`h-9 appearance-none rounded-lg border pl-3 pr-8 text-[11px] outline-none ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300" : "border-slate-200 bg-white text-slate-700"}`}>
									{[10, 25, 50].map((size) => <option key={size} value={size}>{size} rows</option>)}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</div>
							<div ref={columnVisibilityRef} className="relative">
								<button type="button" onClick={() => setShowColumns((visible) => !visible)} className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-[11px] font-medium ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300" : "border-slate-200 bg-white text-slate-700"}`}>
									<Columns3 className="h-3.5 w-3.5" /> Column Visibility <ChevronDown className="h-3 w-3" />
								</button>
								{showColumns && (
									<div className={`absolute right-0 z-30 mt-2 max-h-72 w-56 overflow-y-auto rounded-lg border p-2 shadow-xl ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}>
										{columns.map((column) => (
											<label key={column.key} className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs ${isDark ? "text-slate-300 hover:bg-white/[0.05]" : "text-slate-700 hover:bg-slate-50"}`}>
												<input type="checkbox" checked={!hiddenColumns.includes(column.key)} onChange={() => toggleColumn(column.key)} className="h-3.5 w-3.5 accent-cyan-400" />
												{column.label}
											</label>
										))}
									</div>
								)}
							</div>
							<button type="button" onClick={downloadPdf} className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-cyan-300/20" : "border-slate-200 bg-white text-slate-700 hover:border-cyan-300"}`}>
								<FileDown className="h-3.5 w-3.5" /> Download PDF
							</button>
							<button type="button" onClick={downloadExcel} className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-cyan-300/20" : "border-slate-200 bg-white text-slate-700 hover:border-cyan-300"}`}>
								<FileSpreadsheet className="h-3.5 w-3.5" /> Download Excel
							</button>
							<button type="button" onClick={openAddTransporter} className={`flex h-9 items-center gap-1.5 rounded-lg border px-4 text-[11px] font-semibold transition ${isDark ? "border-cyan-300/35 bg-cyan-300/[0.16] text-cyan-50 hover:bg-cyan-300/[0.24]" : "border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"}`}>
								<Plus className="h-3.5 w-3.5" /> Add
							</button>
						</div>
					</div>

					<div className="app-table-scroll">
						<table className="w-full min-w-[2200px] border-collapse text-left">
							<thead>
								<tr className={`border-b text-[9px] font-semibold uppercase tracking-[0.12em] ${isDark ? "border-white/[0.08] bg-white/[0.025] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
									{visibleColumns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{column.label}</th>)}
								</tr>
							</thead>
							<tbody>
								{pageRows.map((row) => (
									<tr key={row.id} className={`border-b ${isDark ? "border-white/[0.06] text-slate-300 hover:bg-white/[0.025]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
										{visibleColumns.map((column) => <td key={column.key} className="whitespace-nowrap px-4 py-3 text-xs">{cell(column.key, row)}</td>)}
									</tr>
								))}
								{pageRows.length === 0 && <tr><td colSpan={visibleColumns.length} className={`h-11 ${isDark ? "bg-white/[0.025]" : "bg-slate-50"}`} /></tr>}
							</tbody>
						</table>
					</div>

					<footer className={`flex flex-col gap-3 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${isDark ? "text-slate-400" : "text-slate-600"}`}>
						<span>Showing {filteredRows.length === 0 ? 0 : page * pageSize + 1} to {Math.min((page + 1) * pageSize, filteredRows.length)} of {filteredRows.length} entries</span>
						<div className="flex items-center gap-2">
							<button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} aria-label="Previous page" className="rounded p-1 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
							<span>{page + 1} of {pageCount} pages</span>
							<button type="button" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1} aria-label="Next page" className="rounded p-1 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
						</div>
					</footer>
				</section>
			</main>

			{showAddDialog && (
				<AddTransporterDialog
					isDark={isDark}
					transporterId={editingTransporterId}
					onClose={closeTransporterDialog}
					onSave={saveTransporter}
				/>
			)}

			{changeClientRow && (
				<ChangeTransporterClientDialog
					isDark={isDark}
					transporterId={changeClientRow.id}
					transporterName={changeClientRow.username}
					clientId={changeClientRow.clientId}
					onClose={() => setChangeClientRow(null)}
					onSaved={() => {
						void refetch();
					}}
				/>
			)}

			{paymentDialogOpen && (
				<AddPayment
					seedTransporterId={paymentSeedTransporterId}
					initialValues={editingPayment ?? undefined}
					isSaving={isSavingPayment}
					onClose={closePaymentDialog}
					onSubmit={savePayment}
				/>
			)}

			<DeleteConfirmDialog
				isDark={isDark}
				open={Boolean(pendingDelete)}
				title="Delete transporter?"
				entityName={pendingDelete?.username || pendingDelete?.contactPerson || "this transporter"}
				isSubmitting={isDeleting}
				onCancel={() => setPendingDelete(null)}
				onConfirm={() => void confirmDelete()}
				titleId="transporter-delete-title"
			/>

			<ChangeStatusDialog
				isDark={isDark}
				open={Boolean(pendingStatusTransporter)}
				title="Change transporter status"
				entityName={pendingStatusTransporter?.username || "this transporter"}
				entityNoun="transporter"
				currentStatus={
					pendingStatusTransporter?.status === "Active" ? Status.ACTIVE : Status.INACTIVE
				}
				selectedStatus={selectedStatus}
				onSelectedStatusChange={setSelectedStatus}
				reason={statusReason}
				onReasonChange={setStatusReason}
				isSubmitting={isUpdatingStatus}
				onCancel={closeStatusDialog}
				onConfirm={() => void confirmTransporterStatusChange()}
				titleId="transporter-status-title"
			/>
		</div>
	);
}
