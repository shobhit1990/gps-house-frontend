export type ActionIconTone = "cyan" | "violet" | "rose" | "neutral";

/** Shared table Action column icon-button theme: edit=cyan, status=violet, delete=rose. */
export function actionIconButtonClass(isDark: boolean, tone: ActionIconTone): string {
	const tones = {
		neutral: isDark
			? "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-cyan-300/25 hover:text-cyan-100"
			: "border-slate-200 bg-white text-slate-600 hover:border-cyan-300 hover:text-cyan-700",
		cyan: isDark
			? "border-cyan-300/20 bg-cyan-300/[0.08] text-cyan-100 hover:bg-cyan-300/[0.14]"
			: "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100",
		violet: isDark
			? "border-violet-300/20 bg-violet-300/[0.08] text-violet-100 hover:bg-violet-300/[0.14]"
			: "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100",
		rose: isDark
			? "border-rose-300/20 bg-rose-300/[0.08] text-rose-200 hover:bg-rose-300/[0.14]"
			: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
	};

	return `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition disabled:opacity-50 ${tones[tone]}`;
}
