import {useMemo, useState, useRef} from "react";
import { useCloseDetailsOnOutsideClick } from "@/hooks/useCloseOnOutsideClick";
import { useTheme } from "next-themes";
import { Activity, ChevronDown, ChevronLeft, ChevronRight, Columns3, Loader2, Pencil, Plus, Power, RefreshCw, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { DeleteConfirmDialog } from "@/components/common/DeleteConfirmDialog";
import { Sidebar } from "@/components/layout/Sidebar";
import { AddGeofence, type GeofenceFormValues } from "@/components/Geofence/AddGeofence";
import { useAuth } from "@/contexts/AuthContext";
import { Status, statusLabel } from "@/enums/Status";
import type { Geofence as GeofenceRecord } from "@/interfaces/Geofence";
import { actionIconButtonClass } from "@/lib/actionIconButtonClass";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors, type ApplyApiError } from "@/hooks/useFieldErrors";
import {
	useCreateGeofenceMutation,
	useDeleteGeofenceMutation,
	useGetGeofencesQuery,
	useLazyGetGeofenceByIdQuery,
	useUpdateGeofenceMutation,
} from "@/store/services/api/Geofence";

const currentStatus = (value?: string) =>
	(value ?? "").toLowerCase() === Status.INACTIVE ? Status.INACTIVE : Status.ACTIVE;

type ColumnKey = "sn" | "name" | "type" | "assignType" | "geofenceCode" | "transitTime" | "radius" | "latitude" | "longitude" | "status" | "reason" | "actions";

const columns: { key: ColumnKey; label: string }[] = [
	{ key: "sn", label: "SN" },
	{ key: "name", label: "Name" },
	{ key: "type", label: "Type" },
	{ key: "assignType", label: "Assign Type" },
	{ key: "geofenceCode", label: "Geofence Code" },
	{ key: "transitTime", label: "Transit Time" },
	{ key: "radius", label: "Radius" },
	{ key: "latitude", label: "Latitude" },
	{ key: "longitude", label: "Longitude" },
	{ key: "status", label: "Status" },
	{ key: "reason", label: "Reason" },
	{ key: "actions", label: "Actions" },
];

const textValue = (value: string) => (value.trim() ? value : "—");

