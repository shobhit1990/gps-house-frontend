import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { buildTransporterPayload } from "@/components/VehicleForm/vehiclePayloads";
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
import type { MasterOption } from "@/interfaces/EntityMaster";
import type { Transporter } from "@/interfaces/Transporter";
import { masterOptionValue, resolveMasterSelect } from "@/lib/masterRef";
import { useGetClientMasterQuery, useGetLanguagesQuery, useGetTimezonesQuery } from "@/store/services/api/Master";
import {
    useCreateTransporterMutation,
    useLazyGetTransporterByIdQuery,
    useUpdateTransporterMutation,
} from "@/store/services/api/Transporter";
import { CalendarDays, Eye, EyeOff, Info, Loader2, Search, X } from "lucide-react";

const fallbackTimezones = ["(GMT+5:30) Asia/Calcutta", "(GMT+0:00) UTC", "(GMT-5:00) America/New_York"];
const fallbackLanguages = ["English", "Hindi"];
const inactiveTimes = ["6", "12", "24", "48", "72"];
const tabs = ["Add Transporter", "Access Management", "Billing Detail"] as const;
type TransporterTab = (typeof tabs)[number];

const transporterRoles = [
    "Basic reports",
    "Geofence Access Full",
    "Geofence reports",
    "Schedule Parking",
    "Sim Tracking",
    "Tickets",
    "User Change Password",
    "Vehicle Lock",
    "Users & group access",
    "Analytics dashboard Access",
    "No Dashboard Access",
    "History No Access",
    "Live_Trip_Dashboard_Only",
    "No Driver Access",
    "No History Access",
    "No Notification Access",
    "No Parking Access",
    "No Service Reminder Access",
    "No Setting Access",
    "No Share Access",
];

const defaultRolePermissions: Record<string, boolean> = {
    "Basic reports": true,
    Tickets: true,
    "User Change Password": true,
    "Vehicle Lock": true,
    "Users & group access": true,
    "Analytics dashboard Access": true,
};

const usernamePattern = /^[A-Za-z0-9_\-*@]+$/;

type FormState = {
    userName: string;
    password: string;
    confirmPassword: string;
    companyName: string;
    client: string;
    timezone: string;
    inactiveTime: string;
    language: string;
    name: string;
    email: string;
    phone: string;
    address: string;
    subscriptionStartDate: string;
    subscriptionDueDate: string;
    subscriptionExtendDate: string;
    subscriptionExpiryCount: string;
    maxPoiRadius: string;
    minAddressDistance: string;
    dataRestriction: string;
    active: string;
    reason: string;
    overwriteSubscription: string;
    inactiveAfterExpiry: string;
    billingCompanyName: string;
    gstNumber: string;
    billingEmail: string;
    billingPhone: string;
    website: string;
    billingAddress: string;
    paymentMode: string;
};

type BillingFieldKey =
    | "billingCompanyName"
    | "gstNumber"
    | "billingEmail"
    | "billingPhone"
    | "website"
    | "billingAddress"
    | "paymentMode";
type TransporterFieldKey = Exclude<keyof FormState, BillingFieldKey>;

