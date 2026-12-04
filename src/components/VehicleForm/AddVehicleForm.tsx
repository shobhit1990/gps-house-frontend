import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { CalendarDays, Eye, EyeOff, Info, Loader2, Plus, Search, X } from "lucide-react";
import { AddDevice } from "@/components/VehicleForm/AddDeviceForm";
import { AddDeviceDialog } from "@/components/VehicleForm/AddDeviceDialog";
import { AddSensorForm } from "@/components/VehicleForm/AddSensorForm";
import { AddVehicle, vehicleDetailDefaults } from "@/components/VehicleForm/AddVehicle";
import { Payment } from "@/components/VehicleForm/Payment";
import { AddTransporterDialog } from "@/components/Transporter/AddTransporterDialog";
import { addVehicleFields, type VehicleFieldConfig } from "@/interfaces/AddVehicleFields";
import { addDeviceFields } from "@/interfaces/AddDeviceFields";
import type { Device } from "@/interfaces/AddDevice";
import type { Transporter } from "@/interfaces/Transporter";
import type { MasterOption } from "@/interfaces/EntityMaster";
import { masterOptionValue, resolveMasterSelect } from "@/lib/masterRef";
import { useGetClientMasterQuery, useGetLanguagesQuery, useGetTimezonesQuery, useGetTransporterMasterQuery } from "@/store/services/api/Master";
import { useLazyGetTransporterByIdQuery, useUpdateTransporterMutation } from "@/store/services/api/Transporter";
import { useCreateVehicleMutation, useLazyGetVehicleByIdQuery, useUpdateVehicleMutation } from "@/store/services/api/Vehicle";
import {
    buildPaymentDetailsPayload,
    buildVehicleLinkPayload,
    buildVehiclePayload,
    vehicleRelationIds,
    vehicleToFormValues,
} from "@/components/VehicleForm/vehiclePayloads";
import { useLazyGetDeviceByIdQuery } from "@/store/services/api/AddDevice";
import { VehicleStatus } from "@/enums/VehicleStatus";
import { DEVICE_TYPE_ID } from "@/interfaces/AddDeviceFields";
import { digitsOnly, PHONE_MAX_LENGTH } from "@/lib/formValidation";
import { apiErrorMessage } from "@/lib/apiErrorMessage";
import { FieldError } from "@/components/common/FieldError";
import { useFieldErrors } from "@/hooks/useFieldErrors";

const fallbackTimezones = ["(GMT+5:30) Asia/Calcutta", "(GMT+0:00) UTC", "(GMT-5:00) America/New_York"];
const fallbackLanguages = ["English", "Hindi"];

type VehicleFormValues = Record<string, string>;

/** Prefill client/transporter/device from the list row while getById loads. */
export type VehicleRelationSeed = {
    clientId?: string;
    clientLabel?: string;
    transporterId?: string;
    transporterLabel?: string;
    deviceId?: string;
    deviceLabel?: string;
};

type AddVehicleFormProps = {
    onClose: () => void;
    onSubmit: (values: VehicleFormValues) => void;
    /** When set, form opens in edit mode and loads `/vehicle/getById/:id`. */
    vehicleId?: string;
    /** List-row relation ids/labels so edit selects fill immediately. */
    relationSeed?: VehicleRelationSeed;
};

const applyRelationSeed = (current: VehicleFormValues, seed?: VehicleRelationSeed): VehicleFormValues => {
    if (!seed) return current;
    return {
        ...current,
        ...(seed.clientId
            ? {
                vehicleClient: seed.clientId,
                vehicleClientLabel: seed.clientLabel ?? current.vehicleClientLabel ?? "",
            }
            : {}),
        ...(seed.transporterId
            ? {
                vehicleTransporter: seed.transporterId,
                vehicleTransporterLabel: seed.transporterLabel ?? current.vehicleTransporterLabel ?? "",
            }
            : {}),
        ...(seed.deviceId
            ? {
                vehicleDevice: seed.deviceId,
                vehicleDeviceLabel: seed.deviceLabel ?? current.vehicleDeviceLabel ?? "",
            }
            : {}),
    };
};

type FieldConfig = VehicleFieldConfig;

/** Which backend record each tab's Save creates. Tabs without an API are not listed. */
type SaveTarget = "transporter" | "device" | "vehicle" | "paymentDetails";

const saveLabels: Record<SaveTarget, string> = {
    transporter: "Transporter",
    device: "Device",
    vehicle: "Vehicle",
    paymentDetails: "Payment details",
};

const tabs = [
    "Add Vehicle",
    "Transporter",
    "Transporter Access Manage",
    "Add Device",
    // "Add Sensor Details",
    "Payment Details (Optional)",
    // "Custom Fields (Optional)",
];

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

const saveTargetByTab: Partial<Record<string, SaveTarget>> = {
    Transporter: "transporter",
    "Add Device": "device",
    "Transporter Access Manage": "transporter",
    "Add Vehicle": "vehicle",
    "Payment Details (Optional)": "paymentDetails",
};

const usernamePattern = /^[A-Za-z0-9_\-*@]+$/;

/** Form field key -> backend field name(s) for the Add Vehicle tab, so API errors land under the right input. */
const vehicleFieldAliases = {
    vehicleNo: ["vehicle"],
    mileage: [],
    vehicleType: [],
    overspeed: [],
    idleTimeHour: ["hours"],
    idleTimeMinute: ["minutes"],
    vehicleClient: ["client"],
    vehicleDevice: ["device"],
    vehicleTransporter: ["transporter"],
    subscriptionStart: ["subscriptionStartDate"],
    subscriptionDue: ["subscriptionDueDate"],
    fuelType: [],
    currentOdometer: ["currentOdometerReading"],
    nickname: ["vehicleNickname"],
    remark: [],
    durationOdometer: [],
    remark2: [],
    ownerName: [],
    ownedBy: [],
    vehicleBrand: [],
    vehicleModel: [],
    vehicleBody: [],
    capacity: [],
    manufactureDate: [],
    purchaseDate: [],
} as const;
type VehicleFieldKey = keyof typeof vehicleFieldAliases;

/** Payment Details tab (separate map: its transporter also comes back as `transporter`). */
const paymentFieldAliases = {
    paymentTransporter: ["transporter"],
    sellingPrice: [],
    paymentTerm: [],
    installationDate: [],
    rentalDueDate: [],
    technicianName: [],
    rental: [],
    paymentRemark: ["remark"],
} as const;
type PaymentFieldKey = keyof typeof paymentFieldAliases;

/** Transporter tab: the transporter dropdown that links an existing transporter to the vehicle. */
const transporterLinkAliases = { transporterLink: ["transporter"] } as const;
type TransporterLinkKey = keyof typeof transporterLinkAliases;

/** A validation problem found before saving; `scope`/`errors` place it under the inputs it belongs to. */
type ValidationIssue = {
    tab: string;
    message: string;
    scope?: "vehicle" | "payment" | "transporter";
    errors?: Record<string, string>;
};

const toDateInputValue = (value?: string) => value?.slice(0, 10) ?? "";

/** Raw client ref from the API (string, or nested object with id/externalId/userName/name). */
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

/** Map transporter.client (UUID, name or nested object) onto the client dropdown option id. */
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
            option.name?.toLowerCase() === key ||
            (option.aliases ?? []).includes(key),
    );
    return match?.id ?? raw;
};

