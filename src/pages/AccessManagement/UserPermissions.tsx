import { useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import {
	PermissionMatrix,
	type PermissionActionKey,
	type PermissionMatrixRow,
} from "@/components/Permissions/PermissionMatrix";
import { useAuth } from "@/contexts/AuthContext";
import { UserType, userTypeLabel } from "@/enums/UserType";
import type { MasterOption } from "@/interfaces/EntityMaster";
import type { MenuItem } from "@/interfaces/Menu";
import type { UserPermissionFlags } from "@/interfaces/Permission";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { flattenPermissionMenus } from "@/lib/permissionMenus";
import {
	useGetClientMasterQuery,
	useGetTechnicianMasterQuery,
	useGetTransporterMasterQuery,
} from "@/store/services/api/Master";
import { useGetSidebarMenusQuery } from "@/store/services/api/Menu";
import {
	useCreateUserPermissionMutation,
	useDeleteUserPermissionMutation,
	useGetUserPermissionsQuery,
	useUpdateUserPermissionMutation,
} from "@/store/services/api/Permission";
import { useGetUsersQuery } from "@/store/services/api/User";
import { useSelector } from "@/store/hooks";
import { selectMenus } from "@/store/slices/authSlice";

type SubjectType = typeof UserType.CLIENT | typeof UserType.TRANSPORTER | typeof UserType.TECHNICIAN | typeof UserType.USER;

const subjectOptions: { value: SubjectType; label: string }[] = [
	{ value: UserType.CLIENT, label: "Client" },
	{ value: UserType.TRANSPORTER, label: "Transporter" },
	{ value: UserType.TECHNICIAN, label: "Technician" },
	{ value: UserType.USER, label: "User" },
];

const userActions: PermissionActionKey[] = ["view", "add", "edit", "delete", "filter", "print", "excel"];

const emptyFlags = (): UserPermissionFlags => ({
	view: false,
	add: false,
	edit: false,
	delete: false,
	filter: false,
	print: false,
	excel: false,
});

const flagsEqual = (a: Partial<UserPermissionFlags>, b: Partial<UserPermissionFlags>) =>
	userActions.every((key) => Boolean(a[key]) === Boolean(b[key]));

const selectClass = (isDark: boolean) =>
	`h-9 w-full appearance-none rounded-lg border px-2.5 pr-7 text-[11px] outline-none transition ${
		isDark
			? "border-white/[0.08] bg-[#03091c]/70 text-slate-200 focus:border-cyan-300/35 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-800 focus:border-cyan-400 [color-scheme:light]"
	}`;

type SubjectOption = { id: string; label: string };

// Stable empty references so `= []` defaults don't create a new array every render
// (which would retrigger effects/memos and cause an infinite update loop).
const EMPTY_MENUS: MenuItem[] = [];
const EMPTY_OPTIONS: MasterOption[] = [];

export default function UserPermissions() {
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";

	const authMenus = useSelector(selectMenus);
	const { data: sidebarMenus = EMPTY_MENUS, isFetching: isMenusFetching, refetch: refetchMenus } = useGetSidebarMenusQuery();

	const [subjectType, setSubjectType] = useState<SubjectType | "">("");
	const [subjectId, setSubjectId] = useState("");
	const [draftRows, setDraftRows] = useState<PermissionMatrixRow[]>([]);
	const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
	const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

	const loadClients = subjectType === UserType.CLIENT;
	const loadTransporters = subjectType === UserType.TRANSPORTER;
	const loadTechnicians = subjectType === UserType.TECHNICIAN;
	const loadUsers = subjectType === UserType.USER;

	// Master endpoints return `{ id, name }` options and work for every role.
	const { data: clients = EMPTY_OPTIONS, isFetching: isClientsFetching } = useGetClientMasterQuery({
		skip: !loadClients,
	});
	const { data: transporters = EMPTY_OPTIONS, isFetching: isTransportersFetching } = useGetTransporterMasterQuery(
		undefined,
		{ skip: !loadTransporters },
	);
	const { data: technicians = EMPTY_OPTIONS, isFetching: isTechniciansFetching } = useGetTechnicianMasterQuery({
		skip: !loadTechnicians,
	});
	const { data: users = [], isFetching: isUsersFetching } = useGetUsersQuery(undefined, { skip: !loadUsers });

	const {
		data: permissionData,
		isFetching: isPermissionsFetching,
		isError: isPermissionsError,
		refetch: refetchPermissions,
	} = useGetUserPermissionsQuery(
		{ page: 1, limit: 1000, userId: subjectId || undefined },
		{ skip: !subjectId },
	);

	const permissionRecords = useMemo(() => permissionData ?? [], [permissionData]);

	const [createPermission] = useCreateUserPermissionMutation();
	const [updatePermission] = useUpdateUserPermissionMutation();
	const [deletePermission] = useDeleteUserPermissionMutation();

	const menuTree: MenuItem[] = sidebarMenus.length > 0 ? sidebarMenus : authMenus;
	const menuRows = useMemo(() => flattenPermissionMenus(menuTree), [menuTree]);

	const subjectOptionsList: SubjectOption[] = useMemo(() => {
		if (subjectType === UserType.CLIENT) {
			return clients.map((item) => ({ id: item.externalId ?? item.id, label: item.name }));
		}
		if (subjectType === UserType.TRANSPORTER) {
			return transporters.map((item) => ({ id: item.externalId ?? item.id, label: item.name }));
		}
		if (subjectType === UserType.TECHNICIAN) {
			return technicians.map((item) => ({ id: item.externalId ?? item.id, label: item.name }));
		}
		if (subjectType === UserType.USER) {
			return users.map((item) => ({
				id: item.externalId,
				label: item.userName || item.companyName || item.contactPersonName || item.externalId,
			}));
		}
		return [];
	}, [subjectType, clients, transporters, technicians, users]);

	const subjectLabel = subjectType ? userTypeLabel(subjectType) : "User";
	const selectedSubjectLabel = subjectOptionsList.find((item) => item.id === subjectId)?.label ?? "";
	const subjectsLoading =
		(loadClients && isClientsFetching) ||
		(loadTransporters && isTransportersFetching) ||
		(loadTechnicians && isTechniciansFetching) ||
		(loadUsers && isUsersFetching);

	useEffect(() => {
		if (!subjectId || menuRows.length === 0) {
			setDraftRows([]);
			return;
		}

		const byMenu = new Map(
			permissionRecords
				.filter((item) => !item.userId || item.userId === subjectId)
				.map((item) => [item.menuItemId, item]),
		);

		const nextRows: PermissionMatrixRow[] = menuRows.map((menu) => {
			const saved = byMenu.get(menu.menuItemId);
			const flags = saved
				? {
						view: saved.view,
						add: saved.add,
						edit: saved.edit,
						delete: saved.delete,
						filter: saved.filter,
						print: saved.print,
						excel: saved.excel,
					}
				: emptyFlags();
			return {
				menuItemId: menu.menuItemId,
				label: menu.label,
				depth: menu.depth,
				hasChildren: menu.hasChildren,
				parentId: menu.parentId,
				flags,
				savedFlags: { ...flags },
				externalId: saved?.externalId,
				dirty: false,
			};
		});

		setDraftRows(nextRows);
		setExpandedIds(new Set(menuRows.filter((row) => row.depth === 0 && row.hasChildren).map((row) => row.menuItemId)));
	}, [subjectId, menuRows, permissionRecords]);

	const onSubjectTypeChange = (next: SubjectType | "") => {
		setSubjectType(next);
		setSubjectId("");
		setDraftRows([]);
	};

	const toggleExpand = (menuItemId: string) => {
		setExpandedIds((current) => {
			const next = new Set(current);
			if (next.has(menuItemId)) next.delete(menuItemId);
			else next.add(menuItemId);
			return next;
		});
	};

	const expandAll = () => {
		setExpandedIds(new Set(draftRows.filter((row) => row.hasChildren).map((row) => row.menuItemId)));
	};

	const collapseAll = () => setExpandedIds(new Set());

	const toggleFlag = (menuItemId: string, key: PermissionActionKey) => {
		setDraftRows((current) =>
			current.map((row) => {
				if (row.menuItemId !== menuItemId) return row;
				const flags = { ...row.flags, [key]: !row.flags[key] };
				return {
					...row,
					flags,
					dirty: !flagsEqual(flags, row.savedFlags),
				};
			}),
		);
	};

	const resetRow = async (menuItemId: string) => {
		const row = draftRows.find((item) => item.menuItemId === menuItemId);
		if (!row) return;

		if (row.dirty) {
			setDraftRows((current) =>
				current.map((item) =>
					item.menuItemId === menuItemId
						? { ...item, flags: { ...item.savedFlags }, dirty: false }
						: item,
				),
			);
			return;
		}

		if (!row.externalId) return;

		setSavingIds((current) => new Set(current).add(menuItemId));
		try {
			await deletePermission(row.externalId).unwrap();
			toast.success(`${row.label} permission removed.`);
			await refetchPermissions();
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not remove permission."));
		} finally {
			setSavingIds((current) => {
				const next = new Set(current);
				next.delete(menuItemId);
				return next;
			});
		}
	};

	const saveRow = async (menuItemId: string) => {
		const row = draftRows.find((item) => item.menuItemId === menuItemId);
		if (!row || !subjectId || !row.dirty) return;

		const body: UserPermissionFlags & { userId: string; menuItemId: string } = {
			userId: subjectId,
			menuItemId: row.menuItemId,
			view: Boolean(row.flags.view),
			add: Boolean(row.flags.add),
			edit: Boolean(row.flags.edit),
			delete: Boolean(row.flags.delete),
			filter: Boolean(row.flags.filter),
			print: Boolean(row.flags.print),
			excel: Boolean(row.flags.excel),
		};

		setSavingIds((current) => new Set(current).add(menuItemId));
		try {
			if (row.externalId) {
				await updatePermission({ externalId: row.externalId, body }).unwrap();
			} else {
				await createPermission(body).unwrap();
			}
			toast.success(`${row.label} permission saved.`);
			await refetchPermissions();
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not save permission."));
		} finally {
			setSavingIds((current) => {
				const next = new Set(current);
				next.delete(menuItemId);
				return next;
			});
		}
	};

	const matrixRows = draftRows.map((row) => ({
		...row,
		saving: savingIds.has(row.menuItemId),
	}));

	return (
		<div className={`relative min-h-screen overflow-x-hidden font-sans ${isDark ? "bg-[#03091c] text-white" : "bg-white text-slate-900"}`}>
			<div className="pointer-events-none fixed inset-0 overflow-hidden">
				<div className="absolute -left-52 -top-56 h-[620px] w-[620px] rounded-full bg-violet-700/[0.12] blur-[160px]" />
				<div className="absolute right-[-200px] top-[10%] h-[600px] w-[600px] rounded-full bg-cyan-500/[0.08] blur-[170px]" />
			</div>
			<Sidebar onLogout={logout} />

			<main className="relative mx-auto max-w-[1900px] px-4 pb-8 pt-6 sm:px-6 lg:px-7 lg:pt-7">
				<section className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<p className={`mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>
							Access Management
						</p>
						<div className="flex items-center gap-2.5">
							<h1 className={`text-xl font-semibold tracking-tight sm:text-2xl ${isDark ? "text-white" : "text-slate-900"}`}>
								User Permissions
							</h1>
							{subjectId ? (
								<span className={`rounded-full border px-2.5 py-0.5 text-[10px] ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300" : "border-slate-200 bg-white text-slate-600"}`}>
									{draftRows.length} menus
								</span>
							) : null}
						</div>
					</div>
					<button
						type="button"
						onClick={() => window.location.reload()}
						aria-label="Refresh permissions"
						className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
							isDark
								? "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-cyan-100"
								: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
						}`}
					>
						<RefreshCw className={`h-4 w-4 ${isMenusFetching || isPermissionsFetching ? "animate-spin" : ""}`} />
					</button>
				</section>

				{isPermissionsError ? (
					<div className={`mb-3 rounded-lg border px-3 py-2 text-[11px] ${isDark ? "border-rose-300/20 bg-rose-300/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
						Could not load permissions.{" "}
						<button type="button" onClick={() => void refetchPermissions()} className="font-semibold underline underline-offset-2">
							Try again
						</button>
					</div>
				) : null}

				<PermissionMatrix
					isDark={isDark}
					rows={matrixRows}
					actions={userActions}
					expandedIds={expandedIds}
					onToggleExpand={toggleExpand}
					onExpandAll={expandAll}
					onCollapseAll={collapseAll}
					onToggleFlag={toggleFlag}
					onSaveRow={(menuItemId) => void saveRow(menuItemId)}
					onResetRow={(menuItemId) => void resetRow(menuItemId)}
					isLoading={Boolean(subjectId) && (isPermissionsFetching || isMenusFetching) && draftRows.length === 0}
					emptyLabel={
						!subjectId
							? subjectType
								? `Select a ${subjectLabel.toLowerCase()} to manage permissions.`
								: "Select a user type first to manage permissions."
							: menuRows.length === 0
								? "No menus available to assign permissions."
								: "No permission rows found."
					}
					subtitle={
						subjectType && subjectId ? (
							<span>
								Permission settings for{" "}
								<span className={isDark ? "text-cyan-200" : "text-cyan-700"}>
									{userTypeLabel(subjectType)} — {selectedSubjectLabel}
								</span>
							</span>
						) : (
							"Choose user type and user, then toggle permissions per menu."
						)
					}
					toolbar={
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
							<label className="relative block w-full sm:w-[200px]">
								<span className="sr-only">User Type</span>
								<select
									value={subjectType}
									onChange={(event) => onSubjectTypeChange(event.target.value as SubjectType | "")}
									aria-label="Select user type"
									className={selectClass(isDark)}
								>
									<option value="">Select type</option>
									{subjectOptions.map((option) => (
										<option key={option.value} value={option.value}>
											{option.label}
										</option>
									))}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</label>

							<label className="relative block w-full sm:w-[260px]">
								<span className="sr-only">{subjectLabel}</span>
								<select
									value={subjectId}
									onChange={(event) => setSubjectId(event.target.value)}
									disabled={!subjectType || subjectsLoading}
									aria-label={`Select ${subjectLabel.toLowerCase()}`}
									className={`${selectClass(isDark)} disabled:opacity-60`}
								>
									<option value="">
										{subjectsLoading
											? "Loading..."
											: subjectType
												? subjectOptionsList.length === 0
													? `No ${subjectLabel.toLowerCase()} found`
													: `Select ${subjectLabel.toLowerCase()}`
												: "Select type first"}
									</option>
									{subjectOptionsList.map((option) => (
										<option key={option.id} value={option.id}>
											{option.label}
										</option>
									))}
								</select>
								{subjectsLoading ? (
									<Loader2 className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-500" />
								) : (
									<ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
								)}
							</label>
						</div>
					}
				/>
			</main>
		</div>
	);
}
