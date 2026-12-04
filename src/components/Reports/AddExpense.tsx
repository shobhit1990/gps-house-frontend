import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { ChevronDown, X } from "lucide-react";
import { nowDateTimeInput } from "@/components/Reports/expenseDate";
import { ExpenseFor, expenseForOptions } from "@/enums/ExpenseFor";
import type { MasterOption } from "@/interfaces/EntityMaster";
import {
	useGetClientMasterQuery,
	useGetExpenseTypeMasterQuery,
	useGetTransporterMasterQuery,
	useGetVehicleMasterQuery,
} from "@/store/services/api/Master";
import { useGetDriverDetailsQuery } from "@/store/services/api/DriverDetails";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors, type ApplyApiError } from "@/hooks/useFieldErrors";

export type ExpenseFormValues = {
	client: string;
	transporter: string;
	expenseFor: ExpenseFor | "";
	vehicle: string;
	driver: string;
	expenseName: string;
	expenseType: string;
	amount: string;
	expenseDate: string;
	odometer: string;
	engineHours: string;
	description: string;
	quantity: string;
	supplier: string;
	buyer: string;
};

type AddExpenseProps = {
	initial?: ExpenseFormValues | null;
	isSaving?: boolean;
	onClose: () => void;
	onSubmit: (values: ExpenseFormValues, applyApiError?: ApplyApiError) => Promise<void>;
};

const expenseFieldKeys: readonly (keyof ExpenseFormValues)[] = [
	"client",
	"transporter",
	"expenseFor",
	"vehicle",
	"driver",
	"expenseName",
	"expenseType",
	"amount",
	"expenseDate",
	"odometer",
	"engineHours",
	"description",
	"quantity",
	"supplier",
	"buyer",
];

const emptyValues = (): ExpenseFormValues => ({
	client: "",
	transporter: "",
	expenseFor: "",
	vehicle: "",
	driver: "",
	expenseName: "",
	expenseType: "",
	amount: "",
	expenseDate: nowDateTimeInput(),
	odometer: "",
	engineHours: "",
	description: "",
	quantity: "",
	supplier: "",
	buyer: "",
});