const transporterToFormValues = (transporter: Transporter, clients: MasterOption[] = []): VehicleFormValues => ({
    username: transporter.userName ?? "",
    password: "",
    confirmPassword: "",
    company: transporter.companyName ?? "",
    client: resolveClientMasterId(transporter.client, clients),
    timezone: transporter.timezone ?? "",
    inactiveTime: String(transporter.inactiveTime ?? ""),
    language: transporter.language ?? "",
    name: transporter.name ?? "",
    email: transporter.email ?? "",
    phone: transporter.phone != null ? digitsOnly(String(transporter.phone), PHONE_MAX_LENGTH) : "",
    address: transporter.address ?? "",
    subscriptionStart: toDateInputValue(transporter.subscriptionStartDate),
    subscriptionDue: toDateInputValue(transporter.subscriptionDueDate),
    subscriptionExtend: toDateInputValue(transporter.subscriptionExtendDate),
    subscriptionExpiryCount: String(transporter.subscriptionExpiryCount ?? ""),
    maxPoiRadius: transporter.maximumRadiusForNearestPOI ?? "",
    minAddressDistance: transporter.minimumDistanceForAddress ?? "",
    dataRestriction: transporter.dataRestriction === "disabled" ? "" : String(transporter.dataRestriction ?? ""),
    active: String(transporter.active ?? true),
    overwriteSubscription: String(transporter.overwriteSubscription ?? false),
    inactiveAfterExpiry: String(transporter.inactiveAfterExpiry ?? false),
});

const defaultRolePermissions: Record<string, boolean> = {
    "Basic reports": true,
    "Tickets": true,
    "User Change Password": true,
    "Vehicle Lock": true,
    "Users & group access": true,
    "Analytics dashboard Access": true,
};

const fieldsByTab: Record<string, FieldConfig[]> = {
    Transporter: [
        { name: "username", label: "Username", placeholder: "Username", required: true, helper: "Only contains [ A-z, 0-9, _, -, *, @ ]" },
        { name: "password", label: "Password", placeholder: "Password", type: "password", required: true },
        { name: "confirmPassword", label: "Confirm Password", placeholder: "Confirm Password", type: "password", required: true },
        { name: "company", label: "Company Name", placeholder: "Company Name", required: true },
        { name: "client", label: "Client", placeholder: "Select Client", type: "select", required: true, options: ["Select Client"] },
        { name: "timezone", label: "Timezone", type: "select", required: true, options: fallbackTimezones },
        { name: "inactiveTime", label: "Inactive Time", type: "select", required: true, options: ["12", "24", "48", "72"] },
        { name: "language", label: "Language", type: "select", required: true, options: fallbackLanguages },
        { name: "name", label: "Name", placeholder: "Name", optional: true },
        { name: "email", label: "Email", placeholder: "Email", type: "email", optional: true },
        { name: "phone", label: "Phone", placeholder: "10 digit phone", type: "tel", optional: true, maxLength: PHONE_MAX_LENGTH, inputMode: "numeric", helper: "Must be exactly 10 digits" },
        { name: "address", label: "Address", placeholder: "Address", optional: true },
        { name: "subscriptionStart", label: "Subscription Start Date", type: "date", required: true },
        { name: "subscriptionDue", label: "Subscription Due Date", type: "date", required: true },
        { name: "subscriptionExtend", label: "Subscription Extend Date", type: "date", optional: true },
        { name: "subscriptionExpiryCount", label: "Subscription Expiry Count", placeholder: "10", type: "number", optional: true },
        { name: "maxPoiRadius", label: "Maximum Radius For Nearest POI (in Km)", type: "number", info: true },
        { name: "minAddressDistance", label: "Minimum Distance For Address (in Km)", type: "number", info: true },
        { name: "dataRestriction", label: "Data Restriction (in Days)", type: "number", optional: true, info: true },
        { name: "overwriteSubscription", label: "Overwrite Subscription for all vehicles", type: "checkbox" },
        { name: "inactiveAfterExpiry", label: "Should vehicle inactive after subscription expire", type: "checkbox" },
    ],
    "Transporter Access Manage": [],
    "Add Device": [],
    "Add Sensor Details": [],
    "Add Vehicle": [],
    "Payment Details (Optional)": [
        { name: "paymentTransporter", label: "Transporter", type: "select", required: true },
        { name: "sellingPrice", label: "Selling Price", type: "number" },
        { name: "paymentTerm", label: "Payment Term", type: "select", required: true },
        { name: "installationDate", label: "Installation Date", type: "date" },
        { name: "rentalDueDate", label: "Rental Due Date", type: "date" },
        { name: "technicianName", label: "Technician Name" },
        { name: "rental", label: "Rental" },
        { name: "paymentRemark", label: "Remark" },
    ],
    "Custom Fields (Optional)": [
        { name: "customField1", label: "Custom Field 1", placeholder: "Enter value", optional: true },
    ],
};

