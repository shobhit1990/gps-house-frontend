import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { masterOptionValue, resolveMasterSelect } from "@/lib/masterRef";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ChevronDown, Eye, EyeOff, Loader2, X } from "lucide-react";
import { Status } from "@/enums/Status";
import type { Technician } from "@/interfaces/Technician";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import {
	digitsOnly,
	emailErrorMessage,
	isValidEmail,
	isValidPhone,
	PHONE_MAX_LENGTH,
	phoneErrorMessage,
} from "@/lib/formValidation";
import { useGetClientMasterQuery, useGetTimezonesQuery } from "@/store/services/api/Master";
import {
	useCreateTechnicianMutation,
	useLazyGetTechnicianByIdQuery,
	useUpdateTechnicianMutation,
} from "@/store/services/api/Technician";

export type TechnicianFormValues = {
	username: string;
	password: string;
	confirmPassword: string;
	company: string;
	timezone: string;
	client: string;
	name: string;
	email: string;
	phone: string;
	address: string;
	active: boolean;
};

type AddTechnicianListProps = {
	onClose: () => void;
	onSaved: () => void;
	/** When set, dialog opens in edit mode and saves via PUT `/technician/update/:externalId`. */
	technician?: Technician | null;
};

const usernamePattern = /^[A-Za-z0-9_.*@-]+$/;

const emptyValues = (): TechnicianFormValues => ({
	username: "",
	password: "",
	confirmPassword: "",
	company: "",
	timezone: "",
	client: "",
	name: "",
	email: "",
	phone: "",
	address: "",
	active: true,
});

const optional = (value: string) => value.trim() || undefined;

const refId = (value: unknown): string => {
	if (typeof value === "string" || typeof value === "number") return String(value);
	if (value && typeof value === "object") {
		const record = value as Record<string, unknown>;
		const id = record.externalId ?? record.id;
		if (typeof id === "string" || typeof id === "number") return String(id);
	}
	return "";
};

const valuesFromTechnician = (technician: Technician): TechnicianFormValues => ({
	username: technician.userName ?? "",
	password: "",
	confirmPassword: "",
	company: technician.companyName ?? "",
	timezone: technician.timezoneName || refId(technician.timezone),
	client: refId(technician.client),
	name: technician.name ?? "",
	email: technician.email ?? "",
	phone: digitsOnly(String(technician.phone ?? ""), PHONE_MAX_LENGTH),
	address: technician.address ?? "",
	active: technician.status !== Status.INACTIVE,
});

