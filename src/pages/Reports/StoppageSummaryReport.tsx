import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { useCloseDetailsOnOutsideClick } from "@/hooks/useCloseOnOutsideClick";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Activity, ChevronDown, ChevronLeft, ChevronRight, Columns3, Play, RefreshCw, Search, X } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { VehicleMultiSelect } from "@/components/Reports/VehicleMultiSelect";
import { useAuth } from "@/contexts/AuthContext";
import type { StoppageSummary } from "@/interfaces/StoppageSummaryReport";
import type { HistoryTrackingNavState } from "@/pages/HistoryTracking/HistoryTrackingPage";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import {
	useGetClientMasterQuery,
	useGetTransporterMasterQuery,
	useGetVehicleMasterQuery,
} from "@/store/services/api/Master";
import { useLazyGetStoppageSummaryReportQuery } from "@/store/services/api/StoppageSummaryReport";

type ColumnKey = "sn" | "vehicle" | "totalDistance" | "running" | "idle" | "stop" | "stops" | "avgSpeed" | "maxSpeed" | "playback";

type MenuKind = "client" | "transporter" | "duration";

const columns: { key: ColumnKey; label: string }[] = [
	{ key: "sn", label: "SN" },
	{ key: "vehicle", label: "Vehicle" },
	{ key: "totalDistance", label: "Total Distance" },
	{ key: "running", label: "Running" },
	{ key: "idle", label: "Idle" },
	{ key: "stop", label: "Stop" },
	{ key: "stops", label: "No. of Stops" },
	{ key: "avgSpeed", label: "Avg. Speed (km/h)" },
	{ key: "maxSpeed", label: "Max. Speed (km/h)" },
	{ key: "playback", label: "Playback" },
];

const durations = ["0 minute", "5 minute", "10 minute", "15 minute", "30 minute", "60 minute", "120 minute"];

const pad = (value: number) => String(value).padStart(2, "0");

const toInput = (date: Date, end: boolean) => {
	const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	return `${day}T${end ? "23:59" : "00:00"}`;
};

const todayRange = () => {
	const now = new Date();
	return { from: toInput(now, false), to: toInput(now, true) };
};

/** datetime-local (YYYY-MM-DDTHH:mm) → API format DD/MM/YYYY HH:mm */
const toApiDateTime = (value: string) => {
	const [datePart, timePart = "00:00"] = value.split("T");
	const [year, month, day] = datePart.split("-");
	if (!year || !month || !day) return value;
	return `${day}/${month}/${year} ${timePart}`;
};

/** datetime-local (YYYY-MM-DDTHH:mm) → ISO UTC for history tracking */
const toIsoDateTime = (value: string, endOfMinute = false) => {
	const [datePart, timePart = "00:00"] = value.split("T");
	const [year, month, day] = datePart.split("-").map(Number);
	const [hours, minutes] = timePart.split(":").map(Number);
	if (!year || !month || !day || Number.isNaN(hours) || Number.isNaN(minutes)) return "";
	const local = new Date(
		year,
		month - 1,
		day,
		hours,
		minutes,
		endOfMinute ? 59 : 0,
		endOfMinute ? 999 : 0,
	);
	if (Number.isNaN(local.getTime())) return "";
	return local.toISOString();
};

const optionLabel = (id: string, options: { id: string; name: string }[]) => {
	const match = options.find((option) => option.id === id)?.name;
	return typeof match === "string" && match.trim() ? match : typeof id === "string" ? id : "";
};

const displayText = (value: unknown) => {
	if (value == null) return "—";
	if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
		const text = String(value).trim();
		return text || "—";
	}
	if (typeof value === "object") {
		const record = value as Record<string, unknown>;
		return displayText(
			record.name ?? record.vehicleNo ?? record.vehicle ?? record.address ?? record.location ?? record.id,
		);
	}
	return "—";
};

const durationMinutes = (label: string) => {
	const minutes = Number(label.split(" ")[0]);
	return Number.isFinite(minutes) ? minutes : 0;
};

