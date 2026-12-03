import { api } from "../api";
import type { AlertTypeRecord, CreateAlertTypeRequest, UpdateAlertTypeRequest } from "@/interfaces/AlertType";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type AlertTypeApiRecord = Record<string, unknown> & {
  id?: string | number;
  externalId?: string;
  alertTypes?: unknown;
  alertType?: unknown;
  mobile?: unknown;
};

const asText = (value: unknown): string => {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return asText(record.alertType ?? record.alertName ?? record.name ?? record.label ?? record.externalId ?? record.id);
  }
  return "";
};

const asBoolean = (value: unknown) => value === true || value === "true" || value === 1 || value === "1";

const namesFrom = (record: AlertTypeApiRecord): string[] => {
  if (Array.isArray(record.alertTypes)) {
    return record.alertTypes.map(asText).filter(Boolean);
  }
  const single = asText(record.alertType ?? record.name);
  return single ? [single] : [];
};

const pickRecord = (value: unknown): AlertTypeApiRecord => {
  if (Array.isArray(value)) return pickRecord(value[0]);
  if (!value || typeof value !== "object") return {};
  const record = value as AlertTypeApiRecord;
  if (record.externalId != null || record.id != null || record.alertTypes != null || record.alertType != null) {
    return record;
  }
  if ("data" in record) return pickRecord(record.data);
  return record;
};

const normalizeAlertType = (record: AlertTypeApiRecord, index = 0): AlertTypeRecord => ({
  id: (record.id as string | number | undefined) ?? index,
  externalId: String(record.externalId ?? record.id ?? ""),
  alertTypes: namesFrom(record),
  mobile: asBoolean(record.mobile),
});

export const alertTypeApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getAlertTypes: builder.query<AlertTypeRecord[], void>({
      query: () => "/addAlert/getAll",
      transformResponse: (response: ApiEnvelope<AlertTypeApiRecord[]>) =>
        unwrapList(response).map(normalizeAlertType),
      providesTags: (result) => [
        { type: "AlertTypes", id: "LIST" },
        ...(result ?? []).map((item) => ({ type: "AlertTypes" as const, id: item.externalId })),
      ],
    }),

    getAlertTypeById: builder.query<AlertTypeRecord, string>({
      query: (externalId) => `/addAlert/getById/${encodeURIComponent(externalId)}`,
      transformResponse: (response: ApiEnvelope<AlertTypeApiRecord>) =>
        normalizeAlertType(pickRecord(unwrapResponse(response))),
      providesTags: (_result, _error, externalId) => [{ type: "AlertTypes", id: externalId }],
    }),

    createAlertType: builder.mutation<AlertTypeRecord, CreateAlertTypeRequest>({
      query: (body) => ({
        url: "/addAlert",
        method: "POST",
        body,
      }),
      transformResponse: (response: ApiEnvelope<AlertTypeApiRecord>) =>
        normalizeAlertType(pickRecord(unwrapResponse(response))),
      invalidatesTags: [{ type: "AlertTypes", id: "LIST" }],
    }),

    updateAlertType: builder.mutation<AlertTypeRecord, { externalId: string; body: UpdateAlertTypeRequest }>({
      query: ({ externalId, body }) => ({
        url: `/addAlert/update/${encodeURIComponent(externalId)}`,
        method: "PUT",
        body,
      }),
      transformResponse: (response: ApiEnvelope<AlertTypeApiRecord>) =>
        normalizeAlertType(pickRecord(unwrapResponse(response))),
      invalidatesTags: (_result, _error, { externalId }) => [
        { type: "AlertTypes", id: externalId },
        { type: "AlertTypes", id: "LIST" },
      ],
    }),

    deleteAlertType: builder.mutation<void, string>({
      query: (externalId) => ({
        url: `/addAlert/delete/${encodeURIComponent(externalId)}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, externalId) => [
        { type: "AlertTypes", id: externalId },
        { type: "AlertTypes", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetAlertTypesQuery,
  useGetAlertTypeByIdQuery,
  useCreateAlertTypeMutation,
  useUpdateAlertTypeMutation,
  useDeleteAlertTypeMutation,
} = alertTypeApi;