export function AddTechnicianList({ onClose, onSaved, technician }: AddTechnicianListProps) {
	const { theme } = useTheme();
	const isDark = theme !== "light";
	const isEditMode = Boolean(technician?.externalId);
	const titleId = useId();
	const [values, setValues] = useState<TechnicianFormValues>(() =>
		technician ? valuesFromTechnician(technician) : emptyValues(),
	);
	const [formError, setFormError] = useState("");
	const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors<keyof TechnicianFormValues>({
		username: ["userName", "username"],
		password: "password",
		confirmPassword: "confirmPassword",
		company: ["companyName", "company"],
		timezone: "timezone",
		client: "client",
		name: "name",
		email: "email",
		phone: "phone",
		address: "address",
	});
	const [showPassword, setShowPassword] = useState(false);
	const [showConfirmPassword, setShowConfirmPassword] = useState(false);
	const { data: timezones = [], isLoading: timezonesLoading } = useGetTimezonesQuery();
	const { data: clients = [], isLoading: clientsLoading } = useGetClientMasterQuery();
	const [loadTechnician, { isFetching: loadingTechnician }] = useLazyGetTechnicianByIdQuery();
	const [createTechnician, { isLoading: isCreating }] = useCreateTechnicianMutation();
	const [updateTechnician, { isLoading: isUpdating }] = useUpdateTechnicianMutation();
	const isSaving = isCreating || isUpdating;

	useEffect(() => {
		if (!technician?.externalId) {
			setValues(emptyValues());
			return;
		}

		let cancelled = false;
		setValues(valuesFromTechnician(technician));

		void loadTechnician(technician.externalId)
			.unwrap()
			.then((loaded) => {
				if (!cancelled) setValues(valuesFromTechnician(loaded));
			})
			.catch((error) => {
				console.error("Failed to load technician for edit.", error);
				if (!cancelled) {
					setFormError(apiErrorMessage(error, "Could not load technician details."));
				}
			});

		return () => {
			cancelled = true;
		};
	}, [technician, loadTechnician]);

	useEffect(() => {
		const resolved = resolveMasterSelect(
			values.timezone,
			timezones.map((timezone) => ({
				id: timezone.id,
				externalId: timezone.externalId,
				label: timezone.timezone ?? "",
			})),
		);
		if (!resolved || resolved === values.timezone) return;
		setValues((current) => (current.timezone === values.timezone ? { ...current, timezone: resolved } : current));
	}, [timezones, values.timezone]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	const inputClass = `h-9 w-full rounded-md border px-3 text-[12px] outline-none transition focus:ring-2 ${
		isDark
			? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/10 [color-scheme:dark]"
			: "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
	}`;
	const labelClass = `mb-1.5 block text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`;

	const update = <K extends keyof TechnicianFormValues>(key: K, value: TechnicianFormValues[K]) => {
		setValues((current) => ({ ...current, [key]: value }));
		setFormError("");
		clearFieldError(key);
	};

	const field = (label: string, control: ReactNode, required = false, optionalField = false, hint?: string, errorKey?: keyof TechnicianFormValues) => (
		<label className="block min-w-0">
			<span className={labelClass}>
				{label}
				{required && <span className="ml-0.5 text-rose-400">*</span>}
				{optionalField && <span className="ml-1 font-normal text-slate-500">(Optional)</span>}
			</span>
			{control}
			{errorKey ? <FieldError message={fieldErrors[errorKey]} isDark={isDark} /> : null}
			{hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
		</label>
	);

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		const passwordRequired = !isEditMode;
		const errors: Partial<Record<keyof TechnicianFormValues, string>> = {};
		if (!values.username.trim()) errors.username = "Username is required.";
		else if (!usernamePattern.test(values.username.trim())) {
			errors.username = "Username can only contain A-z, 0-9, _, -, ., *, and @.";
		}
		if (passwordRequired && !values.password) errors.password = "Password is required.";
		if (passwordRequired && !values.confirmPassword) errors.confirmPassword = "Confirm Password is required.";
		if (
			(values.password || values.confirmPassword) &&
			values.password !== values.confirmPassword &&
			!errors.confirmPassword
		) {
			errors.confirmPassword = "Password and Confirm Password must match.";
		}
		if (!values.company.trim()) errors.company = "Company Name is required.";
		if (!values.timezone) errors.timezone = "Timezone is required.";
		if (!values.client) errors.client = "Client is required.";
		if (!isValidEmail(values.email)) errors.email = emailErrorMessage;
		if (!isValidPhone(values.phone)) errors.phone = phoneErrorMessage;
		if (Object.keys(errors).length > 0) {
			setFieldErrors(errors);
			return;
		}
		setFormError("");
		clearFieldErrors();

		const phone = values.phone.trim();
		const body = {
			userName: values.username.trim(),
			companyName: values.company.trim(),
			name: optional(values.name),
			email: optional(values.email),
			phone: phone ? Number(phone) : undefined,
			address: optional(values.address),
			timezone: values.timezone,
			client: values.client,
			status: values.active ? Status.ACTIVE : Status.INACTIVE,
			reason: isEditMode ? "Technician updated" : "Technician created",
			...(values.password
				? {
						password: values.password,
						confirmPassword: values.confirmPassword,
					}
				: {}),
		};

		try {
			if (isEditMode && technician?.externalId) {
				await updateTechnician({ externalId: technician.externalId, body }).unwrap();
				toast.success(`${values.username.trim()} updated.`);
			} else {
				await createTechnician({
					...body,
					password: values.password,
					confirmPassword: values.confirmPassword,
				}).unwrap();
				toast.success(`${values.username.trim()} added.`);
			}
			onSaved();
		} catch (error) {
			console.error(`Failed to ${isEditMode ? "update" : "create"} technician.`, error);
			const general = applyApiError(error, `Could not ${isEditMode ? "update" : "save"} the technician. Please try again.`);
			if (general) setFormError(general);
		}
	};

	return (
		<div className="fixed inset-0 z-[800] flex items-center justify-center p-2 sm:p-4">
			<button type="button" aria-label="Close technician form" className="absolute inset-0 bg-[#020617]/75 backdrop-blur-[2px]" onClick={onClose} />
			<form
				onSubmit={submit}
				noValidate
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				className={`relative app-dialog-panel flex w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${
					isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"
				}`}
			>
				<header
					className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${
						isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"
					}`}
				>
					<div>
						<p
							className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${
								isDark ? "text-cyan-200/70" : "text-cyan-700"
							}`}
						>
							Fleet operations
						</p>
						<h2 id={titleId} className="text-[15px] font-semibold">
							{isEditMode ? "Edit Technician" : "Add Technician"}
						</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						aria-label="Close"
						className={`rounded-lg p-1.5 transition ${
							isDark
								? "text-slate-400 hover:bg-white/[0.06] hover:text-white"
								: "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
						}`}
					>
						<X className="h-5 w-5 stroke-[3]" />
					</button>
				</header>

				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
					{loadingTechnician ? (
						<p className={`mb-4 text-[12px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>Loading technician details…</p>
					) : null}
					{formError && (
						<p
							role="alert"
							className={`mb-5 rounded-lg border px-3 py-2 text-[12px] ${
								isDark
									? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200"
									: "border-rose-200 bg-rose-50 text-rose-700"
							}`}
						>
							{formError}
						</p>
					)}
					<div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
						{field(
							"Username",
							<input
								required
								value={values.username}
								placeholder="Username"
								onChange={(event) => update("username", event.target.value)}
								aria-invalid={Boolean(fieldErrors.username)}
								className={inputClass}
							/>,
							true,
							false,
							"Only contains [ A-z, 0-9, _, -, ., *, @ ]",
							"username",
						)}
						{field(
							"Password",
							<span className="relative block">
								<input
									required={!isEditMode}
									type={showPassword ? "text" : "password"}
									value={values.password}
									placeholder={isEditMode ? "Leave blank to keep current" : "Password"}
									onChange={(event) => update("password", event.target.value)}
									aria-invalid={Boolean(fieldErrors.password)}
									className={`${inputClass} pr-10`}
								/>
								<button
									type="button"
									onClick={() => setShowPassword((visible) => !visible)}
									aria-label={showPassword ? "Hide password" : "Show password"}
									className={`absolute inset-y-0 right-0 flex w-10 items-center justify-center ${isDark ? "text-slate-400 hover:text-cyan-100" : "text-slate-500 hover:text-cyan-700"}`}
								>
									{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
								</button>
							</span>,
							!isEditMode,
							isEditMode,
							undefined,
							"password",
						)}
						{field(
							"Confirm Password",
							<span className="relative block">
								<input
									required={!isEditMode || Boolean(values.password)}
									type={showConfirmPassword ? "text" : "password"}
									value={values.confirmPassword}
									placeholder="Confirm Password"
									onChange={(event) => update("confirmPassword", event.target.value)}
									aria-invalid={Boolean(fieldErrors.confirmPassword)}
									className={`${inputClass} pr-10`}
								/>
								<button
									type="button"
									onClick={() => setShowConfirmPassword((visible) => !visible)}
									aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
									className={`absolute inset-y-0 right-0 flex w-10 items-center justify-center ${isDark ? "text-slate-400 hover:text-cyan-100" : "text-slate-500 hover:text-cyan-700"}`}
								>
									{showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
								</button>
							</span>,
							!isEditMode,
							isEditMode,
							undefined,
							"confirmPassword",
						)}
						{field(
							"Company Name",
							<input
								required
								value={values.company}
								placeholder="Company Name"
								onChange={(event) => update("company", event.target.value)}
								aria-invalid={Boolean(fieldErrors.company)}
								className={inputClass}
							/>,
							true,
							false,
							undefined,
							"company",
						)}
						<label className="block min-w-0">
							<span className={labelClass}>
								Timezone <span className="text-rose-400">*</span>
							</span>
							<span className="relative block">
								<select
									required
									value={values.timezone}
									disabled={timezonesLoading}
									onChange={(event) => update("timezone", event.target.value)}
									aria-invalid={Boolean(fieldErrors.timezone)}
									className={`${inputClass} appearance-none pr-8`}
								>
									<option value="">{timezonesLoading ? "Loading timezones…" : "Select Timezone"}</option>
									{timezones.map((timezone) => {
										const id = masterOptionValue(timezone, timezone.timezone ?? "");
										if (!id) return null;
										return (
											<option key={id} value={id}>
												{timezone.timezone}
											</option>
										);
									})}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</span>
							<FieldError message={fieldErrors.timezone} isDark={isDark} />
						</label>
						<label className="block min-w-0">
							<span className={labelClass}>
								Client <span className="text-rose-400">*</span>
							</span>
							<span className="relative block">
								<select
									required
									value={values.client}
									disabled={clientsLoading}
									onChange={(event) => update("client", event.target.value)}
									aria-invalid={Boolean(fieldErrors.client)}
									className={`${inputClass} appearance-none pr-8`}
								>
									<option value="">{clientsLoading ? "Loading clients…" : "Select Client"}</option>
									{clients.map((client) => (
										<option key={client.id} value={client.id}>
											{client.name}
										</option>
									))}
								</select>
								<ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
							</span>
							<FieldError message={fieldErrors.client} isDark={isDark} />
						</label>
						{field(
							"Name",
							<input
								value={values.name}
								placeholder="Name"
								onChange={(event) => update("name", event.target.value)}
								aria-invalid={Boolean(fieldErrors.name)}
								className={inputClass}
							/>,
							false,
							true,
							undefined,
							"name",
						)}
						{field(
							"Email",
							<input
								type="email"
								value={values.email}
								placeholder="Email"
								onChange={(event) => update("email", event.target.value.trim())}
								aria-invalid={Boolean(fieldErrors.email)}
								className={inputClass}
							/>,
							false,
							true,
							undefined,
							"email",
						)}
						{field(
							"Phone",
							<input
								type="tel"
								inputMode="numeric"
								maxLength={PHONE_MAX_LENGTH}
								value={values.phone}
								placeholder="10 digit phone"
								onChange={(event) => update("phone", digitsOnly(event.target.value, PHONE_MAX_LENGTH))}
								aria-invalid={Boolean(fieldErrors.phone)}
								className={inputClass}
							/>,
							false,
							true,
							undefined,
							"phone",
						)}
						<label className="block min-w-0 sm:col-span-2">
							<span className={labelClass}>
								Address <span className="font-normal text-slate-500">(Optional)</span>
							</span>
							<input
								value={values.address}
								placeholder="Address"
								onChange={(event) => update("address", event.target.value)}
								aria-invalid={Boolean(fieldErrors.address)}
								className={inputClass}
							/>
							<FieldError message={fieldErrors.address} isDark={isDark} />
						</label>
					</div>
				</div>

				<footer
					className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${
						isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"
					}`}
				>
					<button
						type="button"
						onClick={() => {
							setValues(technician ? valuesFromTechnician(technician) : emptyValues());
							setFormError("");
							clearFieldErrors();
							setShowPassword(false);
							setShowConfirmPassword(false);
						}}
						className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${
							isDark
								? "border-violet-300/20 bg-violet-300/[0.10] text-violet-100 hover:bg-violet-300/[0.16]"
								: "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
						}`}
					>
						Reset
					</button>
					<button
						type="submit"
						disabled={isSaving || loadingTechnician}
						className={`flex h-9 items-center gap-2 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${
							isDark
								? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]"
								: "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
						}`}
					>
						{isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
						{isEditMode ? "Update" : "Save"}
					</button>
				</footer>
			</form>
		</div>
	);
}