export default function Geofence() {
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const { data: rows = [], isLoading, isFetching, isError, refetch } = useGetGeofencesQuery();
	const [createGeofence, { isLoading: isCreating }] = useCreateGeofenceMutation();
	const [updateGeofence, { isLoading: isUpdating }] = useUpdateGeofenceMutation();
	const [deleteGeofence, { isLoading: isDeleting }] = useDeleteGeofenceMutation();
	const [loadGeofence, { isFetching: isLoadingGeofence }] = useLazyGetGeofenceByIdQuery();
	const [search, setSearch] = useState("");
	const columnVisibilityRef = useRef<HTMLDetailsElement>(null);
	useCloseDetailsOnOutsideClick(columnVisibilityRef);
	const [pageSize, setPageSize] = useState(10);
	const [page, setPage] = useState(0);
	const [hiddenColumns, setHiddenColumns] = useState<ColumnKey[]>([]);
	const [showAddDialog, setShowAddDialog] = useState(false);
	const [editingGeofence, setEditingGeofence] = useState<GeofenceRecord | null>(null);
	const [pendingDelete, setPendingDelete] = useState<GeofenceRecord | null>(null);
	const [pendingStatusGeofence, setPendingStatusGeofence] = useState<GeofenceRecord | null>(null);
	const [selectedStatus, setSelectedStatus] = useState<Status>(Status.ACTIVE);
	const [statusReason, setStatusReason] = useState("");
	const { fieldErrors, setFieldError, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors<"status" | "reason">([
		"status",
		"reason",
	]);
	const isSaving = isCreating || isUpdating;
	const isUpdatingStatus = isUpdating && Boolean(pendingStatusGeofence);

	const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.key));
	const filteredRows = useMemo(() => {
		const query = search.trim().toLowerCase();
		if (!query) return rows;
		return rows.filter((row) =>
			[
				row.name,
				row.geofType,
				row.type,
				row.assignType,
				row.geofenceCode,
				row.transitTime,
				row.radius,
				row.status,
				row.reason,
			].join(" ").toLowerCase().includes(query),
		);
	}, [rows, search]);
	const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
	const safePage = Math.min(page, pageCount - 1);
	const pageRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

	const closeDialog = () => {
		setShowAddDialog(false);
		setEditingGeofence(null);
	};

	const saveGeofence = async (values: GeofenceFormValues, applyApiError?: ApplyApiError) => {
		try {
			if (editingGeofence) {
				await updateGeofence({
					externalId: editingGeofence.externalId,
					body: values,
				}).unwrap();
				toast.success("Geofence updated.");
			} else {
				await createGeofence(values).unwrap();
				toast.success("Geofence created.");
			}
			setSearch("");
			setPage(0);
			closeDialog();
		} catch (error) {
			console.error("Failed to save geofence.", error);
			// Field-related backend errors render under their inputs in the form; only the rest is toasted.
			const message = applyApiError
				? applyApiError(error, "Could not save the geofence.")
				: apiErrorMessage(error, "Could not save the geofence.");
			if (message) toast.error(message);
		}
	};

	const editGeofence = async (row: GeofenceRecord) => {
		try {
			const geofence = await loadGeofence(row.externalId).unwrap();
			setEditingGeofence(geofence);
			setShowAddDialog(true);
		} catch (error) {
			console.error("Failed to load geofence.", error);
			toast.error(apiErrorMessage(error, "Could not load the geofence."));
		}
	};

	const confirmDelete = async () => {
		if (!pendingDelete?.externalId) {
			toast.error("This geofence does not have a valid ID.");
			return;
		}
		try {
			await deleteGeofence(pendingDelete.externalId).unwrap();
			toast.success(`${pendingDelete.name || "Geofence"} deleted.`);
			setPendingDelete(null);
		} catch (error) {
			console.error("Failed to delete geofence.", error);
			toast.error(apiErrorMessage(error, "Could not delete the geofence."));
		}
	};

	const openStatusChange = (row: GeofenceRecord) => {
		const status = currentStatus(row.status);
		setPendingStatusGeofence(row);
		setSelectedStatus(status === Status.ACTIVE ? Status.INACTIVE : Status.ACTIVE);
		setStatusReason("");
		clearFieldErrors();
	};

	const closeStatusDialog = () => {
		if (isUpdatingStatus) return;
		setPendingStatusGeofence(null);
		setStatusReason("");
		clearFieldErrors();
	};

	const confirmStatusChange = async () => {
		if (!pendingStatusGeofence?.externalId) {
			toast.error("This geofence does not have a valid ID.");
			return;
		}
		const existing = currentStatus(pendingStatusGeofence.status);
		if (selectedStatus === existing) {
			setFieldError("status", "Select a different status to change.");
			return;
		}
		if (selectedStatus === Status.INACTIVE && !statusReason.trim()) {
			setFieldError("reason", "Please enter a reason when setting Inactive.");
			return;
		}
		clearFieldErrors();
		try {
			await updateGeofence({
				externalId: pendingStatusGeofence.externalId,
				body: {
					status: selectedStatus,
					reason: selectedStatus === Status.INACTIVE ? statusReason.trim() : "",
				},
			}).unwrap();
			toast.success(
				`${pendingStatusGeofence.name || "Geofence"} is now ${statusLabel(selectedStatus).toLowerCase()}.`,
			);
			closeStatusDialog();
			void refetch();
		} catch (error) {
			console.error("Failed to update geofence status.", error);
			const general = applyApiError(error, "Could not update the geofence status.");
			if (general) toast.error(general);
		}
	};

	const cell = (key: ColumnKey, row: GeofenceRecord, index: number) => {
		if (key === "sn") return <span className="text-slate-500">{String(safePage * pageSize + index + 1).padStart(2, "0")}</span>;
		if (key === "name") return <span className={`font-semibold ${isDark ? "text-cyan-200" : "text-cyan-700"}`}>{row.name}</span>;
		if (key === "actions") {
			return (
				<div className="flex items-center gap-1">
					<button
						type="button"
						onClick={() => void editGeofence(row)}
						disabled={isLoadingGeofence || !row.externalId}
						aria-label={`Edit geofence ${row.name}`}
						title="Edit geofence"
						className={actionIconButtonClass(isDark, "cyan")}
					>
						<Pencil className="h-3.5 w-3.5" />
					</button>
					<button
						type="button"
						onClick={() => openStatusChange(row)}
						disabled={isUpdatingStatus || !row.externalId}
						aria-label={`Change status for ${row.name}`}
						title="Change status"
						className={actionIconButtonClass(isDark, "violet")}
					>
						<Power className="h-3.5 w-3.5" />
					</button>
					<button
						type="button"
						onClick={() => setPendingDelete(row)}
						disabled={isDeleting || !row.externalId}
						aria-label={`Delete geofence ${row.name}`}
						title="Delete geofence"
						className={actionIconButtonClass(isDark, "rose")}
					>
						<Trash2 className="h-3.5 w-3.5" />
					</button>
				</div>
			);
		}
		if (key === "latitude") return textValue(row.latitude.join(", "));
		if (key === "longitude") return textValue(row.longitude.join(", "));
		if (key === "status") {
			const active = currentStatus(row.status) === Status.ACTIVE;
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
					{statusLabel(currentStatus(row.status))}
				</span>
			);
		}
		if (key === "type") return textValue(row.geofType || row.type);
		if (key === "assignType") return textValue(row.assignType);
		if (key === "geofenceCode") return textValue(row.geofenceCode);
		if (key === "transitTime") return textValue(row.transitTime);
		if (key === "radius") return row.radius != null && Number(row.radius) > 0 ? String(row.radius) : "—";
		if (key === "reason") return textValue(row.reason);
		return "—";
	};

	return (
		<div className={`relative min-h-screen overflow-x-hidden font-sans ${isDark ? "bg-[#03091c] text-white" : "bg-white text-slate-900"}`}>
			<div className="pointer-events-none fixed inset-0 overflow-hidden">
				<div className="absolute -left-52 -top-56 h-[620px] w-[620px] rounded-full bg-violet-700/[0.12] blur-[160px]" />
				<div className="absolute right-[-200px] top-[10%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.08] blur-[170px]" />
			</div>
			<Sidebar onLogout={logout} />

			<main className="relative mx-auto max-w-[1900px] px-4 pb-8 pt-6 sm:px-6 lg:px-7 lg:pt-7">
				<section className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
					<div>
						<p className={`mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>
							<Activity className="h-3.5 w-3.5" /> Fleet operations
						</p>
						<div className="flex items-center gap-3">
							<h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${isDark ? "text-white" : "text-slate-900"}`}>Geofence</h1>
							<span className={`rounded-full border px-2.5 py-1 text-[10px] ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{rows.length} records</span>
						</div>
					</div>
					<button type="button" onClick={() => void refetch()} aria-label="Refresh geofences" title="Refresh geofences" className={`flex h-9 w-9 items-center justify-center rounded-lg border transition disabled:opacity-50 ${isDark ? "border-white/[0.09] bg-white/[0.035] text-slate-400 hover:border-cyan-200/20 hover:text-cyan-100" : "border-slate-200 bg-white text-slate-600 hover:border-cyan-200 hover:text-cyan-700"}`}>
						<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
					</button>
				</section>

				<section className={`overflow-hidden rounded-xl border shadow-[0_24px_80px_rgba(0,0,0,0.24)] ${isDark ? "border-white/[0.09] bg-gradient-to-br from-[#0b1835]/95 via-[#08142e]/95 to-[#10102d]/90" : "border-slate-200 bg-white/90 shadow-[0_20px_50px_rgba(15,23,42,0.06)]"}`}>
					<div className={`flex flex-col gap-3 border-b p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between ${isDark ? "border-white/[0.07] bg-gradient-to-r from-cyan-300/[0.035] via-transparent to-violet-400/[0.04]" : "border-slate-200 bg-gradient-to-r from-cyan-50 via-white to-violet-50"}`}>
						<label className="relative block w-full min-w-0 sm:w-[300px]">
							<Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-cyan-200/50" : "text-cyan-600/70"}`} />
							<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search geofence..." aria-label="Search geofence" className={`h-10 w-full rounded-lg border pl-9 pr-9 text-xs outline-none transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-white placeholder:text-slate-600 focus:border-cyan-300/35 focus:ring-2 focus:ring-cyan-300/[0.08]" : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"}`} />
							{search && (
								<button type="button" onClick={() => setSearch("")} aria-label="Clear search" className={`absolute right-2.5 top-1/2 -translate-y-1/2 ${isDark ? "text-slate-500 hover:text-white" : "text-slate-500 hover:text-slate-900"}`}>
									<X className="h-3.5 w-3.5" />
								</button>
							)}
						</label>
						<div className="flex flex-wrap items-center gap-2">
							<div className="relative">
								<select aria-label="Rows per page" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className={`h-9 appearance-none rounded-lg border pl-3 pr-8 text-[11px] outline-none ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 [color-scheme:dark]" : "border-slate-200 bg-white text-slate-700"}`}>
									{[10, 25, 50].map((size) => <option key={size} value={size}>{size} rows</option>)}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</div>
							<details ref={columnVisibilityRef} className="relative">
								<summary className={`flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg border px-3 text-[11px] transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-white/[0.15]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
									<Columns3 className={`h-3.5 w-3.5 ${isDark ? "text-cyan-200/70" : "text-cyan-600"}`} />
									Columns
									<ChevronDown className="h-3 w-3 text-slate-500" />
								</summary>
								<div className={`absolute right-0 top-11 z-30 w-52 rounded-xl border p-2 shadow-[0_18px_40px_rgba(0,0,0,0.4)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}>
									{columns.map((column) => (
										<label key={column.key} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-xs ${isDark ? "text-slate-300 hover:bg-white/[0.04]" : "text-slate-700 hover:bg-slate-100"}`}>
											<input type="checkbox" checked={!hiddenColumns.includes(column.key)} onChange={() => setHiddenColumns((current) => (current.includes(column.key) ? current.filter((item) => item !== column.key) : [...current, column.key]))} className="h-3.5 w-3.5 accent-cyan-300" />
											{column.label}
										</label>
									))}
								</div>
							</details>
							<button type="button" onClick={() => { setEditingGeofence(null); setShowAddDialog(true); }} className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-[11px] font-semibold transition ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
								<Plus className="h-3.5 w-3.5" /> Add
							</button>
						</div>
					</div>

					<div className="app-table-scroll">
						<table className="w-full min-w-[980px] border-collapse text-left">
							<thead>
								<tr className={`border-b text-[9px] font-semibold uppercase tracking-[0.12em] ${isDark ? "border-white/[0.08] bg-white/[0.025] text-slate-500" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
									{visibleColumns.map((column) => (
										<th key={column.key} scope="col" className="whitespace-nowrap px-3 py-3 font-medium first:px-4">{column.label}</th>
									))}
								</tr>
							</thead>
							<tbody>
								{isLoading && (
									<tr>
										<td colSpan={visibleColumns.length} className="px-6 py-16 text-center text-xs text-slate-500">Loading geofences...</td>
									</tr>
								)}
								{isError && (
									<tr>
										<td colSpan={visibleColumns.length} className="px-6 py-16 text-center">
											<p className="text-sm font-medium text-rose-600">Could not load geofences.</p>
											<button type="button" onClick={() => void refetch()} className={`mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${isDark ? "border-white/[0.08] text-slate-300 hover:bg-white/[0.05]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
												<RefreshCw className="h-3.5 w-3.5" /> Retry
											</button>
										</td>
									</tr>
								)}
								{!isLoading && !isError && pageRows.map((row, index) => (
									<tr key={row.id} className={`border-b text-[11px] transition last:border-0 ${isDark ? "border-white/[0.055] text-slate-300 hover:bg-white/[0.035]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
										{visibleColumns.map((column) => (
											<td key={column.key} className="whitespace-nowrap px-3 py-3 first:px-4">{cell(column.key, row, index)}</td>
										))}
									</tr>
								))}
								{!isLoading && !isError && pageRows.length === 0 && (
									<tr>
										<td colSpan={visibleColumns.length} className="px-6 py-16 text-center">
											<p className={`text-sm font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>No geofences match this search</p>
											<p className="mt-1 text-xs text-slate-500">Try another name, place, or code.</p>
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>

					<footer className={`flex flex-col gap-3 border-t px-4 py-3 text-[10px] sm:flex-row sm:items-center sm:justify-between ${isDark ? "border-white/[0.07] text-slate-500" : "border-slate-200 text-slate-500"}`}>
						<span>
							Showing <span className={`font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>{filteredRows.length === 0 ? 0 : safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, filteredRows.length)}</span> of {filteredRows.length} geofences
						</span>
						<div className="flex items-center gap-1.5">
							<button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={safePage === 0} aria-label="Previous page" className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? "border-white/[0.08] text-slate-400 hover:bg-white/[0.05]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
								<ChevronLeft className="h-4 w-4" />
							</button>
							<span className={`min-w-12 text-center ${isDark ? "text-slate-300" : "text-slate-700"}`}>{safePage + 1} / {pageCount}</span>
							<button type="button" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={safePage >= pageCount - 1} aria-label="Next page" className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? "border-white/[0.08] text-slate-400 hover:bg-white/[0.05]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
								<ChevronRight className="h-4 w-4" />
							</button>
						</div>
					</footer>
				</section>
			</main>

			{showAddDialog && (
				<AddGeofence
					onClose={closeDialog}
					onSubmit={saveGeofence}
					initialValues={editingGeofence ?? undefined}
					isSaving={isSaving}
				/>
			)}

			{pendingStatusGeofence ? (
				<div className="fixed inset-0 z-[820] flex items-center justify-center p-2 sm:p-4">
					<button
						type="button"
						aria-label="Close status dialog"
						className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]"
						onClick={closeStatusDialog}
					/>
					<section
						role="dialog"
						aria-modal="true"
						aria-labelledby="geofence-status-title"
						className={`relative w-full max-w-md rounded-2xl border p-5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${
							isDark ? "border-white/[0.10] bg-[#0a1630] text-white" : "border-slate-200 bg-white text-slate-900"
						}`}
					>
						<h2 id="geofence-status-title" className="text-[15px] font-semibold">
							Change geofence status
						</h2>
						<p className={`mt-2 text-[12px] ${isDark ? "text-slate-400" : "text-slate-600"}`}>
							Current status of{" "}
							<span className="font-medium">{pendingStatusGeofence.name || "this geofence"}</span> is{" "}
							<span className="font-medium">{statusLabel(currentStatus(pendingStatusGeofence.status))}</span>.
							Choose Active or Inactive. Reason is required only when setting Inactive.
						</p>
						<label className="mt-4 block">
							<span className={`mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
								Status <span className="text-rose-400">*</span>
							</span>
							<select
								value={selectedStatus}
								onChange={(event) => {
									setSelectedStatus(event.target.value as Status);
									clearFieldError("status");
								}}
								aria-invalid={Boolean(fieldErrors.status)}
								className={`h-[37px] w-full rounded-lg border px-3 text-[12px] outline-none ${
									isDark
										? "border-white/[0.09] bg-[#03091c]/70 text-white"
										: "border-slate-200 bg-white text-slate-900"
								}`}
							>
								<option value={Status.ACTIVE}>Active</option>
								<option value={Status.INACTIVE}>Inactive</option>
							</select>
							<FieldError message={fieldErrors.status} isDark={isDark} />
						</label>
						{selectedStatus === Status.INACTIVE ? (
							<label className="mt-4 block">
								<span className={`mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
									Reason <span className="text-rose-400">*</span>
								</span>
								<textarea
									value={statusReason}
									onChange={(event) => {
										setStatusReason(event.target.value);
										clearFieldError("reason");
									}}
									rows={3}
									placeholder={`Why is this geofence being set ${statusLabel(selectedStatus).toLowerCase()}?`}
									aria-invalid={Boolean(fieldErrors.reason)}
									className={`h-auto w-full resize-none rounded-lg border px-3 py-2 text-[12px] outline-none ${
										isDark
											? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500"
											: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400"
									}`}
								/>
								<FieldError message={fieldErrors.reason} isDark={isDark} />
							</label>
						) : null}
						<div className="mt-5 flex justify-end gap-2">
							<button
								type="button"
								onClick={closeStatusDialog}
								disabled={isUpdatingStatus}
								className={`h-9 rounded-lg border px-4 text-[12px] disabled:opacity-40 ${
									isDark ? "border-white/[0.08] text-slate-300" : "border-slate-200 text-slate-700"
								}`}
							>
								Cancel
							</button>
							<button
								type="button"
								onClick={() => void confirmStatusChange()}
								disabled={isUpdatingStatus}
								className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-[12px] font-semibold disabled:opacity-60 ${
									isDark
										? "border-cyan-300/30 bg-cyan-300/[0.14] text-cyan-50"
										: "border-cyan-300 bg-cyan-50 text-cyan-800"
								}`}
							>
								{isUpdatingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
								Update Status
							</button>
						</div>
					</section>
				</div>
			) : null}

			<DeleteConfirmDialog
				isDark={isDark}
				open={!!pendingDelete}
				title="Delete geofence?"
				entityName={pendingDelete?.name || "this geofence"}
				isSubmitting={isDeleting}
				onCancel={() => {
					if (!isDeleting) setPendingDelete(null);
				}}
				onConfirm={() => void confirmDelete()}
				titleId="geofence-delete-title"
				zIndexClassName="z-[810]"
			/>
		</div>
	);
}