function localDate(yearsAhead = 0) {
    const date = new Date();
    date.setFullYear(date.getFullYear() + yearsAhead);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

function createEmptyForm(): FormState {
    return {
        userName: "",
        password: "",
        confirmPassword: "",
        companyName: "",
        client: "",
        timezone: "",
        inactiveTime: "",
        language: "",
        name: "",
        email: "",
        phone: "",
        address: "",
        subscriptionStartDate: localDate(),
        subscriptionDueDate: localDate(1),
        subscriptionExtendDate: localDate(1),
        subscriptionExpiryCount: "10",
        maxPoiRadius: "",
        minAddressDistance: "",
        dataRestriction: "",
        active: "true",
        reason: "",
        overwriteSubscription: "false",
        inactiveAfterExpiry: "false",
        billingCompanyName: "",
        gstNumber: "",
        billingEmail: "",
        billingPhone: "",
        billingAddress: "",
        website: "",
        paymentMode: "",
    };
}

const toDateInputValue = (value?: string) => value?.slice(0, 10) ?? "";

/** Pull raw client ref from API (id, externalId, username, or name). */
const clientRefRaw = (client: unknown): string => {
    if (typeof client === "string" || typeof client === "number") return String(client).trim();
    if (client && typeof client === "object") {
        const record = client as Record<string, unknown>;
        for (const key of ["externalId", "id", "userName", "username", "name"] as const) {
            const value = record[key];
            if (typeof value === "string" || typeof value === "number") {
                const text = String(value).trim();
                if (text) return text;
            }
        }
    }
    return "";
};

/**
 * Map transporter.client onto master dropdown `id`.
 * API often returns username/name (or a nested object) instead of the master UUID.
 */
const resolveClientMasterId = (client: unknown, clients: MasterOption[]): string => {
    const raw = clientRefRaw(client);
    if (!raw) return "";
    if (!clients.length) return raw;
    const key = raw.toLowerCase();
    const match = clients.find(
        (option) =>
            option.id === raw ||
            String(option.externalId ?? "") === raw ||
            option.name === raw ||
            (option.aliases ?? []).includes(key),
    );
    return match?.id ?? raw;
};

const transporterToFormState = (
    transporter: Transporter,
    timezone: string,
    language: string,
    clients: MasterOption[] = [],
): FormState => {
    const phone = transporter.phone != null ? digitsOnly(String(transporter.phone), PHONE_MAX_LENGTH) : "";
    const extra = transporter as Transporter & {
        website?: string | null;
        gstNumber?: string | null;
        billingCompanyName?: string | null;
        billingEmail?: string | null;
        billingPhone?: string | null;
        billingAddress?: string | null;
    };
    return {
        ...createEmptyForm(),
        userName: transporter.userName ?? "",
        password: "",
        confirmPassword: "",
        companyName: transporter.companyName ?? "",
        client: resolveClientMasterId(transporter.client, clients),
        timezone: transporter.timezone || timezone,
        inactiveTime: transporter.inactiveTime != null ? String(transporter.inactiveTime) : "",
        language: transporter.language || language,
        name: transporter.name ?? "",
        email: transporter.email ?? "",
        phone,
        address: transporter.address ?? "",
        subscriptionStartDate: toDateInputValue(transporter.subscriptionStartDate) || localDate(),
        subscriptionDueDate: toDateInputValue(transporter.subscriptionDueDate) || localDate(1),
        subscriptionExtendDate: toDateInputValue(transporter.subscriptionExtendDate) || localDate(1),
        subscriptionExpiryCount: String(transporter.subscriptionExpiryCount ?? "10"),
        maxPoiRadius: transporter.maximumRadiusForNearestPOI ?? "",
        minAddressDistance: transporter.minimumDistanceForAddress ?? "",
        dataRestriction: transporter.dataRestriction === "disabled" ? "" : String(transporter.dataRestriction ?? ""),
        active: String(transporter.active ?? true),
        reason: transporter.reason ?? "",
        overwriteSubscription: String(transporter.overwriteSubscription ?? false),
        inactiveAfterExpiry: String(transporter.inactiveAfterExpiry ?? false),
        billingCompanyName: extra.billingCompanyName ?? transporter.companyName ?? "",
        billingEmail: extra.billingEmail ?? transporter.email ?? "",
        billingPhone: extra.billingPhone != null
            ? digitsOnly(String(extra.billingPhone), PHONE_MAX_LENGTH)
            : phone,
        billingAddress: extra.billingAddress ?? transporter.address ?? "",
        website: extra.website ?? "",
        gstNumber: extra.gstNumber ?? "",
    };
};

function FieldLabel({
    label,
    required,
    optional,
    info,
    isDark,
}: {
    label: string;
    required?: boolean;
    optional?: boolean;
    info?: string;
    isDark: boolean;
}) {
    return (
        <span className={`mb-1.5 flex items-center justify-between gap-2 text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
            <span>
                {label}
                {required ? <span className="text-rose-400"> *</span> : null}
                {optional ? <span className={`font-normal ${isDark ? "text-slate-500" : "text-slate-500"}`}> (Optional)</span> : null}
            </span>
            {info ? <span title={info} className="inline-flex"><Info aria-label={info} className={`h-3.5 w-3.5 shrink-0 ${isDark ? "text-slate-500" : "text-slate-400"}`} /></span> : null}
        </span>
    );
}

export function AddTransporterDialog({
    isDark,
    onClose,
    onSave,
    transporterId,
}: {
    isDark: boolean;
    onClose: () => void;
    /** Called after transporter setup finishes. Receives the created/updated transporter id when available. */
    onSave: (externalId?: string) => void;
    /** When set, dialog opens in edit mode and loads `/transporter/getById/:id`. */
    transporterId?: string;
}) {
    const isEditMode = Boolean(transporterId);
    const [createTransporter, { isLoading: creatingTransporter }] = useCreateTransporterMutation();
    const [updateTransporter, { isLoading: updatingTransporter }] = useUpdateTransporterMutation();
    const [loadTransporter, { isFetching: loadingTransporter }] = useLazyGetTransporterByIdQuery();
    const isSaving = creatingTransporter || updatingTransporter;
    const { data: languages = [], isLoading: languagesLoading } = useGetLanguagesQuery();
    const { data: timezones = [], isLoading: timezonesLoading } = useGetTimezonesQuery();
    const { data: clients = [], isLoading: clientsLoading } = useGetClientMasterQuery();
    const languageOptions = useMemo(
        () =>
            languages.length > 0
                ? languages.map((item) => ({
                    value: masterOptionValue(item, item.language),
                    label: item.language,
                }))
                : fallbackLanguages.map((language) => ({ value: language, label: language })),
        [languages],
    );
    const timezoneOptions = useMemo(
        () =>
            timezones.length > 0
                ? timezones
                    .filter((item) => item.timezone)
                    .map((item) => ({
                        value: masterOptionValue(item, item.timezone ?? ""),
                        label: item.timezone ?? "",
                    }))
                : fallbackTimezones.map((timezone) => ({ value: timezone, label: timezone })),
        [timezones],
    );
    const resolveLanguageValue = (value?: unknown) =>
        resolveMasterSelect(
            value,
            languages.map((item) => ({ id: item.id, externalId: item.externalId, label: item.language })),
        ) || (typeof value === "string" ? value : "");
    const resolveTimezoneValue = (value?: unknown) =>
        resolveMasterSelect(
            value,
            timezones.map((item) => ({ id: item.id, externalId: item.externalId, label: item.timezone ?? "" })),
        ) || (typeof value === "string" ? value : "");
    const [activeTab, setActiveTab] = useState<TransporterTab>("Add Transporter");
    // Access Management stays unlocked so the tab is never disabled by step validation.
    const [maxUnlockedTabIndex, setMaxUnlockedTabIndex] = useState(isEditMode ? tabs.length - 1 : 1);
    const [savedTransporterId, setSavedTransporterId] = useState(transporterId ?? "");
    const [formError, setFormError] = useState("");
    const { fieldErrors, setFieldErrors, clearFieldError, clearFieldErrors, applyApiError } = useFieldErrors<TransporterFieldKey>({
        userName: ["userName", "username"],
        password: "password",
        confirmPassword: "confirmPassword",
        companyName: "companyName",
        client: "client",
        timezone: "timezone",
        inactiveTime: "inactiveTime",
        language: "language",
        name: "name",
        email: "email",
        phone: "phone",
        address: "address",
        subscriptionStartDate: "subscriptionStartDate",
        subscriptionDueDate: "subscriptionDueDate",
        subscriptionExtendDate: "subscriptionExtendDate",
        subscriptionExpiryCount: "subscriptionExpiryCount",
        maxPoiRadius: ["maximumRadiusForNearestPOI", "maxPoiRadius"],
        minAddressDistance: ["minimumDistanceForAddress", "minAddressDistance"],
        dataRestriction: "dataRestriction",
        active: "active",
        reason: "reason",
        overwriteSubscription: "overwriteSubscription",
        inactiveAfterExpiry: "inactiveAfterExpiry",
    });
    // Billing tab saves email / phone / address through the same endpoint, so it keeps its own error set.
    const {
        fieldErrors: billingErrors,
        setFieldErrors: setBillingErrors,
        clearFieldError: clearBillingError,
        clearFieldErrors: clearBillingErrors,
        applyApiError: applyBillingApiError,
    } = useFieldErrors<BillingFieldKey>({
        billingCompanyName: "billingCompanyName",
        gstNumber: "gstNumber",
        billingEmail: ["billingEmail", "email"],
        billingPhone: ["billingPhone", "phone"],
        website: "website",
        billingAddress: ["billingAddress", "address"],
        paymentMode: "paymentMode",
    });
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [pendingSetting, setPendingSetting] = useState<"overwriteSubscription" | "inactiveAfterExpiry" | null>(null);
    const [roleSearch, setRoleSearch] = useState("");
    const [rolePermissions, setRolePermissions] = useState<Record<string, boolean>>(() =>
        Object.fromEntries(transporterRoles.map((role) => [role, defaultRolePermissions[role] ?? false])),
    );
    const [values, setValues] = useState<FormState>(() => createEmptyForm());

    useEffect(() => {
        setValues((current) => ({
            ...current,
            timezone: resolveTimezoneValue(current.timezone) || current.timezone,
            language: resolveLanguageValue(current.language) || current.language,
            client: current.client ? resolveClientMasterId(current.client, clients) : "",
        }));
    }, [languages, timezones, clients]);

    useEffect(() => {
        if (!transporterId) return;
        let cancelled = false;
        const load = async () => {
            try {
                const transporter = await loadTransporter(transporterId).unwrap();
                if (cancelled) return;
                const nextTimezone = resolveTimezoneValue(transporter.timezone);
                const nextLanguage = resolveLanguageValue(transporter.language);
                setValues({
                    ...transporterToFormState(transporter, nextTimezone, nextLanguage, clients),
                    timezone: nextTimezone,
                    language: nextLanguage,
                });
                setSavedTransporterId(transporter.externalId || transporterId);
                setMaxUnlockedTabIndex(tabs.length - 1);
                const roles = Array.isArray((transporter as Transporter & { roles?: string[] }).roles)
                    ? (transporter as Transporter & { roles?: string[] }).roles!
                    : [];
                if (roles.length > 0) {
                    setRolePermissions(
                        Object.fromEntries(transporterRoles.map((role) => [role, roles.includes(role)])),
                    );
                }
            } catch (error) {
                console.error("Failed to load transporter.", error);
                if (!cancelled) {
                    setFormError(apiErrorMessage(error, "Could not load transporter details."));
                }
            }
        };
        void load();
        return () => {
            cancelled = true;
        };
    }, [transporterId, loadTransporter, languageOptions, timezoneOptions, clients]);

    const inputClass = `h-[37px] w-full rounded-lg border px-3 text-[12px] outline-none transition focus:ring-2 ${
        isDark
            ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/[0.08] [color-scheme:dark]"
            : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100 [color-scheme:light]"
    }`;
    const filteredRoles = transporterRoles.filter((role) => role.toLowerCase().includes(roleSearch.trim().toLowerCase()));

    const update = (name: keyof FormState, value: string) => {
        setValues((current) => ({ ...current, [name]: value }));
        setFormError("");
        clearFieldError(name as TransporterFieldKey);
        clearBillingError(name as BillingFieldKey);
    };

    const unlockAndGoToTab = (tab: TransporterTab) => {
        const nextIndex = tabs.indexOf(tab);
        if (nextIndex < 0) return;
        setMaxUnlockedTabIndex((current) => Math.max(current, nextIndex));
        setActiveTab(tab);
        setFormError("");
        clearFieldErrors();
        clearBillingErrors();
    };

    const selectTab = (tab: TransporterTab) => {
        const nextIndex = tabs.indexOf(tab);
        if (nextIndex > maxUnlockedTabIndex) {
            toast.info("Save the current tab before moving to the next one.");
            return;
        }
        setActiveTab(tab);
        setFormError("");
        clearFieldErrors();
        clearBillingErrors();
    };

    const resetForm = () => {
        if (activeTab === "Access Management") {
            setRoleSearch("");
            setRolePermissions(Object.fromEntries(transporterRoles.map((role) => [role, defaultRolePermissions[role] ?? false])));
            return;
        }
        if (activeTab === "Billing Detail") {
            setValues((current) => ({
                ...current,
                billingCompanyName: "",
                gstNumber: "",
                billingEmail: "",
                billingPhone: "",
                billingAddress: "",
                website: "",
                paymentMode: "",
            }));
            setFormError("");
            clearBillingErrors();
            return;
        }
        setValues(createEmptyForm());
        setShowPassword(false);
        setShowConfirmPassword(false);
        setFormError("");
        clearFieldErrors();
    };

    const save = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");

        if (activeTab === "Add Transporter") {
            const passwordRequired = !isEditMode;
            const errors: Partial<Record<TransporterFieldKey, string>> = {};
            if (!values.userName.trim()) errors.userName = "Username is required.";
            else if (!usernamePattern.test(values.userName.trim())) {
                errors.userName = "Username can only contain A-z, 0-9, _, -, *, @.";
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
            if (!values.companyName.trim()) errors.companyName = "Company Name is required.";
            if (!values.client) errors.client = "Client is required.";
            if (!values.timezone) errors.timezone = "Timezone is required.";
            if (!values.inactiveTime) errors.inactiveTime = "Inactive Time is required.";
            if (!values.language) errors.language = "Language is required.";
            if (!values.subscriptionStartDate) errors.subscriptionStartDate = "Subscription Start Date is required.";
            if (!values.subscriptionDueDate) errors.subscriptionDueDate = "Subscription Due Date is required.";
            if (!isValidEmail(values.email)) errors.email = emailErrorMessage;
            if (!isValidPhone(values.phone)) errors.phone = phoneErrorMessage;
            if (Object.keys(errors).length > 0) {
                setFieldErrors(errors);
                return;
            }
            clearFieldErrors();
            try {
                const payload = buildTransporterPayload(values, [], false);
                if (isEditMode && savedTransporterId) {
                    const { password, confirmPassword, ...rest } = payload;
                    const body = values.password ? payload : rest;
                    await updateTransporter({ externalId: savedTransporterId, body }).unwrap();
                    toast.success("Transporter updated.");
                    unlockAndGoToTab("Access Management");
                } else {
                    const saved = await createTransporter(payload).unwrap();
                    const nextId = String(saved?.externalId || saved?.id || "").trim();
                    if (!nextId) {
                        setFormError("Transporter was created, but the server did not return an id. Refresh the list and edit it to continue.");
                        return;
                    }
                    setSavedTransporterId(nextId);
                    unlockAndGoToTab("Access Management");
                    toast.success("Transporter saved. Set access roles and save to continue.");
                }
            } catch (error) {
                console.error(`Failed to ${isEditMode ? "update" : "create"} transporter.`, error);
                const general = applyApiError(error, `Could not ${isEditMode ? "update" : "save"} the transporter. Please try again.`);
                if (general) setFormError(general);
            }
            return;
        }

        if (!savedTransporterId) {
            setFormError("Save the transporter details before saving access or billing information.");
            return;
        }

        if (activeTab === "Access Management") {
            try {
                await updateTransporter({
                    externalId: savedTransporterId,
                    body: { roles: transporterRoles.filter((role) => rolePermissions[role]) },
                }).unwrap();
                unlockAndGoToTab("Billing Detail");
                toast.success("Transporter access roles saved.");
            } catch (error) {
                console.error("Failed to update transporter access roles.", error);
                setFormError(apiErrorMessage(error, "Could not save transporter access roles. Please try again."));
            }
            return;
        }

        if (activeTab === "Billing Detail") {
            const errors: Partial<Record<BillingFieldKey, string>> = {};
            if (!values.billingCompanyName.trim()) errors.billingCompanyName = "Company Name is required.";
            if (!values.billingAddress.trim()) errors.billingAddress = "Address is required.";
            if (!isValidEmail(values.billingEmail)) errors.billingEmail = emailErrorMessage;
            if (!isValidPhone(values.billingPhone)) errors.billingPhone = phoneErrorMessage;
            if (Object.keys(errors).length > 0) {
                setBillingErrors(errors);
                return;
            }
            clearBillingErrors();
            try {
                const billingEmail = values.billingEmail.trim();
                const billingPhone = values.billingPhone.trim();
                const billingAddress = values.billingAddress.trim();
                await updateTransporter({
                    externalId: savedTransporterId,
                    body: {
                        roles: transporterRoles.filter((role) => rolePermissions[role]),
                        ...(billingEmail ? { email: billingEmail } : {}),
                        ...(billingPhone ? { phone: billingPhone } : {}),
                        ...(billingAddress ? { address: billingAddress } : {}),
                    },
                }).unwrap();
                toast.success("Billing details saved.");
                onSave(savedTransporterId || undefined);
                onClose();
            } catch (error) {
                console.error("Failed to update transporter billing details.", error);
                const general = applyBillingApiError(error, "Could not save billing details. Please try again.");
                if (general) setFormError(general);
            }
            return;
        }
    };

    const control = (node: ReactNode, hint?: string, error?: string) => (
        <label className="block min-w-0">
            {node}
            <FieldError message={error} isDark={isDark} />
            {hint ? <span className={`mt-1 block text-[11px] font-normal ${isDark ? "text-slate-500" : "text-slate-500"}`}>{hint}</span> : null}
        </label>
    );

    return (
        <div
            className={`fixed inset-0 z-[860] flex items-center justify-center p-2 backdrop-blur-sm sm:p-4 ${isDark ? "bg-[#020718]/80" : "bg-slate-900/50"}`}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            onKeyDown={(event) => {
                if (event.key === "Escape") onClose();
            }}
        >
            <form
                onSubmit={save}
                noValidate
                role="dialog"
                aria-modal="true"
                aria-labelledby="transporter-add-title"
                className={`app-dialog-panel flex w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}
            >
                <header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
                    <h2 id="transporter-add-title" className="text-[15px] font-semibold">
                        {isEditMode ? "Edit Transporter" : "Transporter Add"}
                    </h2>
                    <button type="button" onClick={onClose} aria-label="Close dialog" className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}>
                        <X className="h-5 w-5" />
                    </button>
                </header>

                {loadingTransporter ? (
                    <div className={`flex items-center gap-2 border-b px-5 py-2.5 text-[12px] ${isDark ? "border-white/[0.08] bg-cyan-300/[0.06] text-cyan-100" : "border-slate-200 bg-cyan-50 text-cyan-800"}`}>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Loading transporter details...
                    </div>
                ) : null}

                <div className={`grid shrink-0 grid-cols-3 border-b text-center text-[12px] ${isDark ? "border-white/[0.08]" : "border-slate-200"}`}>
                    {tabs.map((tab, index) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => selectTab(tab)}
                            disabled={index > maxUnlockedTabIndex}
                            aria-current={activeTab === tab ? "page" : undefined}
                            className={`min-h-10 px-2 transition disabled:cursor-not-allowed disabled:opacity-45 ${
                                activeTab === tab
                                    ? isDark
                                        ? "bg-cyan-300/[0.12] font-semibold text-cyan-50"
                                        : "bg-cyan-50 font-semibold text-cyan-800"
                                    : isDark
                                        ? "font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                                        : "font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            {isEditMode && tab === "Add Transporter" ? "Transporter" : tab}
                        </button>
                    ))}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                    {formError ? (
                        <p role="alert" className={`mb-4 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                            {formError}
                        </p>
                    ) : null}

                    {activeTab === "Add Transporter" ? (
                        <>
                            <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
                                {control(
                                    <>
                                        <FieldLabel label="Username" required isDark={isDark} />
                                        <input value={values.userName} onChange={(event) => update("userName", event.target.value)} placeholder="" aria-invalid={Boolean(fieldErrors.userName)} className={inputClass} />
                                    </>,
                                    "Only contains [ A-z, 0-9, _, -, *, @ ]",
                                    fieldErrors.userName,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Password" required={!isEditMode} optional={isEditMode} isDark={isDark} />
                                        <span className="relative block">
                                            <input type={showPassword ? "text" : "password"} value={values.password} onChange={(event) => update("password", event.target.value)} placeholder={isEditMode ? "Leave blank to keep current" : ""} aria-invalid={Boolean(fieldErrors.password)} className={`${inputClass} pr-11`} />
                                            <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} className={`absolute inset-y-0 right-0 flex w-10 items-center justify-center ${isDark ? "text-slate-400 hover:text-cyan-100" : "text-slate-500 hover:text-cyan-700"}`}>
                                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                            </button>
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.password,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Confirm Password" required={!isEditMode} optional={isEditMode} isDark={isDark} />
                                        <span className="relative block">
                                            <input type={showConfirmPassword ? "text" : "password"} value={values.confirmPassword} onChange={(event) => update("confirmPassword", event.target.value)} placeholder={isEditMode ? "Leave blank to keep current" : ""} aria-invalid={Boolean(fieldErrors.confirmPassword)} className={`${inputClass} pr-11`} />
                                            <button type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"} className={`absolute inset-y-0 right-0 flex w-10 items-center justify-center ${isDark ? "text-slate-400 hover:text-cyan-100" : "text-slate-500 hover:text-cyan-700"}`}>
                                                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                            </button>
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.confirmPassword,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Company Name" required isDark={isDark} />
                                        <input value={values.companyName} onChange={(event) => update("companyName", event.target.value)} placeholder="" aria-invalid={Boolean(fieldErrors.companyName)} className={inputClass} />
                                    </>,
                                    undefined,
                                    fieldErrors.companyName,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Client" required isDark={isDark} />
                                        <span className="relative block">
                                            <select value={values.client} disabled={clientsLoading} onChange={(event) => update("client", event.target.value)} aria-invalid={Boolean(fieldErrors.client)} className={`${inputClass} appearance-none pr-9`}>
                                                <option value="">{clientsLoading ? "Loading clients…" : "Select Client"}</option>
                                                {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
                                            </select>
                                            <span className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${isDark ? "text-slate-500" : "text-slate-400"}`}>⌄</span>
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.client,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Timezone" required isDark={isDark} />
                                        <span className="relative block">
                                            <select value={values.timezone} disabled={timezonesLoading} onChange={(event) => update("timezone", event.target.value)} aria-invalid={Boolean(fieldErrors.timezone)} className={`${inputClass} appearance-none pr-9`}>
                                                <option value="">{timezonesLoading ? "Loading timezones…" : "Select Timezone"}</option>
                                                {timezoneOptions.map((timezone) => (
                                                    <option key={timezone.value} value={timezone.value}>
                                                        {timezone.label}
                                                    </option>
                                                ))}
                                            </select>
                                            <span className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${isDark ? "text-slate-500" : "text-slate-400"}`}>⌄</span>
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.timezone,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Inactive Time" required isDark={isDark} />
                                        <span className="relative block">
                                            <select value={values.inactiveTime} onChange={(event) => update("inactiveTime", event.target.value)} aria-invalid={Boolean(fieldErrors.inactiveTime)} className={`${inputClass} appearance-none pr-9`}>
                                                <option value="">Select Inactive Time</option>
                                                {inactiveTimes.map((hours) => <option key={hours} value={hours}>{hours}</option>)}
                                            </select>
                                            <span className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${isDark ? "text-slate-500" : "text-slate-400"}`}>⌄</span>
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.inactiveTime,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Language" required isDark={isDark} />
                                        <span className="relative block">
                                            <select value={values.language} disabled={languagesLoading} onChange={(event) => update("language", event.target.value)} aria-invalid={Boolean(fieldErrors.language)} className={`${inputClass} appearance-none pr-9`}>
                                                <option value="">{languagesLoading ? "Loading languages…" : "Select Language"}</option>
                                                {languageOptions.map((language) => (
                                                    <option key={language.value} value={language.value}>
                                                        {language.label}
                                                    </option>
                                                ))}
                                            </select>
                                            <span className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${isDark ? "text-slate-500" : "text-slate-400"}`}>⌄</span>
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.language,
                                )}
                                {control(<><FieldLabel label="Name" optional isDark={isDark} /><input value={values.name} onChange={(event) => update("name", event.target.value)} placeholder="" aria-invalid={Boolean(fieldErrors.name)} className={inputClass} /></>, undefined, fieldErrors.name)}
                                {control(<><FieldLabel label="Email" optional isDark={isDark} /><input type="email" value={values.email} onChange={(event) => update("email", event.target.value.trim())} placeholder="Email" aria-invalid={Boolean(fieldErrors.email)} className={inputClass} /></>, undefined, fieldErrors.email)}
                                {control(<><FieldLabel label="Phone" optional isDark={isDark} /><input type="tel" inputMode="numeric" maxLength={PHONE_MAX_LENGTH} value={values.phone} onChange={(event) => update("phone", digitsOnly(event.target.value, PHONE_MAX_LENGTH))} placeholder="10 digit phone" aria-invalid={Boolean(fieldErrors.phone)} className={inputClass} /></>, "Must be exactly 10 digits", fieldErrors.phone)}
                                {control(<><FieldLabel label="Address" optional isDark={isDark} /><input value={values.address} onChange={(event) => update("address", event.target.value)} placeholder="" aria-invalid={Boolean(fieldErrors.address)} className={inputClass} /></>, undefined, fieldErrors.address)}
                                {control(
                                    <>
                                        <FieldLabel label="Subscription Start Date" required isDark={isDark} />
                                        <span className="relative block">
                                            <input type="date" value={values.subscriptionStartDate} onChange={(event) => update("subscriptionStartDate", event.target.value)} aria-invalid={Boolean(fieldErrors.subscriptionStartDate)} className={`${inputClass} pr-9 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-2 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`} />
                                            <CalendarDays className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-slate-500" : "text-slate-400"}`} />
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.subscriptionStartDate,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Subscription Due Date" required isDark={isDark} />
                                        <span className="relative block">
                                            <input type="date" value={values.subscriptionDueDate} onChange={(event) => update("subscriptionDueDate", event.target.value)} aria-invalid={Boolean(fieldErrors.subscriptionDueDate)} className={`${inputClass} pr-9 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-2 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`} />
                                            <CalendarDays className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-slate-500" : "text-slate-400"}`} />
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.subscriptionDueDate,
                                )}
                                {control(
                                    <>
                                        <FieldLabel label="Subscription Extend Date" optional isDark={isDark} />
                                        <span className="relative block">
                                            <input type="date" value={values.subscriptionExtendDate} onChange={(event) => update("subscriptionExtendDate", event.target.value)} aria-invalid={Boolean(fieldErrors.subscriptionExtendDate)} className={`${inputClass} pr-9 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-2 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`} />
                                            <CalendarDays className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-slate-500" : "text-slate-400"}`} />
                                        </span>
                                    </>,
                                    undefined,
                                    fieldErrors.subscriptionExtendDate,
                                )}
                                {control(<><FieldLabel label="Subscription Expiry Count" optional isDark={isDark} /><input type="text" inputMode="numeric" value={values.subscriptionExpiryCount} onChange={(event) => update("subscriptionExpiryCount", digitsOnly(event.target.value))} placeholder="" aria-invalid={Boolean(fieldErrors.subscriptionExpiryCount)} className={inputClass} /></>, undefined, fieldErrors.subscriptionExpiryCount)}
                                {control(<><FieldLabel label="Maximum Radius For Nearest POI (in Km)" info="Radius used to match the nearest point of interest." isDark={isDark} /><input type="text" inputMode="decimal" value={values.maxPoiRadius} onChange={(event) => update("maxPoiRadius", digitsOnly(event.target.value))} aria-invalid={Boolean(fieldErrors.maxPoiRadius)} className={inputClass} /></>, undefined, fieldErrors.maxPoiRadius)}
                                {control(<><FieldLabel label="Minimum Distance For Address (in Km)" info="Minimum distance before an address is resolved." isDark={isDark} /><input type="text" inputMode="decimal" value={values.minAddressDistance} onChange={(event) => update("minAddressDistance", digitsOnly(event.target.value))} aria-invalid={Boolean(fieldErrors.minAddressDistance)} className={inputClass} /></>, undefined, fieldErrors.minAddressDistance)}
                                {control(<><FieldLabel label="Data Restriction (in Days)" optional info="How many days of history this transporter can view." isDark={isDark} /><input type="text" inputMode="numeric" value={values.dataRestriction} onChange={(event) => update("dataRestriction", digitsOnly(event.target.value))} aria-invalid={Boolean(fieldErrors.dataRestriction)} className={inputClass} /></>, undefined, fieldErrors.dataRestriction)}
                            </div>
                            <div className="mt-5 flex flex-col items-start gap-3">
                                <label className={`flex cursor-pointer items-center gap-2.5 text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                                    <input
                                        type="checkbox"
                                        checked={values.overwriteSubscription === "true"}
                                        onChange={(event) => {
                                            if (event.target.checked) {
                                                setPendingSetting("overwriteSubscription");
                                                return;
                                            }
                                            update("overwriteSubscription", "false");
                                        }}
                                        className="h-4 w-4 accent-cyan-500"
                                    />
                                    Overwrite Subscription for all vehicles
                                </label>
                                <FieldError message={fieldErrors.overwriteSubscription} isDark={isDark} className="-mt-2" />
                                <label className={`flex cursor-pointer items-center gap-2.5 text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                                    <input
                                        type="checkbox"
                                        checked={values.inactiveAfterExpiry === "true"}
                                        onChange={(event) => {
                                            if (event.target.checked) {
                                                setPendingSetting("inactiveAfterExpiry");
                                                return;
                                            }
                                            update("inactiveAfterExpiry", "false");
                                        }}
                                        className="h-4 w-4 accent-cyan-500"
                                    />
                                    Should vehicle inactive after subscription expire
                                </label>
                                <FieldError message={fieldErrors.inactiveAfterExpiry} isDark={isDark} className="-mt-2" />
                            </div>
                        </>
                    ) : null}

                    {activeTab === "Access Management" ? (
                        <section aria-label="Transporter role access">
                            <label className="relative mb-3 block max-w-sm">
                                <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-slate-500" : "text-slate-400"}`} />
                                <input type="search" value={roleSearch} onChange={(event) => setRoleSearch(event.target.value)} placeholder="" aria-label="Search roles" className={`${inputClass} pl-9`} />
                            </label>
                            <div className={`overflow-hidden rounded-xl border ${isDark ? "border-white/[0.08]" : "border-slate-200"}`}>
                                <div className={`grid grid-cols-[1fr_100px] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${isDark ? "bg-[#08142e] text-slate-400" : "bg-slate-100 text-slate-600"}`}>
                                    <span>Role Name</span>
                                    <span className="text-center">Assign</span>
                                </div>
                                <div className="max-h-[50vh] overflow-y-auto">
                                    {filteredRoles.map((role, index) => (
                                        <div key={role} className={`grid grid-cols-[1fr_100px] items-center px-4 py-2 text-xs ${isDark ? (index % 2 === 0 ? "bg-white/[0.035] text-slate-300" : "text-slate-300") : index % 2 === 0 ? "bg-slate-50 text-slate-700" : "bg-white text-slate-700"}`}>
                                            <span>{role}</span>
                                            <span className="flex justify-center">
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={rolePermissions[role] ?? false}
                                                    aria-label={`Assign ${role}`}
                                                    onClick={() => setRolePermissions((current) => ({ ...current, [role]: !current[role] }))}
                                                    className={`relative h-[18px] w-[34px] rounded-full transition ${rolePermissions[role] ? (isDark ? "bg-cyan-400" : "bg-cyan-600") : isDark ? "bg-slate-700" : "bg-slate-300"}`}
                                                >
                                                    <span className={`absolute top-[3px] h-3 w-3 rounded-full bg-white shadow transition-all ${rolePermissions[role] ? "left-[18px]" : "left-[3px]"}`} />
                                                </button>
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </section>
                    ) : null}

                    {activeTab === "Billing Detail" ? (
                        <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
                            {control(
                                <>
                                    <FieldLabel label="Company Name" required isDark={isDark} />
                                    <input value={values.billingCompanyName} onChange={(event) => update("billingCompanyName", event.target.value)} placeholder="" aria-invalid={Boolean(billingErrors.billingCompanyName)} className={`${inputClass} h-14 px-5`} />
                                </>,
                                // "Only contains [ A-z, 0-9, ., _, -, *, @ ]",
                                undefined,
                                billingErrors.billingCompanyName,
                            )}
                            {control(<><FieldLabel label="Contact" optional isDark={isDark} /><input type="tel" inputMode="numeric" maxLength={PHONE_MAX_LENGTH} value={values.billingPhone} onChange={(event) => update("billingPhone", digitsOnly(event.target.value, PHONE_MAX_LENGTH))} placeholder="10 digit phone" aria-invalid={Boolean(billingErrors.billingPhone)} className={`${inputClass} h-14 px-5`} /></>, "Must be exactly 10 digits", billingErrors.billingPhone)}
                            {control(<><FieldLabel label="Email" optional isDark={isDark} /><input type="email" value={values.billingEmail} onChange={(event) => update("billingEmail", event.target.value.trim())} placeholder="Email" aria-invalid={Boolean(billingErrors.billingEmail)} className={`${inputClass} h-14 px-5`} /></>, undefined, billingErrors.billingEmail)}
                            {control(<><FieldLabel label="Website" optional isDark={isDark} /><input type="url" value={values.website} onChange={(event) => update("website", event.target.value)} placeholder="" aria-invalid={Boolean(billingErrors.website)} className={`${inputClass} h-14 px-5`} /></>, undefined, billingErrors.website)}
                            {control(<><FieldLabel label="GSTIN" optional isDark={isDark} /><input value={values.gstNumber} onChange={(event) => update("gstNumber", event.target.value)} placeholder="" aria-invalid={Boolean(billingErrors.gstNumber)} className={`${inputClass} h-14 px-5`} /></>, undefined, billingErrors.gstNumber)}
                            <div className="sm:col-span-2">
                                {control(<><FieldLabel label="Address" required isDark={isDark} /><input value={values.billingAddress} onChange={(event) => update("billingAddress", event.target.value)} placeholder="" aria-invalid={Boolean(billingErrors.billingAddress)} className={`${inputClass} h-14 px-5`} /></>, undefined, billingErrors.billingAddress)}
                            </div>
                        </div>
                    ) : null}
                </div>

                <footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5 ${isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"}`}>
                    <button type="button" onClick={resetForm} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${isDark ? "border-white/[0.10] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
                        Reset
                    </button>
                    <button type="submit" disabled={isSaving || loadingTransporter} className={`h-9 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${isDark ? "border-cyan-300/30 bg-cyan-300/[0.14] text-cyan-50 hover:bg-cyan-300/[0.22]" : "border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"}`}>
                        {isSaving ? "Saving…" : loadingTransporter ? "Loading…" : activeTab === "Billing Detail" ? "Finish" : isEditMode ? "Update & Continue" : "Save & Continue"}
                    </button>
                </footer>
            </form>

            {pendingSetting ? (
                <div className="fixed inset-0 z-[810] flex items-center justify-center bg-[#020718]/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingSetting(null); }}>
                    <section role="alertdialog" aria-modal="true" aria-labelledby="transporter-setting-title" className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"}`}>
                        <h3 id="transporter-setting-title" className={`text-base font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>Confirm setting</h3>
                        <p className={`mt-2 text-sm leading-6 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                            {pendingSetting === "overwriteSubscription"
                                ? "This will overwrite the current subscription settings for all vehicles assigned to this transporter."
                                : "Vehicles will become inactive when their subscription expires."}
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setPendingSetting(null)} className={`h-9 rounded-lg border px-4 text-[12px] ${isDark ? "border-white/[0.08] text-slate-300" : "border-slate-200 text-slate-700"}`}>Cancel</button>
                            <button
                                type="button"
                                onClick={() => {
                                    update(pendingSetting, "true");
                                    setPendingSetting(null);
                                }}
                                className={`h-9 rounded-lg border px-4 text-[12px] font-semibold ${isDark ? "border-cyan-300/30 bg-cyan-300/[0.14] text-cyan-50" : "border-cyan-300 bg-cyan-50 text-cyan-800"}`}
                            >
                                Save
                            </button>
                        </div>
                    </section>
                </div>
            ) : null}
        </div>
    );
}