const formatMinutes = (minutes: number) => {
	const hours = Math.floor(minutes / 60);
	const remain = minutes % 60;
	if (hours > 0 && remain > 0) return `${hours}H ${remain}M`;
	if (hours > 0) return `${hours}H`;
	return `${remain}M`;
};

const formatDistance = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

export default function StoppageSummaryReport() {
	const navigate = useNavigate();
	const { data: clientMaster = [] } = useGetClientMasterQuery();
	const { data: allVehicles = [] } = useGetVehicleMasterQuery();
	const [fetchStoppageSummary, { isFetching }] = useLazyGetStoppageSummaryReportQuery();
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const initialRange = todayRange();
	const clientRef = useRef<HTMLDivElement>(null);
	const transporterRef = useRef<HTMLDivElement>(null);
	const durationRef = useRef<HTMLDivElement>(null);
	const columnVisibilityRef = useRef<HTMLDetailsElement>(null);
	useCloseDetailsOnOutsideClick(columnVisibilityRef);
	const [rows, setRows] = useState<StoppageSummary[]>([]);
	const [searched, setSearched] = useState(false);
	const [search, setSearch] = useState("");
	const [pageSize, setPageSize] = useState(10);
	const [page, setPage] = useState(0);
	const [hiddenColumns, setHiddenColumns] = useState<ColumnKey[]>([]);
	const [client, setClient] = useState("");
	const [transporter, setTransporter] = useState("");
	const [vehicles, setVehicles] = useState<string[]>([]);
	const [duration, setDuration] = useState("");
	const [from, setFrom] = useState(initialRange.from);
	const [to, setTo] = useState(initialRange.to);
	const [openMenu, setOpenMenu] = useState<MenuKind | null>(null);
	const [clientQuery, setClientQuery] = useState("");
	const [transporterQuery, setTransporterQuery] = useState("");
	const [durationQuery, setDurationQuery] = useState("");

	const {
		data: transporterMaster = [],
		isLoading: transportersLoading,
		isFetching: transportersFetching,
	} = useGetTransporterMasterQuery(client ? { client } : undefined, { skip: !client });

	const vehicleOptions = useMemo(() => {
		if (!client || !transporter) return [];
		return allVehicles.filter((item) => {
			const clientOk = !item.clientId || item.clientId === client;
			return clientOk && item.transporterId === transporter;
		});
	}, [allVehicles, client, transporter]);

	useEffect(() => {
		if (!transporter) return;
		if (transporterMaster.some((item) => item.id === transporter)) return;
		setTransporter("");
		setVehicles([]);
	}, [transporter, transporterMaster]);

	useEffect(() => {
		if (vehicles.length === 0) return;
		const allowed = new Set(vehicleOptions.map((option) => option.id));
		const next = vehicles.filter((id) => allowed.has(id));
		if (next.length !== vehicles.length) setVehicles(next);
	}, [vehicleOptions, vehicles]);

	const visibleColumns = columns.filter((column) => !hiddenColumns.includes(column.key));
	const filteredRows = useMemo(() => {
		if (!searched) return [];
		const query = search.trim().toLowerCase();
		if (!query) return rows;
		return rows.filter((row) =>
			[
				row.vehicle,
				formatDistance(row.totalDistance),
				formatMinutes(row.runningMinutes),
				formatMinutes(row.idleMinutes),
				formatMinutes(row.stopMinutes),
				String(row.stops),
				String(row.avgSpeed),
				String(row.maxSpeed),
			]
				.join(" ")
				.toLowerCase()
				.includes(query),
		);
	}, [rows, search, searched]);
	const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
	const safePage = Math.min(page, pageCount - 1);
	const pageRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);
	const visibleClients = clientMaster.filter((option) => option.name.toLowerCase().includes(clientQuery.trim().toLowerCase()));
	const visibleTransporters = transporterMaster.filter((option) => option.name.toLowerCase().includes(transporterQuery.trim().toLowerCase()));
	const visibleDurations = durations.filter((name) => name.toLowerCase().includes(durationQuery.trim().toLowerCase()));

	const onClientChange = (next: string) => {
		setClient(next);
		setTransporter("");
		setVehicles([]);
		setTransporterQuery("");
	};

	const onTransporterChange = (next: string) => {
		setTransporter(next);
		setVehicles([]);
	};

	useEffect(() => {
		if (!openMenu) return;
		const onPointer = (event: MouseEvent) => {
			const target = event.target as Node;
			const menuRef = openMenu === "client" ? clientRef : openMenu === "transporter" ? transporterRef : durationRef;
			if (!menuRef.current?.contains(target)) setOpenMenu(null);
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpenMenu(null);
		};
		document.addEventListener("mousedown", onPointer);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onPointer);
			document.removeEventListener("keydown", onKey);
		};
	}, [openMenu]);

	const openPlaybackMap = () => {
		const playbackVehicle = vehicles[0];
		if (!playbackVehicle) {
			toast.error("Select vehicle for playback.");
			return;
		}
		if (!from || !to) {
			toast.error("Select from and to date for playback.");
			return;
		}

		const isoFrom = toIsoDateTime(from, false);
		const isoTo = toIsoDateTime(to, true);
		if (!isoFrom || !isoTo) {
			toast.error("Invalid from or to date.");
			return;
		}
		if (new Date(isoFrom).getTime() > new Date(isoTo).getTime()) {
			toast.error("From date must be before to date.");
			return;
		}

		const state: HistoryTrackingNavState = {
			vehicleId: playbackVehicle,
			from: isoFrom,
			to: isoTo,
			minStopMinutes: duration ? durationMinutes(duration) : 15,
			autoLoad: true,
			returnTo: "/stoppage-summary-report",
		};
		navigate("/history-tracking", { state });
	};

	const applyFilters = async () => {
		if (!client || vehicles.length === 0) {
			toast.error("Select client and at least one vehicle.");
			return;
		}
		if (!duration) {
			toast.error("Select duration.");
			return;
		}
		if (!from || !to) {
			toast.error("Select from and to date.");
			return;
		}

		const durationValue = durationMinutes(duration);
		const startDate = toApiDateTime(from);
		const endDate = toApiDateTime(to);
		const vehicleParam = vehicles.join(",");

		try {
			const data = await fetchStoppageSummary({
				client,
				vehicle: vehicleParam,
				duration: durationValue,
				startDate,
				endDate,
			}).unwrap();
			const vehicleName = vehicleOptions.find((option) => option.id === vehicles[0])?.name ?? "";
			const nextRows = data.map((row, index) => {
				const vehicleText = displayText(row.vehicle);
				return {
					...row,
					id: row.id || `${vehicleParam}-${index}`,
					vehicle: vehicleText === "—" ? vehicleName : vehicleText,
				};
			});
			setRows(nextRows);
			setSearched(true);
			setOpenMenu(null);
			setPage(0);
			if (nextRows.length === 0) {
				toast.message("No stoppages for this range.");
			} else {
				toast.success("Stoppage summary report loaded");
				openPlaybackMap();
			}
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not load stoppage summary report."));
		}
	};

	const refresh = () => {
		const range = todayRange();
		setRows([]);
		setSearched(false);
		setSearch("");
		setClient("");
		setTransporter("");
		setVehicles([]);
		setDuration("");
		setFrom(range.from);
		setTo(range.to);
		setClientQuery("");
		setTransporterQuery("");
		setDurationQuery("");
		setHiddenColumns([]);
		setOpenMenu(null);
		setPage(0);
		setPageSize(10);
	};

	const menuClass = `absolute left-0 top-12 z-[60] w-full min-w-[200px] overflow-hidden rounded-xl border shadow-[0_18px_40px_rgba(0,0,0,0.4)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`;
	const controlClass = `flex h-10 w-full items-center justify-between rounded-lg border px-3 text-left text-xs outline-none transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-cyan-300/35" : "border-slate-200 bg-white text-slate-700 hover:border-cyan-400"}`;
	const optionClass = (selected: boolean) =>
		`w-full rounded-md px-2.5 py-2 text-left text-xs leading-5 transition ${selected ? (isDark ? "bg-cyan-300/[0.16] text-cyan-50" : "bg-cyan-50 text-cyan-800") : isDark ? "text-slate-300 hover:bg-white/[0.04]" : "text-slate-700 hover:bg-slate-100"}`;

	const singleSelect = (
		kind: MenuKind,
		ref: RefObject<HTMLDivElement | null>,
		emptyLabel: string,
		value: string,
		setValue: (next: string) => void,
		options: { id: string; name: string }[],
		query: string,
		setQuery: (value: string) => void,
		disabled = false,
	) => (
		<div ref={ref} className="relative min-w-0 flex-1 sm:max-w-[180px]">
			<button
				type="button"
				aria-expanded={openMenu === kind}
				aria-haspopup="listbox"
				aria-label={emptyLabel}
				disabled={disabled}
				onClick={() => {
					if (disabled) return;
					setOpenMenu((current) => (current === kind ? null : kind));
				}}
				className={`${controlClass} disabled:cursor-not-allowed disabled:opacity-50`}
			>
				<span className={`truncate ${value ? "" : isDark ? "text-slate-500" : "text-slate-400"}`}>
					{value ? optionLabel(value, options) : emptyLabel}
				</span>
				<ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition ${openMenu === kind ? "rotate-180" : ""}`} />
			</button>
			{openMenu === kind && !disabled && (
				<div className={menuClass}>
					<div className="p-2">
						<input
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							aria-label={`Search ${emptyLabel}`}
							className={`h-9 w-full rounded-md border px-3 text-xs outline-none ${isDark ? "border-white/[0.10] bg-[#03091c]/70 text-white focus:border-cyan-300/35" : "border-slate-200 bg-white text-slate-900 focus:border-cyan-400"}`}
						/>
					</div>
					<ul role="listbox" aria-label={emptyLabel} className="max-h-48 overflow-y-auto p-1">
						{options.map((option) => (
							<li key={option.id}>
								<button
									type="button"
									role="option"
									aria-selected={value === option.id}
									onClick={() => {
										setValue(option.id);
										setOpenMenu(null);
										setQuery("");
									}}
									className={optionClass(value === option.id)}
								>
									{typeof option.name === "string" ? option.name : displayText(option.name)}
								</button>
							</li>
						))}
						{options.length === 0 && (
							<li className="px-2 py-3 text-center text-[11px] text-slate-500">Nothing found</li>
						)}
					</ul>
				</div>
			)}
		</div>
	);

	const cell = (key: ColumnKey, row: StoppageSummary, serial: number) => {
		if (key === "sn") return String(serial);
		if (key === "vehicle") {
			return (
				<span className={`font-semibold ${isDark ? "text-cyan-200" : "text-cyan-700"}`}>
					{displayText(row.vehicle)}
				</span>
			);
		}
		if (key === "totalDistance") return formatDistance(Number(row.totalDistance) || 0);
		if (key === "running") return formatMinutes(Number(row.runningMinutes) || 0);
		if (key === "idle") return formatMinutes(Number(row.idleMinutes) || 0);
		if (key === "stop") return formatMinutes(Number(row.stopMinutes) || 0);
		if (key === "stops") return String(Number(row.stops) || 0);
		if (key === "avgSpeed") return String(Number(row.avgSpeed) || 0);
		if (key === "maxSpeed") return String(Number(row.maxSpeed) || 0);
		return (
			<button
				type="button"
				onClick={openPlaybackMap}
				aria-label={`Play ${displayText(row.vehicle)}`}
				title="Open playback map"
				className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#3ddc97] text-black transition hover:brightness-110"
			>
				<Play className="h-3.5 w-3.5 fill-current" />
			</button>
		);
	};

	return (
		<div className={`relative min-h-screen overflow-hidden font-sans ${isDark ? "bg-[#03091c] text-white" : "bg-[#f5f8ff] text-slate-900"}`}>
			<div className="pointer-events-none fixed inset-0 overflow-hidden">
				<div className="absolute -left-52 -top-56 h-[620px] w-[620px] rounded-full bg-violet-700/[0.12] blur-[160px]" />
				<div className="absolute right-[-200px] top-[10%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.08] blur-[170px]" />
			</div>
			<Sidebar onLogout={logout} />

			<main className="relative mx-auto max-w-[1900px] px-4 pb-8 pt-6 sm:px-6 lg:px-7 lg:pt-7">
				<section className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
					<div>
						<p className={`mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>
							<Activity className="h-3.5 w-3.5" /> Reports
						</p>
						<h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${isDark ? "text-white" : "text-slate-900"}`}>Stoppage Summary Report</h1>
						<p className={`mt-1 text-xs ${isDark ? "text-slate-500" : "text-slate-600"}`}>{searched ? filteredRows.length : 0} reports</p>
					</div>
					<button type="button" onClick={refresh} aria-label="Refresh stoppage summary" title="Refresh stoppage summary" className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${isDark ? "border-white/[0.09] bg-white/[0.035] text-slate-400 hover:border-cyan-200/20 hover:text-cyan-100" : "border-slate-200 bg-white text-slate-600 hover:border-cyan-200 hover:text-cyan-700"}`}>
						<RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
					</button>
				</section>

				<section className={`relative z-30 mb-4 rounded-xl border p-3 shadow-[0_24px_80px_rgba(0,0,0,0.18)] sm:p-4 ${isDark ? "border-white/[0.09] bg-gradient-to-br from-[#0b1835]/95 via-[#08142e]/95 to-[#10102d]/90" : "border-slate-200 bg-white/90"}`}>
					<div className="flex flex-col gap-2 xl:flex-row xl:items-center">
						{singleSelect("client", clientRef, "Select Client", client, onClientChange, visibleClients, clientQuery, setClientQuery)}
						{singleSelect(
							"transporter",
							transporterRef,
							!client
								? "Select Transporter"
								: transportersLoading || transportersFetching
									? "Loading transporters…"
									: visibleTransporters.length === 0 && !transporterQuery
										? "No transporters"
										: "Select Transporter",
							transporter,
							onTransporterChange,
							visibleTransporters,
							transporterQuery,
							setTransporterQuery,
							transportersLoading || transportersFetching,
						)}
						<VehicleMultiSelect
							id="stoppage-summary-vehicle"
							options={vehicleOptions}
							values={vehicles}
							onValuesChange={setVehicles}
							placeholder={vehicleOptions.length === 0 ? "No vehicles" : "Select Vehicle"}
							emptyText="No vehicles"
							isDark={isDark}
							compact
						/>
						<div ref={durationRef} className="relative min-w-0 flex-1 sm:max-w-[210px]">
							<button type="button" aria-expanded={openMenu === "duration"} aria-haspopup="listbox" aria-label="Select Duration (minutes)" onClick={() => setOpenMenu((current) => (current === "duration" ? null : "duration"))} className={controlClass}>
								<span className={`truncate ${duration ? "" : isDark ? "text-slate-500" : "text-slate-400"}`}>{duration || "Select Duration (minutes)"}</span>
								<ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition ${openMenu === "duration" ? "rotate-180" : ""}`} />
							</button>
							{openMenu === "duration" && (
								<div className={menuClass}>
									<div className="p-2">
										<input value={durationQuery} onChange={(event) => setDurationQuery(event.target.value)} aria-label="Search Select Duration (minutes)" className={`h-9 w-full rounded-md border px-3 text-xs outline-none ${isDark ? "border-white/[0.10] bg-[#03091c]/70 text-white focus:border-cyan-300/35" : "border-slate-200 bg-white text-slate-900 focus:border-cyan-400"}`} />
									</div>
									<ul role="listbox" aria-label="Select Duration (minutes)" className="max-h-52 overflow-y-auto p-1">
										{visibleDurations.map((name) => (
											<li key={name}>
												<button type="button" role="option" aria-selected={duration === name} onClick={() => { setDuration(name); setOpenMenu(null); }} className={`w-full rounded-md px-2.5 py-2 text-left text-xs ${duration === name ? (isDark ? "bg-cyan-300/[0.16] text-cyan-50" : "bg-cyan-50 text-cyan-800") : isDark ? "text-slate-300 hover:bg-white/[0.04]" : "text-slate-700 hover:bg-slate-100"}`}>
													{name}
												</button>
											</li>
										))}
										{visibleDurations.length === 0 && <li className="px-2 py-3 text-center text-[11px] text-slate-500">Nothing found</li>}
									</ul>
								</div>
							)}
						</div>
						<div className={`flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2 sm:max-w-[360px] ${isDark ? "border-white/[0.08] bg-[#03091c]/65" : "border-slate-200 bg-white"}`}>
							<input type="datetime-local" aria-label="From date" value={from} onChange={(event) => setFrom(event.target.value)} className={`h-8 min-w-0 flex-1 bg-transparent text-[11px] outline-none ${isDark ? "text-slate-300 [color-scheme:dark]" : "text-slate-700"}`} />
							<span className="text-slate-500">-</span>
							<input type="datetime-local" aria-label="To date" value={to} onChange={(event) => setTo(event.target.value)} className={`h-8 min-w-0 flex-1 bg-transparent text-[11px] outline-none ${isDark ? "text-slate-300 [color-scheme:dark]" : "text-slate-700"}`} />
						</div>
						<button type="button" onClick={() => void applyFilters()} disabled={isFetching} className={`h-10 rounded-lg border px-5 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
							{isFetching ? "Searching..." : "Search"}
						</button>
						<button
							type="button"
							onClick={openPlaybackMap}
							disabled={vehicles.length === 0 || !from || !to}
							aria-label="Open playback map"
							title="Open playback map"
							className={`flex h-10 items-center gap-2 rounded-lg border px-4 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${isDark ? "border-[#3ddc97]/35 bg-[#3ddc97]/15 text-[#3ddc97] hover:bg-[#3ddc97]/25" : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}
						>
							<Play className="h-3.5 w-3.5 fill-current" />
							Playback
						</button>
					</div>
				</section>

				<section className={`relative z-10 overflow-hidden rounded-xl border shadow-[0_24px_80px_rgba(0,0,0,0.24)] ${isDark ? "border-white/[0.09] bg-gradient-to-br from-[#0b1835]/95 via-[#08142e]/95 to-[#10102d]/90" : "border-slate-200 bg-white/90 shadow-[0_20px_50px_rgba(15,23,42,0.06)]"}`}>
					<div className={`relative z-20 flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4 ${isDark ? "border-white/[0.07]" : "border-slate-200"}`}>
						<label className="relative block min-w-0 sm:w-[280px]">
							<Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-cyan-200/50" : "text-cyan-600/70"}`} />
							<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search" aria-label="Search stoppage summary" className={`h-10 w-full rounded-lg border pl-9 pr-9 text-xs outline-none transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-white placeholder:text-slate-600 focus:border-cyan-300/35 focus:ring-2 focus:ring-cyan-300/[0.08]" : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"}`} />
							{search && (
								<button type="button" onClick={() => setSearch("")} aria-label="Clear search" className={`absolute right-2.5 top-1/2 -translate-y-1/2 ${isDark ? "text-slate-500 hover:text-white" : "text-slate-500 hover:text-slate-900"}`}>
									<X className="h-3.5 w-3.5" />
								</button>
							)}
						</label>
						<div className="flex flex-wrap items-center gap-2">
							<details ref={columnVisibilityRef} className="relative z-30">
								<summary className={`flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg border px-3 text-[11px] transition ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-white/[0.15]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
									<Columns3 className={`h-3.5 w-3.5 ${isDark ? "text-cyan-200/70" : "text-cyan-600"}`} />
									Column Visibility
									<ChevronDown className="h-3 w-3 text-slate-500" />
								</summary>
								<div className={`absolute right-0 top-11 z-50 max-h-64 w-56 overflow-y-auto rounded-xl border p-2 shadow-[0_18px_40px_rgba(0,0,0,0.4)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}>
									{columns.map((column) => (
										<label key={column.key} className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-xs ${isDark ? "text-slate-300 hover:bg-white/[0.04]" : "text-slate-700 hover:bg-slate-100"}`}>
											<input type="checkbox" checked={!hiddenColumns.includes(column.key)} onChange={() => setHiddenColumns((current) => (current.includes(column.key) ? current.filter((item) => item !== column.key) : [...current, column.key]))} className="h-3.5 w-3.5 accent-cyan-300" />
											{column.label}
										</label>
									))}
								</div>
							</details>
							<div className="relative">
								<select aria-label="No of Rows" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className={`h-9 appearance-none rounded-lg border pl-3 pr-8 text-[11px] outline-none ${isDark ? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 [color-scheme:dark]" : "border-slate-200 bg-white text-slate-700"}`}>
									<option value={10}>No of Rows</option>
									<option value={25}>25 rows</option>
									<option value={50}>50 rows</option>
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</div>
						</div>
					</div>
					<div className="overflow-x-auto">
						<table className="w-full min-w-[1100px] border-collapse text-left">
							<thead>
								<tr className={`border-b text-[9px] font-semibold uppercase tracking-[0.12em] ${isDark ? "border-white/[0.08] bg-white/[0.025] text-slate-500" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
									{visibleColumns.map((column) => <th key={column.key} scope="col" className="whitespace-nowrap px-3 py-3 font-medium first:px-4">{column.label}</th>)}
								</tr>
							</thead>
							<tbody>
								{pageRows.map((row, index) => (
									<tr key={`${row.id}-${index}`} className={`border-b text-[11px] transition last:border-0 ${isDark ? "border-white/[0.055] text-slate-300 hover:bg-white/[0.035]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
										{visibleColumns.map((column) => <td key={column.key} className="whitespace-nowrap px-3 py-3 first:px-4">{cell(column.key, row, safePage * pageSize + index + 1)}</td>)}
									</tr>
								))}
								{pageRows.length === 0 && (
									<tr>
										<td colSpan={visibleColumns.length} className="px-6 py-12 text-center text-sm text-slate-500">{isFetching ? "Loading..." : "No data available"}</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					<footer className={`flex flex-col gap-3 border-t px-4 py-3 text-[10px] sm:flex-row sm:items-center sm:justify-between ${isDark ? "border-white/[0.07] text-slate-500" : "border-slate-200 text-slate-500"}`}>
						<span>
							Showing <span className={`font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>{filteredRows.length === 0 ? 0 : safePage * pageSize + 1} to {Math.min((safePage + 1) * pageSize, filteredRows.length)}</span> of {filteredRows.length} entries
						</span>
						<div className="flex items-center gap-1.5">
							<button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={safePage === 0} aria-label="Previous page" className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? "border-white/[0.08] text-slate-400 hover:bg-white/[0.05]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
								<ChevronLeft className="h-4 w-4" />
							</button>
							<span className={`min-w-12 text-center ${isDark ? "text-slate-300" : "text-slate-700"}`}>{filteredRows.length === 0 ? "0 / 0" : `${safePage + 1} / ${pageCount}`}</span>
							<button type="button" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={safePage >= pageCount - 1 || filteredRows.length === 0} aria-label="Next page" className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? "border-white/[0.08] text-slate-400 hover:bg-white/[0.05]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
								<ChevronRight className="h-4 w-4" />
							</button>
						</div>
					</footer>
				</section>
			</main>
		</div>
	);
}
