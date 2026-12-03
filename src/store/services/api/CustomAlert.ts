import { api } from "../api";
import type { CreateCustomAlertRequest, CustomAlert, UpdateCustomAlertRequest } from "@/interfaces/CustomAlert";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type CustomAlertApiRecord = Record<string, unknown> & {
  id?: string | number;
  externalId?: string;
};

const asText = (value: unknown): string => {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  return "";
};

const asBoolean = (value: unknown) => value === true || value === "true" || value === 1 || value === "1";

const pickRecord = (value: unknown): CustomAlertApiRecord => {
  if (Array.isArray(value)) return pickRecord(value[0]);
  if (!value || typeof value !== "object") return {};
  const record = value as CustomAlertApiRecord;
  if (record.externalId != null || record.id != null || record.alertName != null) return record;
  if ("data" in record) return pickRecord(record.data);
  return record;
};

const normalizeCustomAlert = (record: CustomAlertApiRecord, index = 0): CustomAlert => ({
  id: record.id ?? index,
  externalId: String(record.externalId ?? record.id ?? ""),
  alertName: asText(record.alertName ?? record.name),
  operation: asText(record.operation),
  value: asText(record.value),
  enableGeofenceRestrictions: asBoolean(record.enableGeofenceRestrictions),
  geofenceSelectType: asText(record.geofenceSelectType) || undefined,
  enableTripRestrictions: asBoolean(record.enableTripRestrictions),
  tripSelectType: asText(record.tripSelectType) || undefined,
  subject: asText(record.subject),
  messageBody: asText(record.messageBody ?? record.message),
  mobile: asBoolean(record.mobile),
  createdAt: asText(record.createdAt) || undefined,
  updatedAt: asText(record.updatedAt) || undefined,
});

export const customAlertApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getCustomAlerts: builder.query<CustomAlert[], void>({
      query: () => "/customAlert/getAll",
      transformResponse: (response: ApiEnvelope<CustomAlertApiRecord[]>) =>
        unwrapList(response).map(normalizeCustomAlert),
      providesTags: (result) => [
        { type: "CustomAlerts", id: "LIST" },
        ...(result ?? []).map((item) => ({ type: "CustomAlerts" as const, id: item.externalId })),
      ],
    }),

    getCustomAlertById: builder.query<CustomAlert, string>({
      query: (externalId) => `/customAlert/getById/${encodeURIComponent(externalId)}`,
      transformResponse: (response: ApiEnvelope<CustomAlertApiRecord>) =>
        normalizeCustomAlert(pickRecord(unwrapResponse(response))),
      providesTags: (_result, _error, externalId) => [{ type: "CustomAlerts", id: externalId }],
    }),

    createCustomAlert: builder.mutation<CustomAlert, CreateCustomAlertRequest>({
      query: (body) => ({
        url: "/customAlert",
        method: "POST",
        body,
      }),
      transformResponse: (response: ApiEnvelope<CustomAlertApiRecord>) =>
        normalizeCustomAlert(pickRecord(unwrapResponse(response))),
      invalidatesTags: [{ type: "CustomAlerts", id: "LIST" }],
    }),

    updateCustomAlert: builder.mutation<CustomAlert, { externalId: string; body: UpdateCustomAlertRequest }>({
      query: ({ externalId, body }) => ({
        url: `/customAlert/update/${encodeURIComponent(externalId)}`,
        method: "PUT",
        body,
      }),
      transformResponse: (response: ApiEnvelope<CustomAlertApiRecord>) =>
        normalizeCustomAlert(pickRecord(unwrapResponse(response))),
      invalidatesTags: (_result, _error, { externalId }) => [
        { type: "CustomAlerts", id: externalId },
        { type: "CustomAlerts", id: "LIST" },
      ],
    }),

    deleteCustomAlert: builder.mutation<void, string>({
      query: (externalId) => ({
        url: `/customAlert/delete/${encodeURIComponent(externalId)}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, externalId) => [
        { type: "CustomAlerts", id: externalId },
        { type: "CustomAlerts", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetCustomAlertsQuery,
  useGetCustomAlertByIdQuery,
  useCreateCustomAlertMutation,
  useUpdateCustomAlertMutation,
  useDeleteCustomAlertMutation,
} = customAlertApi;
