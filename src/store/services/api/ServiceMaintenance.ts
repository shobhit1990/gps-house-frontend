import { api } from "../api";
import { Status } from "@/enums/Status";
import type { ServiceMaintenance, CreateServiceMaintenanceRequest, UpdateServiceMaintenanceRequest } from "@/interfaces/ServiceMaintenance";
import { statusChangeBody } from "@/lib/statusPayload";
import { toFormData } from "../utils/formData";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type ServiceMaintenanceApiRecord = Omit<ServiceMaintenance, "externalId"> & { externalId?: string };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const normalizeStatus = (status?: string): Status => {
  const value = String(status ?? "").trim().toLowerCase();
  return value === Status.INACTIVE ? Status.INACTIVE : Status.ACTIVE;
};

const normalizeServiceMaintenance = (record?: ServiceMaintenanceApiRecord | null): ServiceMaintenance => ({
  ...(record ?? {}),
  id: record?.id ?? "",
  externalId: String(record?.externalId ?? record?.id ?? ""),
  serviceName: record?.serviceName ?? "",
  vehicle: record?.vehicle ?? "",
  odometerIntervalEnabled: Boolean(record?.odometerIntervalEnabled),
  engineIntervalEnabled: Boolean(record?.engineIntervalEnabled),
  daysIntervalEnabled: Boolean(record?.daysIntervalEnabled),
  odometerLeftEnabled: Boolean(record?.odometerLeftEnabled),
  engineLeftEnabled: Boolean(record?.engineLeftEnabled),
  daysLeftEnabled: Boolean(record?.daysLeftEnabled),
  updateRecord: Boolean(record?.updateRecord),
  mobile: Boolean(record?.mobile),
  allowVisibilityToDriver: Boolean(record?.allowVisibilityToDriver),
  status: normalizeStatus(record?.status as string | undefined),
});

/** Accepts bare arrays and common `{ data | items | records }` envelopes. */
const unwrapServiceList = (response: unknown): ServiceMaintenanceApiRecord[] => {
  if (Array.isArray(response)) return response;
  const envelope = asRecord(response);
  if (!envelope) return [];
  const nested = envelope.data ?? envelope.items ?? envelope.records ?? envelope.results;
  if (Array.isArray(nested)) return nested as ServiceMaintenanceApiRecord[];
  const nestedRecord = asRecord(nested);
  if (nestedRecord) {
    const inner = nestedRecord.items ?? nestedRecord.records ?? nestedRecord.data ?? nestedRecord.docs;
    if (Array.isArray(inner)) return inner as ServiceMaintenanceApiRecord[];
  }
  return unwrapList(response as ApiEnvelope<ServiceMaintenanceApiRecord[]>);
};

const requireServiceRecord = (response: ApiEnvelope<ServiceMaintenanceApiRecord>): ServiceMaintenanceApiRecord => {
  const record = unwrapResponse(response);
  if (record && typeof record === "object") return record;
  // Some create endpoints only return a success message; keep the mutation fulfilled
  // so LIST invalidation / refetch still runs.
  return { id: "", serviceName: "", vehicle: "" } as ServiceMaintenanceApiRecord;
};

export const serviceMaintenanceApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getServiceMaintenances: builder.query<ServiceMaintenance[], void>({
      query: () => "/serviceMaintenance/getAll",
      transformResponse: (response: unknown) => unwrapServiceList(response).map(normalizeServiceMaintenance),
      providesTags: (result) => [
        { type: "ServiceMaintenance", id: "LIST" },
        ...(result ?? []).map((item) => ({ type: "ServiceMaintenance" as const, id: item.externalId })),
      ],
    }),

    getServiceMaintenanceById: builder.query<ServiceMaintenance, string>({
      query: (externalId) => `/serviceMaintenance/getById/${encodeURIComponent(externalId)}`,
      transformResponse: (response: ApiEnvelope<ServiceMaintenanceApiRecord>) =>
        normalizeServiceMaintenance(requireServiceRecord(response)),
      providesTags: (_result, _error, externalId) => [{ type: "ServiceMaintenance", id: externalId }],
    }),

    getServiceMaintenancesByVehicleId: builder.query<ServiceMaintenance[], string>({
      query: (vehicleId) => `/serviceMaintenance/getByVehicleId/${encodeURIComponent(vehicleId)}`,
      transformResponse: (response: unknown) => unwrapServiceList(response).map(normalizeServiceMaintenance),
      providesTags: (result, _error, vehicleId) => [
        { type: "ServiceMaintenance", id: "LIST" },
        { type: "ServiceMaintenance", id: `VEHICLE-${vehicleId}` },
        ...(result ?? []).map((item) => ({ type: "ServiceMaintenance" as const, id: item.externalId })),
      ],
    }),

    createServiceMaintenance: builder.mutation<ServiceMaintenance, CreateServiceMaintenanceRequest>({
      query: (body) => ({
        url: "/serviceMaintenance",
        method: "POST",
        body: toFormData(body),
      }),
      transformResponse: (response: ApiEnvelope<ServiceMaintenanceApiRecord>) =>
        normalizeServiceMaintenance(requireServiceRecord(response)),
      invalidatesTags: [
        { type: "ServiceMaintenance", id: "LIST" },
      ],
    }),

    updateServiceMaintenance: builder.mutation<ServiceMaintenance, { externalId: string; body: UpdateServiceMaintenanceRequest }>({
      query: ({ externalId, body }) => ({
        url: `/serviceMaintenance/update/${encodeURIComponent(externalId)}`,
        method: "PUT",
        body: toFormData(body),
      }),
      transformResponse: (response: ApiEnvelope<ServiceMaintenanceApiRecord>) =>
        normalizeServiceMaintenance(requireServiceRecord(response)),
      invalidatesTags: (_result, _error, { externalId }) => [
        { type: "ServiceMaintenance", id: externalId },
        { type: "ServiceMaintenance", id: "LIST" },
      ],
    }),

    updateServiceMaintenanceStatus: builder.mutation<
      ServiceMaintenance,
      { externalId: string; status: Status; reason?: string }
    >({
      query: ({ externalId, status, reason }) => ({
        url: `/serviceMaintenance/update/${encodeURIComponent(externalId)}`,
        method: "PUT",
        body: statusChangeBody(status, reason),
      }),
      transformResponse: (response: ApiEnvelope<ServiceMaintenanceApiRecord>) =>
        normalizeServiceMaintenance(requireServiceRecord(response)),
      invalidatesTags: (_result, _error, { externalId }) => [
        { type: "ServiceMaintenance", id: externalId },
        { type: "ServiceMaintenance", id: "LIST" },
      ],
    }),

    deleteServiceMaintenance: builder.mutation<void, string>({
      query: (externalId) => ({
        url: `/serviceMaintenance/delete/${encodeURIComponent(externalId)}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, externalId) => [
        { type: "ServiceMaintenance", id: externalId },
        { type: "ServiceMaintenance", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetServiceMaintenancesQuery,
  useGetServiceMaintenanceByIdQuery,
  useGetServiceMaintenancesByVehicleIdQuery,
  useLazyGetServiceMaintenancesByVehicleIdQuery,
  useCreateServiceMaintenanceMutation,
  useUpdateServiceMaintenanceMutation,
  useUpdateServiceMaintenanceStatusMutation,
  useDeleteServiceMaintenanceMutation,
} = serviceMaintenanceApi;