export function AddExpense({ initial, isSaving = false, onClose, onSubmit }: AddExpenseProps) {
	const { data: clientMaster = [] } = useGetClientMasterQuery();
	const { data: expenseTypeMaster = [] } = useGetExpenseTypeMasterQuery();
	const { data: allVehicles = [] } = useGetVehicleMasterQuery();
	const { data: driverDetails = [] } = useGetDriverDetailsQuery();
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const titleId = useId();
	const [values, setValues] = useState<ExpenseFormValues>(initial ?? emptyValues);
	const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } =
		useFieldErrors<keyof ExpenseFormValues>(expenseFieldKeys);
	const { data: transporterMaster = [] } = useGetTransporterMasterQuery(
		values.client ? { client: values.client } : undefined,
		{ skip: !values.client },
	);

	const canSelectExpenseFor = Boolean(values.client && values.transporter);
	const showVehicle = values.expenseFor === ExpenseFor.VEHICLE_WISE;
	const showDriver = values.expenseFor === ExpenseFor.DRIVER_WISE;

	const vehicleMaster = useMemo(
		() =>
			allVehicles.filter((item) => {
				const clientOk = !values.client || !item.clientId || item.clientId === values.client;
				const transporterOk = !values.transporter || item.transporterId === values.transporter;
				return clientOk && transporterOk;
			}),
		[allVehicles, values.client, values.transporter],
	);

	const driverOptions = useMemo<MasterOption[]>(
		() =>
			driverDetails
				.filter((driver) => {
					if (values.client && driver.client && driver.client !== values.client) return false;
					if (values.transporter && driver.transporter && driver.transporter !== values.transporter) return false;
					return true;
				})
				.map((driver) => ({
					id: driver.externalId,
					externalId: driver.externalId,
					name: `${driver.firstName} ${driver.lastName}`.trim() || driver.externalId,
				})),
		[driverDetails, values.client, values.transporter],
	);

	useEffect(() => {
		setValues(initial ?? emptyValues());
		clearFieldErrors();
	}, [initial, clearFieldErrors]);

	useEffect(() => {
		if (!values.transporter) return;
		if (transporterMaster.some((item) => item.id === values.transporter)) return;
		setValues((current) => ({ ...current, transporter: "", expenseFor: "", vehicle: "", driver: "" }));
	}, [transporterMaster, values.transporter]);

	useEffect(() => {
		if (!values.vehicle) return;
		if (vehicleMaster.some((item) => item.id === values.vehicle)) return;
		setValues((current) => ({ ...current, vehicle: "" }));
	}, [vehicleMaster, values.vehicle]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	const inputClass = `h-9 w-full rounded-md border px-3 text-[12px] outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;
	const labelClass = `mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;

	const update = <K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) => {
		setValues((current) => {
			const next = { ...current, [key]: value };
			if (key === "client") {
				next.transporter = "";
				next.expenseFor = "";
				next.vehicle = "";
				next.driver = "";
			}
			if (key === "transporter") {
				next.expenseFor = "";
				next.vehicle = "";
				next.driver = "";
			}
			if (key === "expenseFor") {
				next.vehicle = "";
				next.driver = "";
			}
			return next;
		});
		clearFieldError(key);
		if (key === "client") {
			clearFieldError("transporter");
			clearFieldError("expenseFor");
			clearFieldError("vehicle");
			clearFieldError("driver");
		}
		if (key === "transporter") {
			clearFieldError("expenseFor");
			clearFieldError("vehicle");
			clearFieldError("driver");
		}
		if (key === "expenseFor") {
			clearFieldError("vehicle");
			clearFieldError("driver");
		}
	};

	const field = (
		label: string,
		control: ReactNode,
		required = false,
		optional = false,
		errorKey?: keyof ExpenseFormValues,
	) => (
		<label className="block min-w-0">
			<span className={labelClass}>
				{label}
				{required && <span className="ml-0.5 text-rose-400">*</span>}
				{optional && <span className="ml-1 font-normal text-slate-500">(Optional)</span>}
			</span>
			{control}
			{errorKey ? <FieldError message={fieldErrors[errorKey]} isDark={isDark} /> : null}
		</label>
	);

	const select = (
		key: "client" | "transporter" | "expenseType" | "vehicle" | "driver",
		placeholder: string,
		options: MasterOption[],
		disabled = false,
	) => (
		<span className="relative block">
			<select
				required={!disabled}
				disabled={disabled}
				value={values[key]}
				onChange={(event) => update(key, event.target.value)}
				aria-invalid={Boolean(fieldErrors[key])}
				className={`${inputClass} appearance-none pr-8`}
			>
				<option value="">{placeholder}</option>
				{options.map((option) => (
					<option key={option.id} value={option.id}>{option.name}</option>
				))}
			</select>
			<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
		</span>
	);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const amount = Number(values.amount);
		const errors: Partial<Record<keyof ExpenseFormValues, string>> = {};
		if (!values.client) errors.client = "Client is required.";
		if (!values.transporter) errors.transporter = "Transporter is required.";
		if (!values.expenseType) errors.expenseType = "Expense Type is required.";
		if (!values.amount.trim()) errors.amount = "Amount is required.";
		if (!values.expenseDate) errors.expenseDate = "Expense Date is required.";
		// Expense For stays disabled until Client and Transporter are chosen, so those errors already block the save.
		if (!values.expenseFor && canSelectExpenseFor) errors.expenseFor = "Expense For is required.";
		if (values.expenseFor === ExpenseFor.VEHICLE_WISE && !values.vehicle) {
			errors.vehicle = "Select a vehicle for Vehicle Wise expense.";
		}
		if (values.expenseFor === ExpenseFor.DRIVER_WISE && !values.driver) {
			errors.driver = "Select a driver for Driver Wise expense.";
		}
		if (!errors.amount && (Number.isNaN(amount) || amount < 0)) {
			errors.amount = "Amount must be a number that is 0 or more.";
		}
		if (Object.keys(errors).length > 0) {
			setFieldErrors(errors);
			return;
		}
		clearFieldErrors();
		void onSubmit({ ...values, amount: String(amount) }, applyApiError);
	};

	return (
		<div className="fixed inset-0 z-[800] flex items-center justify-center p-4 sm:p-6">
			<button type="button" aria-label="Close expense form" className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]" onClick={onClose} />
			<form
				onSubmit={submit}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				className={`relative app-dialog-panel flex w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}
			>
				<header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
					<div>
						<p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Reports</p>
						<h2 id={titleId} className="text-[15px] font-semibold">{initial ? "Edit Expense" : "Add Expense"}</h2>
					</div>
					<button type="button" onClick={onClose} aria-label="Close" className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}>
						<X className="h-5 w-5 stroke-[3]" />
					</button>
				</header>

				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
					<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
						{field("Client", select("client", "Client", clientMaster), true, false, "client")}
						{field(
							"Transporter",
							select(
								"transporter",
								"Transporter",
								transporterMaster,
								!values.client,
							),
							true,
							false,
							"transporter",
						)}
						{field(
							"Expense For",
							<span className="relative block">
								<select
									required
									disabled={!canSelectExpenseFor}
									value={values.expenseFor}
									onChange={(event) => update("expenseFor", event.target.value as ExpenseFor | "")}
									aria-invalid={Boolean(fieldErrors.expenseFor)}
									className={`${inputClass} appearance-none pr-8`}
								>
									<option value="">Select</option>
									{expenseForOptions.map((option) => (
										<option key={option.value} value={option.value}>{option.label}</option>
									))}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</span>,
							true,
							false,
							"expenseFor",
						)}
						{showVehicle
							? field("Vehicle", select("vehicle", "Select Vehicle", vehicleMaster), true, false, "vehicle")
							: showDriver
								? field("Driver", select("driver", "Select Driver", driverOptions), true, false, "driver")
								: null}
						{field("Expense Name", <input value={values.expenseName} placeholder="Expense Name" onChange={(event) => update("expenseName", event.target.value)} aria-invalid={Boolean(fieldErrors.expenseName)} className={inputClass} />, false, true, "expenseName")}
						{field("Expense Type", select("expenseType", "Select Expense Type", expenseTypeMaster), true, false, "expenseType")}
						{field("Amount", <input required inputMode="decimal" value={values.amount} placeholder="Amount" onChange={(event) => update("amount", event.target.value.replace(/[^\d.]/g, ""))} aria-invalid={Boolean(fieldErrors.amount)} className={inputClass} />, true, false, "amount")}
						{field("Expense Date", <input required type="datetime-local" value={values.expenseDate} onChange={(event) => update("expenseDate", event.target.value)} aria-invalid={Boolean(fieldErrors.expenseDate)} className={inputClass} />, true, false, "expenseDate")}
						{field("Odometer", <input inputMode="decimal" value={values.odometer} placeholder="Odometer" onChange={(event) => update("odometer", event.target.value.replace(/[^\d.]/g, ""))} aria-invalid={Boolean(fieldErrors.odometer)} className={inputClass} />, false, true, "odometer")}
						{field("Engine Hours", <input inputMode="decimal" value={values.engineHours} placeholder="Engine Hours" onChange={(event) => update("engineHours", event.target.value.replace(/[^\d.]/g, ""))} aria-invalid={Boolean(fieldErrors.engineHours)} className={inputClass} />, false, true, "engineHours")}
						{field("Description", <input value={values.description} placeholder="Description" onChange={(event) => update("description", event.target.value)} aria-invalid={Boolean(fieldErrors.description)} className={inputClass} />, false, true, "description")}
						{field("Quantity", <input inputMode="decimal" value={values.quantity} placeholder="Quantity" onChange={(event) => update("quantity", event.target.value.replace(/[^\d.]/g, ""))} aria-invalid={Boolean(fieldErrors.quantity)} className={inputClass} />, false, true, "quantity")}
						{field("Supplier", <input value={values.supplier} placeholder="Supplier" onChange={(event) => update("supplier", event.target.value)} aria-invalid={Boolean(fieldErrors.supplier)} className={inputClass} />, false, true, "supplier")}
						{field("Buyer", <input value={values.buyer} placeholder="Buyer" onChange={(event) => update("buyer", event.target.value)} aria-invalid={Boolean(fieldErrors.buyer)} className={inputClass} />, false, true, "buyer")}
					</div>
				</div>

				<footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
					<button type="button" onClick={() => { setValues(initial ?? emptyValues()); clearFieldErrors(); }} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]" : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
						Reset
					</button>
					<button type="submit" disabled={isSaving} className={`h-9 rounded-lg border px-4 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"}`}>
						{isSaving ? "Saving..." : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
