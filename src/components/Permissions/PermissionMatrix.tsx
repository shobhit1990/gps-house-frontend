import { Check, ChevronDown, ChevronRight, Eye, FileSpreadsheet, Filter, Loader2, Pencil, Plus, Printer, Trash2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type PermissionActionKey = "view" | "add" | "edit" | "delete" | "filter" | "print" | "excel";

export type PermissionMatrixRow = {
	menuItemId: string;
	label: string;
	depth: number;
	hasChildren: boolean;
	parentId: string | null;
	flags: Partial<Record<PermissionActionKey, boolean>>;
	savedFlags: Partial<Record<PermissionActionKey, boolean>>;
	externalId?: string;
	dirty: boolean;
	saving?: boolean;
};

const actionMeta: { key: PermissionActionKey; label: string; icon: LucideIcon }[] = [
	{ key: "view", label: "View", icon: Eye },
	{ key: "add", label: "Add", icon: Plus },
	{ key: "edit", label: "Edit", icon: Pencil },
	{ key: "delete", label: "Delete", icon: Trash2 },
	{ key: "filter", label: "Filter", icon: Filter },
	{ key: "print", label: "Print", icon: Printer },
	{ key: "excel", label: "Excel", icon: FileSpreadsheet },
];

type PermissionMatrixProps = {
	isDark: boolean;
	rows: PermissionMatrixRow[];
	actions: PermissionActionKey[];
	expandedIds: Set<string>;
	onToggleExpand: (menuItemId: string) => void;
	onExpandAll: () => void;
	onCollapseAll: () => void;
	onToggleFlag: (menuItemId: string, key: PermissionActionKey) => void;
	onSaveRow: (menuItemId: string) => void;
	onResetRow: (menuItemId: string) => void;
	toolbar?: ReactNode;
	subtitle?: ReactNode;
	isLoading?: boolean;
	emptyLabel?: string;
};

export function PermissionMatrix({
	isDark,
	rows,
	actions,
	expandedIds,
	onToggleExpand,
	onExpandAll,
	onCollapseAll,
	onToggleFlag,
	onSaveRow,
	onResetRow,
	toolbar,
	subtitle,
	isLoading = false,
	emptyLabel = "Select a subject to manage permissions.",
}: PermissionMatrixProps) {
	const rowById = new Map(rows.map((row) => [row.menuItemId, row]));
	const isRowVisible = (row: PermissionMatrixRow): boolean => {
		let parentId = row.parentId;
		while (parentId) {
			if (!expandedIds.has(parentId)) return false;
			parentId = rowById.get(parentId)?.parentId ?? null;
		}
		return true;
	};
	const visibleRows = rows.filter(isRowVisible);
	const actionCols = actionMeta.filter((item) => actions.includes(item.key));
	const colMinWidth = actions.length > 5 ? "min-w-[860px]" : "min-w-[680px]";

	const quietBtn = `flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition ${
		isDark
			? "border-white/[0.08] bg-[#03091c]/65 text-slate-300 hover:border-cyan-300/20 hover:text-cyan-100"
			: "border-slate-200 bg-white text-slate-700 hover:border-cyan-300 hover:text-cyan-700"
	}`;

	return (
		<section
			className={`overflow-hidden rounded-xl border shadow-[0_24px_80px_rgba(0,0,0,0.24)] ${
				isDark
					? "border-white/[0.09] bg-gradient-to-br from-[#0b1835]/95 via-[#08142e]/95 to-[#10102d]/90"
					: "border-slate-200 bg-white/90 shadow-[0_20px_50px_rgba(15,23,42,0.06)]"
			}`}
		>
			<div
				className={`flex flex-col gap-2.5 border-b p-3 sm:flex-row sm:items-center sm:justify-between sm:p-3.5 ${
					isDark
						? "border-white/[0.07] bg-gradient-to-r from-cyan-300/[0.035] via-transparent to-violet-400/[0.04]"
						: "border-slate-200 bg-gradient-to-r from-cyan-50 via-white to-violet-50"
				}`}
			>
				<div className="min-w-0 flex-1">{toolbar}</div>
				<div className="flex shrink-0 items-center gap-1.5">
					<button type="button" onClick={onExpandAll} className={quietBtn}>
						Expand All
					</button>
					<button type="button" onClick={onCollapseAll} className={quietBtn}>
						Collapse All
					</button>
				</div>
			</div>

			{subtitle ? (
				<div className={`border-b px-3.5 py-2 text-[11px] ${isDark ? "border-white/[0.06] text-slate-400" : "border-slate-200 text-slate-600"}`}>
					{subtitle}
				</div>
			) : null}

			<div className="app-table-scroll">
				<table className={`w-full ${colMinWidth} border-collapse text-left`}>
					<thead>
						<tr
							className={`border-b text-[9px] font-semibold uppercase tracking-[0.12em] ${
								isDark ? "border-white/[0.08] bg-white/[0.025] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-600"
							}`}
						>
							<th scope="col" className="w-[34%] whitespace-nowrap px-3 py-2.5 font-medium">
								Menu Name
							</th>
							{actionCols.map((action) => (
								<th key={action.key} scope="col" className="whitespace-nowrap px-1.5 py-2.5 text-center font-medium">
									<span className="inline-flex flex-col items-center gap-0.5">
										<action.icon className="h-3 w-3" />
										<span>{action.label}</span>
									</span>
								</th>
							))}
							<th scope="col" className="w-[88px] whitespace-nowrap px-2 py-2.5 text-center font-medium">
								Actions
							</th>
						</tr>
					</thead>
					<tbody>
						{isLoading ? (
							<tr>
								<td colSpan={actionCols.length + 2} className={`px-3 py-10 text-center text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
									<span className="inline-flex items-center gap-2">
										<Loader2 className="h-4 w-4 animate-spin" /> Loading permissions...
									</span>
								</td>
							</tr>
						) : visibleRows.length === 0 ? (
							<tr>
								<td colSpan={actionCols.length + 2} className={`px-3 py-10 text-center text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
									{emptyLabel}
								</td>
							</tr>
						) : (
							visibleRows.map((row) => {
								const expanded = expandedIds.has(row.menuItemId);
								return (
									<tr
										key={row.menuItemId}
										className={`border-b text-[11px] ${
											isDark
												? "border-white/[0.055] text-slate-300 hover:bg-white/[0.025]"
												: "border-slate-200 text-slate-700 hover:bg-slate-50"
										}`}
									>
										<td className="px-3 py-1.5">
											<div className="flex min-h-[28px] items-center gap-1" style={{ paddingLeft: `${row.depth * 14}px` }}>
												{row.hasChildren ? (
													<button
														type="button"
														onClick={() => onToggleExpand(row.menuItemId)}
														aria-label={expanded ? `Collapse ${row.label}` : `Expand ${row.label}`}
														className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
															isDark
																? "border-white/[0.08] text-slate-300 hover:border-cyan-300/25 hover:text-cyan-100"
																: "border-slate-200 text-slate-600 hover:border-cyan-300 hover:text-cyan-700"
														}`}
													>
														{expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
													</button>
												) : (
													<span className="inline-block h-5 w-5 shrink-0" />
												)}
												<span className={`truncate font-medium ${isDark ? "text-white" : "text-slate-900"}`}>{row.label}</span>
											</div>
										</td>
										{actionCols.map((action) => {
											const enabled = Boolean(row.flags[action.key]);
											return (
												<td key={action.key} className="px-1.5 py-1.5 text-center align-middle">
													<button
														type="button"
														role="switch"
														aria-checked={enabled}
														aria-label={`${action.label} for ${row.label}`}
														onClick={() => onToggleFlag(row.menuItemId, action.key)}
														className={`relative mx-auto block h-4 w-[30px] rounded-full transition ${
															enabled
																? isDark
																	? "bg-cyan-400"
																	: "bg-cyan-600"
																: isDark
																	? "bg-slate-700"
																	: "bg-slate-300"
														}`}
													>
														<span
															className={`absolute top-[2px] h-3 w-3 rounded-full bg-white shadow transition-all ${
																enabled ? "left-[15px]" : "left-[2px]"
															}`}
														/>
													</button>
												</td>
											);
										})}
										<td className="px-2 py-1.5 align-middle">
											<div className="flex items-center justify-center gap-1">
												<button
													type="button"
													title="Save permission"
													aria-label={`Save permissions for ${row.label}`}
													disabled={!row.dirty || row.saving}
													onClick={() => onSaveRow(row.menuItemId)}
													className={`flex h-7 w-7 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${
														isDark
															? "border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-200 hover:bg-emerald-300/[0.16]"
															: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
													}`}
												>
													{row.saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
												</button>
												<button
													type="button"
													title="Reset permission"
													aria-label={`Reset permissions for ${row.label}`}
													disabled={(!row.dirty && !row.externalId) || row.saving}
													onClick={() => onResetRow(row.menuItemId)}
													className={`flex h-7 w-7 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-35 ${
														isDark
															? "border-rose-300/20 bg-rose-300/[0.08] text-rose-200 hover:bg-rose-300/[0.14]"
															: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
													}`}
												>
													<X className="h-3 w-3" />
												</button>
											</div>
										</td>
									</tr>
								);
							})
						)}
					</tbody>
				</table>
			</div>
		</section>
	);
}
