import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
import type { MenuItem } from "@/interfaces/Menu";
import type { RolePermissionFlags } from "@/interfaces/RolePermission";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { flattenPermissionMenus } from "@/lib/permissionMenus";
import { useGetSidebarMenusQuery } from "@/store/services/api/Menu";
import { useGetRolesQuery } from "@/store/services/api/Role";
import {
	useCreateRolePermissionMutation,
	useDeleteRolePermissionMutation,
	useGetRolePermissionsQuery,
	useUpdateRolePermissionMutation,
} from "@/store/services/api/RolePermission";
import { useSelector } from "@/store/hooks";
import { selectMenus } from "@/store/slices/authSlice";

const roleActions: PermissionActionKey[] = ["view", "add", "edit", "delete"];

const emptyFlags = (): RolePermissionFlags => ({
	view: false,
	add: false,
	edit: false,
	delete: false,
});

const flagsEqual = (a: Partial<RolePermissionFlags>, b: Partial<RolePermissionFlags>) =>
	roleActions.every((key) => Boolean(a[key]) === Boolean(b[key]));

const selectClass = (isDark: boolean) =>
	`h-9 w-full appearance-none rounded-lg border px-2.5 pr-7 text-[11px] outline-none transition ${
		isDark
			? "border-white/[0.08] bg-[#03091c]/70 text-slate-200 focus:border-cyan-300/35 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-800 focus:border-cyan-400 [color-scheme:light]"
	}`;

export default function RolePermissions() {
	const { logout } = useAuth();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const [searchParams, setSearchParams] = useSearchParams();

	const authMenus = useSelector(selectMenus);
	const { data: sidebarMenus = [], isFetching: isMenusFetching, refetch: refetchMenus } = useGetSidebarMenusQuery();
	const { data: roles = [], isFetching: isRolesFetching, isError: isRolesError, refetch: refetchRoles } = useGetRolesQuery();

	const [roleId, setRoleId] = useState(searchParams.get("roleId") ?? "");
	const [draftRows, setDraftRows] = useState<PermissionMatrixRow[]>([]);
	const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
	const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

	const {
		data: permissionRecords = [],
		isFetching: isPermissionsFetching,
		isError: isPermissionsError,
		refetch: refetchPermissions,
	} = useGetRolePermissionsQuery({ roleId: roleId || undefined }, { skip: !roleId });

	const [createPermission] = useCreateRolePermissionMutation();
	const [updatePermission] = useUpdateRolePermissionMutation();
	const [deletePermission] = useDeleteRolePermissionMutation();

	const menuTree: MenuItem[] = sidebarMenus.length > 0 ? sidebarMenus : authMenus;
	const menuRows = useMemo(() => flattenPermissionMenus(menuTree), [menuTree]);
	const selectedRole = roles.find((role) => role.externalId === roleId);

	useEffect(() => {
		const fromQuery = searchParams.get("roleId") ?? "";
		if (fromQuery && fromQuery !== roleId) setRoleId(fromQuery);
	}, [searchParams, roleId]);

	useEffect(() => {
		if (!roleId || menuRows.length === 0) {
			setDraftRows([]);
			return;
		}

		const byMenu = new Map(
			permissionRecords
				.filter((item) => !item.roleId || item.roleId === roleId)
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
	}, [roleId, menuRows, permissionRecords]);

	const onRoleChange = (next: string) => {
		setRoleId(next);
		setDraftRows([]);
		if (next) setSearchParams({ roleId: next });
		else setSearchParams({});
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
			toast.success(`${row.label} role permission removed.`);
			await refetchPermissions();
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not remove role permission."));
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
		if (!row || !roleId || !row.dirty) return;

		const body = {
			roleId,
			menuItemId: row.menuItemId,
			view: Boolean(row.flags.view),
			add: Boolean(row.flags.add),
			edit: Boolean(row.flags.edit),
			delete: Boolean(row.flags.delete),
		};

		setSavingIds((current) => new Set(current).add(menuItemId));
		try {
			if (row.externalId) {
				await updatePermission({ externalId: row.externalId, body }).unwrap();
			} else {
				await createPermission(body).unwrap();
			}
			toast.success(`${row.label} role permission saved.`);
			await refetchPermissions();
		} catch (error) {
			toast.error(apiErrorMessage(error, "Could not save role permission."));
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
								Role Permissions
							</h1>
							{roleId ? (
								<span className={`rounded-full border px-2.5 py-0.5 text-[10px] ${isDark ? "border-white/[0.08] bg-white/[0.04] text-slate-300" : "border-slate-200 bg-white text-slate-600"}`}>
									{draftRows.length} menus
								</span>
							) : null}
						</div>
					</div>
					<button
						type="button"
						onClick={() => {
							void refetchMenus();
							void refetchRoles();
							if (roleId) void refetchPermissions();
						}}
						aria-label="Refresh role permissions"
						className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
							isDark
								? "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-cyan-100"
								: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
						}`}
					>
						<RefreshCw className={`h-4 w-4 ${isMenusFetching || isRolesFetching || isPermissionsFetching ? "animate-spin" : ""}`} />
					</button>
				</section>

				{isRolesError ? (
					<div className={`mb-3 rounded-lg border px-3 py-2 text-[11px] ${isDark ? "border-rose-300/20 bg-rose-300/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
						Could not load roles.{" "}
						<button type="button" onClick={() => void refetchRoles()} className="font-semibold underline underline-offset-2">
							Try again
						</button>
					</div>
				) : null}

				{isPermissionsError ? (
					<div className={`mb-3 rounded-lg border px-3 py-2 text-[11px] ${isDark ? "border-rose-300/20 bg-rose-300/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
						Could not load role permissions.{" "}
						<button type="button" onClick={() => void refetchPermissions()} className="font-semibold underline underline-offset-2">
							Try again
						</button>
					</div>
				) : null}

				<PermissionMatrix
					isDark={isDark}
					rows={matrixRows}
					actions={roleActions}
					expandedIds={expandedIds}
					onToggleExpand={toggleExpand}
					onExpandAll={expandAll}
					onCollapseAll={collapseAll}
					onToggleFlag={toggleFlag}
					onSaveRow={(menuItemId) => void saveRow(menuItemId)}
					onResetRow={(menuItemId) => void resetRow(menuItemId)}
					isLoading={Boolean(roleId) && (isPermissionsFetching || isMenusFetching) && draftRows.length === 0}
					emptyLabel={
						!roleId
							? "Select a role to manage permissions."
							: menuRows.length === 0
								? "No menus available to assign permissions."
								: "No permission rows found."
					}
					subtitle={
						selectedRole ? (
							<span>
								Permission settings for role{" "}
								<span className={isDark ? "text-cyan-200" : "text-cyan-700"}>
									{selectedRole.name || selectedRole.roleCode}
								</span>
							</span>
						) : (
							"Choose a role, then toggle permissions per menu."
						)
					}
					toolbar={
						<label className="relative block w-full sm:w-[280px]">
							<span className="sr-only">Role</span>
							<select
								value={roleId}
								onChange={(event) => onRoleChange(event.target.value)}
								disabled={isRolesFetching}
								aria-label="Select role"
								className={`${selectClass(isDark)} disabled:opacity-60`}
							>
								<option value="">{isRolesFetching ? "Loading roles..." : "Select role"}</option>
								{roles.map((role) => (
									<option key={role.externalId} value={role.externalId}>
										{role.name || role.roleCode || role.externalId}
									</option>
								))}
							</select>
							{isRolesFetching ? (
								<Loader2 className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-500" />
							) : (
								<ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							)}
						</label>
					}
				/>
			</main>
		</div>
	);
}