function FormField({
    field,
    value,
    onChange,
    onAction,
    isDark,
    disabled,
}: {
    field: FieldConfig;
    value: string;
    onChange: (value: string) => void;
    onAction?: () => void;
    isDark: boolean;
    disabled?: boolean; 
}) {
    const [passwordVisible, setPasswordVisible] = useState(false);
    const inputType = field.type === "password" && passwordVisible ? "text" : field.type ?? "text";
    const inputClasses = `h-[37px] w-full rounded-lg border px-3 text-[12px] font-normal outline-none transition focus:ring-2 ${
        isDark
            ? "border-white/[0.09] bg-[#03091c]/70 text-white placeholder:text-slate-500 focus:border-cyan-300/35 focus:ring-cyan-300/[0.08]"
            : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:ring-cyan-100"
    }`;

    return (
        <label className={`block min-w-0 text-[12px] font-medium ${isDark ? "text-slate-300" : "text-slate-700"}`}>
            <span className="mb-1.5 flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                    {field.label}{" "}
                    {field.required ? <span className="text-rose-400">*</span> : field.optional ? <span className={`font-normal ${isDark ? "text-slate-500" : "text-slate-500"}`}>(Optional)</span> : null}
                </span>
                {field.actionLabel && (
                    <button
                        type="button"
                        onClick={onAction}
                        className={`shrink-0 text-[11px] font-medium underline underline-offset-2 ${
                            isDark ? "text-cyan-300 hover:text-cyan-200" : "text-cyan-700 hover:text-cyan-800"
                        }`}
                    >
                        {field.actionLabel}
                    </button>
                )}
                {field.info && (
                    <Info
                        aria-label={`Information about ${field.label}`}
                        aria-labelledby={field.label}
                        className={`h-3.5 w-3.5 shrink-0 ${isDark ? "text-slate-500" : "text-slate-400"}`}
                    />
                )}
            </span>
            <span className="relative flex">
                {field.type === "select" ? (
                    <select
                        value={value}
                        required={field.required}
                        disabled={disabled}
                        onChange={(event) => onChange(event.target.value)}
                        className={`${inputClasses} appearance-none pr-9`}
                    >
                        {field.options?.map((option, index) => (
                            <option key={option} value={index === 0 && option?.startsWith("Select ") ? "" : option}>
                                {field.optionLabels?.[option] ?? option}
                            </option>
                        ))}
                    </select>
                ) : (
                    <>
                        <input
                            type={inputType}
                            value={value}
                            required={field.required}
                            disabled={disabled}
                            readOnly={disabled}
                            placeholder={field.placeholder}
                            maxLength={field.maxLength}
                            inputMode={field.inputMode ?? (field.type === "number" ? "numeric" : field.type === "tel" ? "numeric" : undefined)}
                            pattern={field.pattern}
                            onChange={(event) => {
                                const raw = event.target.value;
                                if (field.type === "tel" || field.inputMode === "numeric") {
                                    onChange(digitsOnly(raw, field.maxLength));
                                    return;
                                }
                                if (field.type === "number") {
                                    onChange(digitsOnly(raw));
                                    return;
                                }
                                if (field.type === "email") {
                                    onChange(raw.trim());
                                    return;
                                }
                                onChange(raw);
                            }}
                            className={`${inputClasses} min-w-0 disabled:cursor-not-allowed disabled:opacity-70`}
                        />
                        {field.type === "password" && (
                            <button
                                type="button"
                                onClick={() => setPasswordVisible((visible) => !visible)}
                                aria-label={passwordVisible ? "Hide password" : "Show password"}
                                className={`absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg border-l ${
                                    isDark
                                        ? "border-white/[0.09] bg-white/[0.04] text-slate-400 hover:text-cyan-100"
                                        : "border-slate-200 bg-slate-50 text-slate-600 hover:text-cyan-700"
                                }`}
                            >
                                {passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                        )}
                    </>
                )}
                {field.type === "select" && (
                    <span className={`pointer-events-none absolute inset-y-0 right-3 flex items-center ${isDark ? "text-slate-500" : "text-slate-500"}`}>⌄</span>
                )}
                {field.type === "date" && <CalendarDays className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-slate-500" : "text-slate-500"}`} />}
            </span>
            {field.helper && <span className={`mt-1 block text-[11px] font-normal ${isDark ? "text-slate-500" : "text-slate-500"}`}>{field.helper}</span>}
        </label>
    );
}

export function AddVehicleForm({ onClose, onSubmit, vehicleId, relationSeed }: AddVehicleFormProps) {
    const { theme } = useTheme();
    const isDark = theme !== "light";
    const isEditMode = Boolean(vehicleId);
    const { data: languages = [], isLoading: languagesLoading } = useGetLanguagesQuery();
    const { data: timezones = [], isLoading: timezonesLoading } = useGetTimezonesQuery();
    const { data: clients = [] } = useGetClientMasterQuery();
    const {
        data: transporterOptions = [],
        isLoading: transporterOptionsLoading,
        isError: transporterOptionsError,
        refetch: refetchTransporterOptions,
    } = useGetTransporterMasterQuery();
    const [loadVehicle, { isFetching: loadingVehicle }] = useLazyGetVehicleByIdQuery();
    const [loadDevice] = useLazyGetDeviceByIdQuery();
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
    const languageValues = useMemo(() => languageOptions.map((item) => item.value), [languageOptions]);
    const languageLabels = useMemo(
        () => Object.fromEntries(languageOptions.map((item) => [item.value, item.label])),
        [languageOptions],
    );
    const resolveLanguageValue = (value?: unknown) =>
        resolveMasterSelect(
            value,
            languages.map((item) => ({ id: item.id, externalId: item.externalId, label: item.language })),
        ) || (typeof value === "string" ? value : languageOptions[0]?.value ?? "");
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
    const timezoneValues = useMemo(() => timezoneOptions.map((item) => item.value), [timezoneOptions]);
    const timezoneLabels = useMemo(
        () => Object.fromEntries(timezoneOptions.map((item) => [item.value, item.label])),
        [timezoneOptions],
    );
    const resolveTimezoneValue = (value?: unknown) =>
        resolveMasterSelect(
            value,
            timezones.map((item) => ({ id: item.id, externalId: item.externalId, label: item.timezone ?? "" })),
        ) || (typeof value === "string" ? value : timezoneOptions[0]?.value ?? "");
    const fieldsByTabWithMaster = useMemo(() => {
        const transporterFields = fieldsByTab.Transporter.map((field) => {
            if (field.name === "language") {
                return { ...field, options: languageValues, optionLabels: languageLabels };
            }
            if (field.name === "timezone") {
                return { ...field, options: timezoneValues, optionLabels: timezoneLabels };
            }
            if (field.name === "client") {
                return {
                    ...field,
                    options: ["Select Client", ...clients.map((client) => client.id)],
                    optionLabels: Object.fromEntries(clients.map((client) => [client.id, client.name])),
                };
            }
            return field;
        });
        return { ...fieldsByTab, Transporter: transporterFields };
    }, [languageValues, languageLabels, timezoneValues, timezoneLabels, clients]);
    const visibleTabs = useMemo(
        () => (isEditMode ? (["Add Vehicle"] as typeof tabs) : tabs),
        [isEditMode],
    );
    const [activeTab, setActiveTab] = useState(tabs[0]);
    const [maxUnlockedTabIndex, setMaxUnlockedTabIndex] = useState(0);
    const [formError, setFormError] = useState("");
    const {
        fieldErrors: vehicleErrors,
        setFieldErrors: setVehicleErrors,
        clearFieldError: clearVehicleError,
        clearFieldErrors: clearVehicleErrors,
        applyApiError: applyVehicleApiError,
    } = useFieldErrors<VehicleFieldKey>(vehicleFieldAliases);
    const {
        fieldErrors: paymentErrors,
        setFieldErrors: setPaymentErrors,
        clearFieldError: clearPaymentError,
        clearFieldErrors: clearPaymentErrors,
        applyApiError: applyPaymentApiError,
    } = useFieldErrors<PaymentFieldKey>(paymentFieldAliases);
    const {
        fieldErrors: transporterLinkErrors,
        setFieldErrors: setTransporterLinkErrors,
        clearFieldErrors: clearTransporterLinkErrors,
        applyApiError: applyTransporterLinkApiError,
    } = useFieldErrors<TransporterLinkKey>(transporterLinkAliases);
    const [showTransporterForm, setShowTransporterForm] = useState(false);
    const [selectedTransporterId, setSelectedTransporterId] = useState("");
    const [showTransporterModal, setShowTransporterModal] = useState(false);
    const [showDeviceModal, setShowDeviceModal] = useState(false);
    const [showAddSensorDialog, setShowAddSensorDialog] = useState(false);
    const [pendingConfirmation, setPendingConfirmation] = useState<FieldConfig | null>(null);
    const [roleSearch, setRoleSearch] = useState("");
    const [selectedDeviceId, setSelectedDeviceId] = useState("");
    const [rolePermissions, setRolePermissions] = useState<Record<string, boolean>>(
        () => Object.fromEntries(transporterRoles.map((role) => [role, defaultRolePermissions[role] ?? false])),
    );
    const [savedIds, setSavedIds] = useState<Partial<Record<SaveTarget, string>>>({});
    const [updateTransporter, { isLoading: updatingTransporter }] = useUpdateTransporterMutation();
    const [loadTransporter, { isFetching: loadingTransporter }] = useLazyGetTransporterByIdQuery();
    const [createVehicle, { isLoading: creatingVehicle }] = useCreateVehicleMutation();
    const [updateVehicle, { isLoading: updatingVehicle }] = useUpdateVehicleMutation();
    const isSaving = updatingTransporter || creatingVehicle || updatingVehicle;
    const vehicleExternalId = savedIds.vehicle || vehicleId || "";
    const [values, setValues] = useState<VehicleFormValues>(() =>
        applyRelationSeed(
            {
                timezone: "(GMT+5:30) Asia/Calcutta",
                inactiveTime: "12",
                language: "English",
                accessTimezone: "(GMT+5:30) Asia/Calcutta",
                accessInactiveTime: "12",
                accessLanguage: "English",
                mileage: "1",
                vehicleType: "",
                subscriptionStart: "2026-10-05",
                subscriptionDue: "2027-10-05",
                subscriptionExtend: "2027-05-10",
                subscriptionExpiryCount: "10",
                active: "true",
                status: VehicleStatus.ACTIVE,
                simOperator: "",
                secondarySimOperator: "",
                deviceType: "",
                sellingPrice: "0",
                installationDate: "2026-05-10",
                rentalDueDate: "2026-05-10",
                ...vehicleDetailDefaults,
                manufactureDate: "2026-10-26",
                purchaseDate: "2026-10-26",
            },
            relationSeed,
        ),
    );

    useEffect(() => {
        if (!relationSeed) return;
        setValues((current) => applyRelationSeed(current, relationSeed));
        if (relationSeed.deviceId) setSelectedDeviceId(relationSeed.deviceId);
        if (relationSeed.transporterId) {
            setSelectedTransporterId(relationSeed.transporterId);
            setShowTransporterForm(false);
        }
    }, [relationSeed]);

    useEffect(() => {
        setValues((current) => ({
            ...current,
            language: resolveLanguageValue(current.language),
            timezone: resolveTimezoneValue(current.timezone),
            accessLanguage: resolveLanguageValue(current.accessLanguage),
            accessTimezone: resolveTimezoneValue(current.accessTimezone),
        }));
    }, [languages, timezones, languageOptions, timezoneOptions]);

    useEffect(() => {
        if (!vehicleId) return;

        let cancelled = false;
        const hydrate = async () => {
            try {
                const vehicle = await loadVehicle(vehicleId).unwrap();
                if (cancelled) return;
                const relations = vehicleRelationIds(vehicle);
                const fromApi = vehicleToFormValues(vehicle);
                setValues((current) => ({
                    ...current,
                    ...fromApi,
                    // Prefer API ids; keep list-row seed when getById omits nested relations.
                    vehicleClient: fromApi.vehicleClient || relationSeed?.clientId || current.vehicleClient || "",
                    vehicleClientLabel:
                        fromApi.vehicleClientLabel ||
                        relationSeed?.clientLabel ||
                        current.vehicleClientLabel ||
                        "",
                    vehicleTransporter:
                        fromApi.vehicleTransporter ||
                        relationSeed?.transporterId ||
                        current.vehicleTransporter ||
                        "",
                    vehicleTransporterLabel:
                        fromApi.vehicleTransporterLabel ||
                        relationSeed?.transporterLabel ||
                        current.vehicleTransporterLabel ||
                        "",
                    vehicleDevice: fromApi.vehicleDevice || relationSeed?.deviceId || current.vehicleDevice || "",
                    vehicleDeviceLabel:
                        fromApi.vehicleDeviceLabel ||
                        relationSeed?.deviceLabel ||
                        current.vehicleDeviceLabel ||
                        "",
                }));
                setSavedIds((current) => ({
                    ...current,
                    vehicle: relations.vehicleId || vehicleId,
                    ...(relations.deviceId || relationSeed?.deviceId
                        ? { device: relations.deviceId || relationSeed?.deviceId }
                        : {}),
                    ...(relations.transporterId || relationSeed?.transporterId
                        ? { transporter: relations.transporterId || relationSeed?.transporterId }
                        : {}),
                }));
                const deviceId = relations.deviceId || relationSeed?.deviceId;
                const transporterId = relations.transporterId || relationSeed?.transporterId;
                if (deviceId) setSelectedDeviceId(deviceId);
                if (transporterId) {
                    setSelectedTransporterId(transporterId);
                    setShowTransporterForm(false);
                }
                setFormError("");
            } catch (loadError) {
                if (cancelled) return;
                console.error("Failed to load vehicle details.", loadError);
                setFormError(apiErrorMessage(loadError, "Could not load vehicle details. Please try again."));
            }
        };

        void hydrate();
        return () => {
            cancelled = true;
        };
    }, [vehicleId, loadVehicle, relationSeed]);

    // Clients may finish loading after the transporter details; re-map client onto the dropdown ids.
    useEffect(() => {
        if (!selectedTransporterId || clients.length === 0) return;
        setValues((current) => {
            const resolved = resolveClientMasterId(current.client, clients);
            return resolved && resolved !== current.client ? { ...current, client: resolved } : current;
        });
    }, [clients, selectedTransporterId]);

    const transporterFields = fieldsByTabWithMaster.Transporter.map((field) => {
        // Selected transporters are view-only; never require password/fields for HTML validation.
        if (selectedTransporterId) {
            return { ...field, required: false, optional: true };
        }
        if (field.name === "password" || field.name === "confirmPassword") {
            return { ...field, required: !savedIds.transporter, optional: Boolean(savedIds.transporter) };
        }
        return field;
    });
    const visibleFields = activeTab === "Transporter" ? transporterFields : fieldsByTabWithMaster[activeTab];
    const regularFields = visibleFields.filter((field) => field.type !== "checkbox");
    const checkboxFields = visibleFields.filter((field) => field.type === "checkbox");
    const activeTabIndex = visibleTabs.indexOf(activeTab);
    const accessManageTabIndex = visibleTabs.indexOf("Transporter Access Manage");
    // Access Manage itself is never gated in the UI; other tabs still follow save-before-move.
    const effectiveUnlockedTabIndex = maxUnlockedTabIndex;
    const selectTab = (tab: (typeof tabs)[number]) => {
        // No save-before-move lock / disable on Transporter Access Manage.
        if (tab === "Transporter Access Manage") {
            setActiveTab(tab);
            setFormError("");
            return;
        }
        const nextIndex = visibleTabs.indexOf(tab);
        if (nextIndex > effectiveUnlockedTabIndex) {
            toast.info("Save the current tab before moving to the next one.");
            return;
        }
        setActiveTab(tab);
        setFormError("");
    };
    const unlockAndGoToNextTab = () => {
        if (activeTabIndex >= visibleTabs.length - 1) return;
        const nextIndex = activeTabIndex + 1;
        setMaxUnlockedTabIndex((current) => {
            let unlocked = Math.max(current, nextIndex);
            // Access Manage must not gate later tabs — unlock the next one when Access is reached.
            if (accessManageTabIndex >= 0 && unlocked >= accessManageTabIndex) {
                unlocked = Math.max(unlocked, accessManageTabIndex + 1);
            }
            return unlocked;
        });
        setActiveTab(visibleTabs[nextIndex]);
        setFormError("");
    };
    const filteredRoles = transporterRoles.filter((role) =>
        role.toLowerCase().includes(roleSearch.trim().toLowerCase()),
    );
    const confirmationDescription = (() => {
        switch (pendingConfirmation?.name) {
            case "overwriteSubscription":
                return "This will overwrite the current subscription settings for all vehicles assigned to this transporter. Do you want to continue?";
            case "inactiveAfterExpiry":
                return "Vehicles will automatically become inactive when their subscription expires. Do you want to enable this setting?";
            case "ignitionPositive":
                return "This setting indicates that the ignition wire is connected to positive (+). Do you want to enable it?";
            case "ignitionDisconnected":
                return "This setting indicates that no ignition wire is connected. Do you want to enable it?";
            default:
                return "";
        }
    })();

    const resetCurrentTab = () => {
        if (activeTab === "Add Vehicle") clearVehicleErrors();
        if (activeTab === "Payment Details (Optional)") clearPaymentErrors();
        if (activeTab === "Transporter") {
            clearTransporterLinkErrors();
            setSelectedTransporterId("");
            setSavedIds((current) => ({ ...current, transporter: undefined }));
            setShowTransporterForm(true);
        }
        if (activeTab === "Transporter Access Manage") {
            setRoleSearch("");
            setRolePermissions(
                Object.fromEntries(transporterRoles.map((role) => [role, defaultRolePermissions[role] ?? false])),
            );
            setFormError("");
            return;
        }
        const fieldsToReset = activeTab === "Add Vehicle"
            ? addVehicleFields
            : activeTab === "Add Device"
                ? addDeviceFields
                : visibleFields;
        if (activeTab === "Add Device") {
            setSelectedDeviceId("");
            setSavedIds((current) => ({ ...current, device: undefined }));
        }
        setValues((current) => {
            const nextValues = { ...current };
            if (activeTab === "Add Vehicle") {
                Object.assign(nextValues, vehicleDetailDefaults, {
                    manufactureDate: "2026-10-26",
                    purchaseDate: "2026-10-26",
                });
            }
            fieldsToReset.forEach((field) => {
                nextValues[field.name] =
                    field.name === "active"
                        ? "true"
                        : field.name === "status"
                            ? VehicleStatus.ACTIVE
                            : field.name === "sellingPrice"
                                ? "0"
                                : field.name === "installationDate" || field.name === "rentalDueDate"
                                    ? "2026-05-10"
                                    : field.name === "simOperator" || field.name === "secondarySimOperator"
                                        ? ""
                                        : field.type === "select"
                                            ? field.options?.[0]?.startsWith("Select ")
                                                ? ""
                                                : field.options?.[0] ?? ""
                                            : "";
            });
            return nextValues;
        });
        setFormError("");
    };

    const handleAddNewDevice = () => {
        setShowDeviceModal(true);
        setFormError("");
    };

    const handleDeviceSelection = (device: Device) => {
        setSelectedDeviceId(device.externalId);
        setSavedIds((current) => ({ ...current, device: device.externalId }));
        setValues((current) => ({
            ...current,
            vehicleDevice: device.externalId,
            vehicleDeviceLabel: device.imei || current.vehicleDeviceLabel || "",
        }));
        setFormError("");
    };

    const applySelectedDevice = async (externalId: string) => {
        try {
            const device = await loadDevice(externalId).unwrap();
            const importedValues: Record<string, string> = {
                imei: device.imei ?? "",
                sim: device.simNumber ?? "",
                simOperator: device.simOperator ?? "",
                secondarySim: device.secondarySimNumber ?? "",
                secondarySimOperator: device.secondarySimOperator ?? "",
                deviceType:
                    typeof device.deviceType === "string"
                        ? device.deviceType
                        : String((device.deviceType as { externalId?: string; id?: string | number } | undefined)?.externalId
                            ?? (device.deviceType as { id?: string | number } | undefined)?.id
                            ?? DEVICE_TYPE_ID),
                deviceClient:
                    typeof device.client === "string"
                        ? device.client
                        : String((device.client as { externalId?: string; id?: string | number } | undefined)?.externalId
                            ?? (device.client as { id?: string | number } | undefined)?.id
                            ?? ""),
                ignitionPositive: String(device.ignitionWireConnected ?? false),
                ignitionDisconnected: String(device.ignitionWireNotConnected ?? false),
                airConditionPositive: String(device.airConditionWireConnected ?? false),
                attendance: String(device.attendance ?? false),
                timezoneSetting: String(device.timezoneSetting ?? false),
            };
            setValues((current) => ({ ...current, ...importedValues, vehicleDevice: device.externalId }));
            handleDeviceSelection(device);
        } catch (error) {
            console.error("Failed to load created device.", error);
            setFormError(apiErrorMessage(error, "Device was created but could not be loaded. Select it from the dropdown."));
        }
    };

    const handleTransporterSelection = async (externalId: string) => {
        setSelectedTransporterId(externalId);
        setFormError("");
        clearTransporterLinkErrors();
        if (!externalId) {
            setSavedIds((current) => ({ ...current, transporter: undefined }));
            setShowTransporterForm(false);
            return;
        }

        setSavedIds((current) => ({ ...current, transporter: undefined }));
        setShowTransporterForm(true);
        try {
            const transporter = await loadTransporter(externalId).unwrap();
            const nextValues = transporterToFormValues(transporter, clients);
            setValues((current) => ({
                ...current,
                ...nextValues,
                language: resolveLanguageValue(nextValues.language),
                timezone: resolveTimezoneValue(nextValues.timezone),
            }));
            setSavedIds((current) => ({ ...current, transporter: transporter.externalId || externalId }));
            setRolePermissions(
                Object.fromEntries(transporterRoles.map((role) => [role, transporter.roles?.includes(role) ?? false])),
            );
            setShowTransporterForm(true);
        } catch (loadError) {
            setShowTransporterForm(false);
            console.error("Failed to load transporter details.", loadError);
            setFormError(apiErrorMessage(loadError, "Could not load transporter details. Please try again."));
        }
    };

    const startNewTransporter = () => {
        setShowTransporterModal(true);
        setFormError("");
    };

    const handleTransporterCreated = async (externalId?: string) => {
        setShowTransporterModal(false);
        await refetchTransporterOptions();
        if (externalId) {
            await handleTransporterSelection(externalId);
        }
    };

    const missingRequired = (fields: FieldConfig[]) =>
        fields.filter((field) => field.required && !values[field.name]?.trim());

    /** Returns an error message for the tab's data, or null when it can be saved. */
    const validate = (target: SaveTarget): ValidationIssue | null => {
        if (target === "transporter") {
            if (activeTab === "Transporter Access Manage") {
                if (!savedIds.transporter && !selectedTransporterId) {
                    return { tab: "Transporter Access Manage", message: "Select a transporter before saving access roles." };
                }
                return null;
            }
            if (!vehicleExternalId) {
                return { tab: "Add Vehicle", message: "Save the vehicle first, then link a transporter." };
            }
            if (!selectedTransporterId) {
                const message = "Select a transporter before saving.";
                return { tab: "Transporter", message, scope: "transporter", errors: { transporterLink: message } };
            }
            return null;
        }
        if (target === "vehicle") {
            const missing = missingRequired(addVehicleFields);
            if (missing.length > 0) {
                return {
                    tab: "Add Vehicle",
                    message: `${missing[0].label} is required.`,
                    scope: "vehicle",
                    errors: Object.fromEntries(missing.map((field) => [field.name, `${field.label} is required.`])),
                };
            }
        }
        if (target === "device") {
            if (!vehicleExternalId) {
                return { tab: "Add Vehicle", message: "Save the vehicle first, then link a device." };
            }
            if (!selectedDeviceId) {
                return { tab: "Add Device", message: "Select a device before saving." };
            }
            return null;
        }
        if (target === "paymentDetails") {
            if (!vehicleExternalId) {
                return { tab: "Add Vehicle", message: "Save the vehicle first, then add payment details." };
            }
            const missing = missingRequired(fieldsByTab["Payment Details (Optional)"]);
            if (missing.length > 0) {
                return {
                    tab: "Payment Details (Optional)",
                    message: `${missing[0].label} is required.`,
                    scope: "payment",
                    errors: Object.fromEntries(missing.map((field) => [field.name, `${field.label} is required.`])),
                };
            }
        }
        return null;
    };

    const saveTransporterRoles = async (externalId: string) => {
        const roles = transporterRoles.filter((role) => rolePermissions[role]);
        return updateTransporter({ externalId, body: { roles } }).unwrap();
    };

    const saveRecord = async (target: SaveTarget) => {
        if (target === "transporter") {
            if (activeTab === "Transporter Access Manage") {
                const transporterId = savedIds.transporter || selectedTransporterId;
                if (!transporterId) {
                    throw new Error("Save or select a transporter before saving its access roles.");
                }
                return saveTransporterRoles(transporterId);
            }
            if (!vehicleExternalId) {
                throw new Error("Save the vehicle first, then link a transporter.");
            }
            if (!selectedTransporterId) {
                throw new Error("Select a transporter before saving.");
            }
            return updateVehicle({
                externalId: vehicleExternalId,
                body: buildVehicleLinkPayload("transporter", selectedTransporterId),
            }).unwrap();
        }
        if (target === "device") {
            if (!vehicleExternalId) {
                throw new Error("Save the vehicle first, then link a device.");
            }
            if (!selectedDeviceId) {
                throw new Error("Select a device before saving.");
            }
            return updateVehicle({
                externalId: vehicleExternalId,
                body: buildVehicleLinkPayload("device", selectedDeviceId),
            }).unwrap();
        }
        if (target === "vehicle") {
            const body = buildVehiclePayload(values);
            return vehicleExternalId
                ? updateVehicle({ externalId: vehicleExternalId, body }).unwrap()
                : createVehicle(body).unwrap();
        }
        if (target === "paymentDetails") {
            if (!vehicleExternalId) {
                throw new Error("Save the vehicle first, then add payment details.");
            }
            return updateVehicle({
                externalId: vehicleExternalId,
                body: buildPaymentDetailsPayload(values),
            }).unwrap();
        }
        throw new Error("Unsupported save target.");
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const target = saveTargetByTab[activeTab];
        if (!target) {
            toast.info(`Saving "${activeTab}" is not available yet.`);
            return;
        }
        const error = validate(target);
        if (error) {
            setActiveTab(error.tab);
            if (error.scope && error.errors) {
                // Field-specific problems appear under their inputs instead of the top banner.
                setFormError("");
                if (error.scope === "vehicle") setVehicleErrors(error.errors as Partial<Record<VehicleFieldKey, string>>);
                else if (error.scope === "payment") setPaymentErrors(error.errors as Partial<Record<PaymentFieldKey, string>>);
                else setTransporterLinkErrors(error.errors as Partial<Record<TransporterLinkKey, string>>);
            } else {
                setFormError(error.message);
            }
            return;
        }
        if (target === "vehicle") clearVehicleErrors();
        if (target === "paymentDetails") clearPaymentErrors();
        if (target === "transporter" && activeTab === "Transporter") clearTransporterLinkErrors();
        setFormError("");

        const linkingTab = target === "transporter" || target === "device" || target === "paymentDetails";
        const isUpdate = linkingTab || Boolean(savedIds[target] || (target === "vehicle" && vehicleExternalId));
        try {
            const saved = await saveRecord(target);
            if (target === "vehicle") {
                const nextVehicleId = saved.externalId || vehicleExternalId;
                setSavedIds((current) => ({ ...current, vehicle: nextVehicleId }));
            }
            if (target === "transporter" && selectedTransporterId) {
                setSavedIds((current) => ({ ...current, transporter: selectedTransporterId }));
                setValues((current) => ({
                    ...current,
                    vehicleTransporter: selectedTransporterId,
                    paymentTransporter: current.paymentTransporter || selectedTransporterId,
                }));
            }
            if (target === "device" && selectedDeviceId) {
                setSavedIds((current) => ({ ...current, device: selectedDeviceId }));
                setValues((current) => ({ ...current, vehicleDevice: selectedDeviceId }));
            }
            if (target === "paymentDetails") {
                setSavedIds((current) => ({ ...current, paymentDetails: vehicleExternalId }));
            }
            setFormError("");
            toast.success(
                activeTab === "Transporter Access Manage"
                    ? "Transporter access roles updated."
                    : linkingTab
                        ? target === "paymentDetails"
                            ? "Payment details saved to vehicle."
                            : `${saveLabels[target]} linked to vehicle.`
                        : `${saveLabels[target]} ${isUpdate ? "updated" : "saved"}.`,
            );
            // Close after payment details save (last step), or after vehicle update in edit mode.
            if (target === "paymentDetails" || (isEditMode && target === "vehicle")) {
                onClose();
                return;
            }
            // Keep the wizard open after vehicle create so transporter/device tabs can link next.
            if (target === "vehicle" && !vehicleExternalId) onSubmit(values);
            if (!isEditMode && activeTabIndex < visibleTabs.length - 1) {
                unlockAndGoToNextTab();
            }
        } catch (saveError) {
            console.error(`Failed to save ${target}.`, saveError);
            const fallback =
                activeTab === "Transporter Access Manage"
                    ? "Could not save transporter access roles. Please try again."
                    : `Could not save ${saveLabels[target].toLowerCase()}. Please try again.`;
            // Backend field errors go under the matching input of the tab that was saved; the rest stays a banner.
            const general =
                target === "vehicle"
                    ? applyVehicleApiError(saveError, fallback)
                    : target === "paymentDetails"
                        ? applyPaymentApiError(saveError, fallback)
                        : target === "transporter" && activeTab === "Transporter"
                            ? applyTransporterLinkApiError(saveError, fallback)
                            : apiErrorMessage(saveError, fallback);
            if (general) setFormError(general);
        }
    };

    return (
        <div
            className={`fixed inset-0 z-[800] flex items-center justify-center p-2 backdrop-blur-sm sm:p-4 ${
                isDark ? "bg-[#020718]/80" : "bg-slate-900/50"
            }`}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            onKeyDown={(event) => {
                if (event.key === "Escape") onClose();
            }}
        >
            <form
                onSubmit={handleSubmit}
                noValidate
                className={`app-dialog-panel flex w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${
                    isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"
                }`}
                aria-labelledby="vehicle-add-title"
            >
                <header className={`flex h-[52px] shrink-0 items-center justify-between border-b px-5 ${
                    isDark ? "border-white/[0.08] bg-[#08142e] text-white" : "border-slate-200 bg-white text-slate-900"
                }`}>
                    <div>
                        <p className={`mb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${isDark ? "text-cyan-200/70" : "text-cyan-700"}`}>Fleet operations</p>
                        <h2 id="vehicle-add-title" className="text-[15px] font-semibold">{isEditMode ? "Edit vehicle" : "Add vehicle"}</h2>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close vehicle form" className={`rounded-lg p-1.5 transition ${isDark ? "text-slate-400 hover:bg-white/[0.06] hover:text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}>
                        <X className="h-5 w-5 stroke-[3]" />
                    </button>
                </header>

                {loadingVehicle && (
                    <div className={`flex items-center gap-2 border-b px-5 py-2.5 text-[12px] ${isDark ? "border-white/[0.08] bg-cyan-300/[0.06] text-cyan-100" : "border-slate-200 bg-cyan-50 text-cyan-800"}`}>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Loading vehicle details...
                    </div>
                )}

                <nav aria-label="Vehicle setup sections" className="shrink-0 overflow-x-auto px-5 pt-4 sm:px-6">
                    <div className={`flex min-w-max border-b ${isDark ? "border-white/[0.08]" : "border-slate-200"}`}>
                        {visibleTabs.map((tab, index) => {
                            const isAccessManageTab = tab === "Transporter Access Manage";
                            const isLocked = !isAccessManageTab && index > effectiveUnlockedTabIndex;
                            return (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => selectTab(tab)}
                                disabled={isLocked}
                                aria-current={activeTab === tab ? "step" : undefined}
                                className={`min-h-[36px] whitespace-nowrap border-b px-4 text-[12px] transition disabled:cursor-not-allowed disabled:opacity-45 ${
                                    activeTab === tab
                                        ? isDark
                                            ? "border-cyan-300/40 bg-cyan-300/[0.08] font-semibold text-cyan-100"
                                            : "border-cyan-500 bg-cyan-50 font-semibold text-cyan-800"
                                        : isDark
                                            ? "border-transparent font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                                            : "border-transparent font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                }`}
                            >
                                {tab === "Transporter" ? "Add Transporter" : isEditMode && tab === "Add Vehicle" ? "Vehicle" : tab}
                            </button>
                            );
                        })}
                    </div>
                </nav>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
                    {formError && (
                        <p role="alert" className={`mb-5 rounded-lg border px-3 py-2 text-[12px] ${isDark ? "border-rose-400/20 bg-rose-400/[0.08] text-rose-200" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                            {formError}
                        </p>
                    )}
                    {activeTab === "Transporter" && (
                        <section aria-label="Select transporter" className="mb-6 w-52">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label htmlFor="transporter-master-select" className={`text-[12px] font-medium underline-offset-2 ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                                    Transporter
                                </label>
                                <button
                                    type="button"
                                    onClick={startNewTransporter}
                                    className={`inline-flex items-center gap-1 text-[12px] font-medium transition ${
                                        isDark ? "text-cyan-300 hover:text-cyan-200" : "text-cyan-700 hover:text-cyan-800"
                                    }`}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add New
                                </button>
                            </div>
                            <select
                                id="transporter-master-select"
                                value={selectedTransporterId}
                                disabled={transporterOptionsLoading || loadingTransporter}
                                aria-invalid={Boolean(transporterLinkErrors.transporterLink)}
                                onChange={(event) => void handleTransporterSelection(event.target.value)}
                                className={`h-[37px] w-full rounded-lg border px-3 text-[12px] outline-none transition disabled:opacity-60 ${
                                    isDark
                                        ? "border-white/[0.09] bg-[#03091c]/70 text-white focus:border-cyan-300/35"
                                        : "border-slate-200 bg-white text-slate-900 focus:border-cyan-400"
                                }`}
                            >
                                <option value="">
                                    {transporterOptionsLoading ? "Loading transporters..." : "Select Transporter"}
                                </option>
                                {transporterOptions.map((transporter) => (
                                    <option key={transporter.id} value={transporter.externalId ?? transporter.id}>
                                        {transporter.name}
                                    </option>
                                ))}
                            </select>
                            <FieldError message={transporterLinkErrors.transporterLink} isDark={isDark} />
                            {transporterOptionsError && (
                                <span role="alert" className="mt-1 block text-[11px] text-rose-500">
                                    Could not load transporter options.
                                </span>
                            )}
                        </section>
                    )}
                    {activeTab === "Transporter" && loadingTransporter ? (
                        <div role="status" className={`flex min-h-32 items-center justify-center gap-2 text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading transporter details...
                        </div>
                    ) : activeTab === "Transporter" && !showTransporterForm ? null : activeTab === "Transporter Access Manage" ? (
                        <section aria-label="Transporter role access">
                            <label className="relative mb-3 block max-w-sm">
                                <Search className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isDark ? "text-slate-500" : "text-slate-400"}`} />
                                <input
                                    type="search"
                                    value={roleSearch}
                                    onChange={(event) => setRoleSearch(event.target.value)}
                                    placeholder="Search roles"
                                    aria-label="Search roles"
                                    className={`h-9 w-full rounded-lg border pl-9 pr-3 text-xs outline-none transition ${
                                        isDark
                                            ? "border-white/[0.08] bg-[#03091c]/65 text-white placeholder:text-slate-600 focus:border-cyan-300/35"
                                            : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-cyan-400"
                                    }`}
                                />
                            </label>
                            <div className={`overflow-hidden rounded-xl border ${isDark ? "border-white/[0.08]" : "border-slate-200"}`}>
                                <div className={`grid grid-cols-[1fr_100px] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                                    isDark ? "bg-[#08142e] text-slate-400" : "bg-slate-100 text-slate-600"
                                }`}>
                                    <span>Role Name</span>
                                    <span className="text-center">Assign</span>
                                </div>
                                <div className="max-h-[55vh] overflow-y-auto">
                                    {filteredRoles.map((role, index) => (
                                        <div
                                            key={role}
                                            className={`grid grid-cols-[1fr_100px] items-center px-4 py-2 text-xs ${
                                                isDark
                                                    ? index % 2 === 0 ? "bg-white/[0.035] text-slate-300" : "bg-transparent text-slate-300"
                                                    : index % 2 === 0 ? "bg-slate-50 text-slate-700" : "bg-white text-slate-700"
                                            }`}
                                        >
                                            <span>{role}</span>
                                            <span className="flex justify-center">
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={rolePermissions[role] ?? false}
                                                    aria-label={`Assign ${role}`}
                                                    onClick={() =>
                                                        setRolePermissions((current) => ({
                                                            ...current,
                                                            [role]: !current[role],
                                                        }))
                                                    }
                                                    className={`relative h-[18px] w-[34px] rounded-full transition ${
                                                        rolePermissions[role]
                                                            ? isDark ? "bg-cyan-400" : "bg-cyan-600"
                                                            : isDark ? "bg-slate-700" : "bg-slate-300"
                                                    }`}
                                                >
                                                    <span className={`absolute top-[3px] h-3 w-3 rounded-full bg-white shadow transition-all ${
                                                        rolePermissions[role] ? "left-[18px]" : "left-[3px]"
                                                    }`} />
                                                </button>
                                            </span>
                                        </div>
                                    ))}
                                    {filteredRoles.length === 0 && (
                                        <p className={`px-4 py-8 text-center text-xs ${isDark ? "text-slate-500" : "text-slate-500"}`}>
                                            No roles match your search.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </section>
                    ) : activeTab === "Add Sensor Details" ? (
                        <div className="flex min-h-[220px] items-center justify-center">
                            <button
                                type="button"
                                onClick={() => setShowAddSensorDialog(true)}
                                className={`inline-flex h-11 items-center gap-2 rounded-lg border px-5 text-sm font-semibold transition ${
                                    isDark
                                        ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]"
                                        : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                                }`}
                            >
                                <Plus className="h-4 w-4" />
                                Add Sensor
                            </button>
                        </div>
                    ) : activeTab === "Add Device" ? (
                        <AddDevice
                            isDark={isDark}
                            values={values}
                            selectedDeviceId={selectedDeviceId}
                            onSelectDevice={handleDeviceSelection}
                            onAddNew={handleAddNewDevice}
                            readOnly={Boolean(selectedDeviceId)}
                            onChange={(name, value) => {
                                setValues((current) => ({ ...current, [name]: value }));
                                setFormError("");
                            }}
                            onConfirm={setPendingConfirmation}
                        />
                    ) : activeTab === "Add Vehicle" ? (
                        <AddVehicle
                            isDark={isDark}
                            values={values}
                            fieldErrors={vehicleErrors}
                            onChange={(name, value) => {
                                clearVehicleError(name as VehicleFieldKey);
                                setValues((current) => {
                                    const next = { ...current, [name]: value };
                                    if (name === "vehicleClient") {
                                        next.vehicleTransporter = "";
                                        next.vehicleTransporterLabel = "";
                                        next.paymentTransporter = "";
                                    }
                                    return next;
                                });
                                setFormError("");
                            }}
                        />
                    ) : activeTab === "Payment Details (Optional)" ? (
                        <Payment
                            isDark={isDark}
                            values={values}
                            fieldErrors={paymentErrors}
                            onChange={(name, value) => {
                                clearPaymentError(name as PaymentFieldKey);
                                setValues((current) => ({ ...current, [name]: value }));
                                setFormError("");
                            }}
                        />
                    ) : (
                        <>
                            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
                                {regularFields.map((field) => (
                                    <FormField
                                        key={field.name}
                                        field={field}
                                        value={values[field.name] ?? ""}
                                        isDark={isDark}
                                        disabled={
                                            (activeTab === "Transporter" && Boolean(selectedTransporterId)) ||
                                            (field.name === "language" && languagesLoading) ||
                                            (field.name === "timezone" && timezonesLoading)
                                        }
                                        onAction={
                                            field.actionLabel
                                                ? () => setFormError("Inventory import is not available yet.")
                                                : undefined
                                        }
                                        onChange={(value) => {
                                            setValues((current) => ({ ...current, [field.name]: value }));
                                            setFormError("");
                                            if (field.name === "vehicleNo") setFormError("");
                                        }}
                                    />
                                ))}
                            </div>
                            {checkboxFields.length > 0 && (
                        <div className="mt-6 flex flex-col items-start gap-3">
                            {checkboxFields.map((field) => (
                                <div key={field.name}>
                                    <label
                                        className={`flex cursor-pointer items-center gap-2.5 text-[12px] font-medium ${
                                            isDark ? "text-slate-300" : "text-slate-700"
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={values[field.name] === "true"}
                                            disabled={activeTab === "Transporter" && Boolean(selectedTransporterId)}
                                            onChange={(event) => {
                                                if (activeTab === "Transporter" && selectedTransporterId) return;
                                                if (
                                                    event.target.checked &&
                                                    (
                                                        field.name === "overwriteSubscription" ||
                                                        field.name === "inactiveAfterExpiry"
                                                    )
                                                ) {
                                                    setPendingConfirmation(field);
                                                    return;
                                                }
                                                setValues((current) => ({
                                                    ...current,
                                                    [field.name]: String(event.target.checked),
                                                }));
                                            }}
                                            className="h-4 w-4 rounded border-slate-400 accent-cyan-500 disabled:cursor-not-allowed disabled:opacity-70"
                                        />
                                        {field.label}
                                    </label>
                                </div>
                            ))}
                        </div>
                            )}
                        </>
                    )}
                </div>

                <footer className={`flex shrink-0 flex-col-reverse items-stretch gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-5 ${
                    isDark ? "border-white/[0.08] bg-[#08142e]/70" : "border-slate-200 bg-white"
                }`}>
                    <div className="flex gap-2">
                        {isEditMode ? (
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isSaving}
                                className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition disabled:opacity-60 ${
                                    isDark ? "border-white/[0.08] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                                }`}
                            >
                                Close
                            </button>
                        ) : null}
                        <button type="submit" disabled={isSaving || loadingTransporter || loadingVehicle || (activeTab === "Transporter" && !showTransporterForm) || (activeTab === "Add Device" && !selectedDeviceId)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-[12px] font-semibold transition disabled:opacity-60 ${
                            isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                        }`}>
                            {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {activeTab === "Transporter" || activeTab === "Add Device"
                                ? "Save"
                                : saveTargetByTab[activeTab] && (savedIds[saveTargetByTab[activeTab]] || (activeTab === "Add Vehicle" && vehicleExternalId))
                                    ? "Update"
                                    : "Save"}
                        </button>
                        {activeTab !== "Transporter Access Manage" && (
                            <button type="button" onClick={resetCurrentTab} className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${
                                isDark ? "border-white/[0.08] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                            }`}>
                                Reset
                            </button>
                        )}
                        {!isEditMode && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (activeTabIndex >= visibleTabs.length - 1) return;
                                    if (!vehicleExternalId) {
                                        toast.info("Save the current tab before moving to the next one.");
                                        return;
                                    }
                                    // Optional linking steps can be skipped only after the vehicle itself is saved.
                                    unlockAndGoToNextTab();
                                }}
                                disabled={activeTabIndex === visibleTabs.length - 1 || activeTab === "Add Vehicle"}
                                className={`h-9 rounded-lg border px-4 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                    isDark
                                        ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]"
                                        : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                                }`}
                            >
                                Skip
                            </button>
                        )}
                    </div>
                </footer>
            </form>
            {showAddSensorDialog && (
                <AddSensorForm
                    onClose={() => setShowAddSensorDialog(false)}
                    onSubmit={(sensorValues) => {
                        setValues((current) => ({ ...current, ...sensorValues }));
                        setFormError("");
                        setShowAddSensorDialog(false);
                    }}
                />
            )}
            {showTransporterModal && (
                <AddTransporterDialog
                    isDark={isDark}
                    onClose={() => setShowTransporterModal(false)}
                    onSave={(externalId) => void handleTransporterCreated(externalId)}
                />
            )}
            {showDeviceModal && (
                <AddDeviceDialog
                    isDark={isDark}
                    onClose={() => setShowDeviceModal(false)}
                    onSaved={(externalId) => void applySelectedDevice(externalId)}
                />
            )}
            {pendingConfirmation && (
                <div
                    className="fixed inset-0 z-[810] flex items-center justify-center bg-[#020718]/60 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setPendingConfirmation(null);
                    }}
                >
                    <section
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="transporter-setting-confirm-title"
                        aria-describedby="transporter-setting-confirm-description"
                        className={`w-full max-w-md rounded-2xl border p-5 shadow-[0_24px_80px_rgba(0,0,0,0.5)] ${
                            isDark ? "border-white/[0.10] bg-[#0a1630]" : "border-slate-200 bg-white"
                        }`}
                    >
                        <h3 id="transporter-setting-confirm-title" className={`text-base font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
                            Confirm setting
                        </h3>
                        <p id="transporter-setting-confirm-description" className={`mt-2 text-sm leading-6 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                            {confirmationDescription}
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setPendingConfirmation(null)}
                                className={`h-9 rounded-lg border px-4 text-[12px] font-medium transition ${
                                    isDark ? "border-white/[0.08] text-slate-300 hover:bg-white/[0.04]" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                                }`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (pendingConfirmation) {
                                        setValues((current) => ({ ...current, [pendingConfirmation.name]: "true" }));
                                    }
                                    setPendingConfirmation(null);
                                }}
                                className={`h-9 rounded-lg border px-4 text-[12px] font-semibold transition ${
                                    isDark ? "border-cyan-300/25 bg-cyan-300/[0.10] text-cyan-100 hover:bg-cyan-300/[0.16]" : "border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                                }`}
                            >
                                Save
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}

