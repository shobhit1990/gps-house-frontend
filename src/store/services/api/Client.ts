import { api } from "../api";
import type { Client, CreateClientRequest, UpdateClientRequest } from "@/interfaces/Client";
import { languageLabel, refId, timezoneLabel } from "@/lib/masterRef";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type ClientApiRecord = Omit<Client, "externalId" | "companyName" | "userName" | "owner_name" | "timezone" | "language" | "vehicle_count" | "vehicleCount"> & {
  externalId?: string;
  companyName?: string;
  company?: string;
  userName?: string;
  username?: string;
  owner_name?: string;
  ownerName?: string;
  timezone?: unknown;
  language?: unknown;
  vehicle_count?: number | string | null;
  vehicleCount?: number | string | null;
  maxVehicleCount?: number | string | null;
};

const namedRef = (id: string, label: string): { id: string; name?: string } => ({
  id: id || label,
  name: label && label !== id ? label : undefined,
});

const asOptionalText = (value: unknown): string | undefined => {
  if (value == null || value === "") return undefined;
  return String(value).trim() || undefined;
};

const asOptionalCount = (value: unknown): number | undefined => {
  if (value == null || value === "") return undefined;
  const count = Number(value);
  return Number.isFinite(count) ? count : undefined;
};

const normalizeClient = (record: ClientApiRecord): Client => {
  const timezone = namedRef(refId(record.timezone), timezoneLabel(record.timezone));
  const language = namedRef(refId(record.language), languageLabel(record.language));
  const vehicleCount = asOptionalCount(record.vehicle_count ?? record.vehicleCount ?? record.maxVehicleCount);
  return {
  ...record,
  companyName: record.companyName ?? record.company ?? "",
  userName: record.userName ?? record.username ?? "",
  owner_name: record.owner_name ?? record.ownerName ?? "",
  timezone: timezone.id,
  timezoneName: timezone.name,
  language: language.id,
  languageName: language.name,
  // API sometimes returns phone as a number — keep it string for forms / .trim().
  phone: asOptionalText(record.phone),
  name: asOptionalText(record.name),
  email: asOptionalText(record.email),
  address: asOptionalText(record.address),
  domain: asOptionalText(record.domain),
  vehicle_count: vehicleCount,
  vehicleCount,
  externalId: String(record?.externalId ?? record?.id ?? ""),
};
};

export const clientApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getClients: builder.query<Client[], void>({
      query: () => "/client/getAll",
      transformResponse: (response: ApiEnvelope<ClientApiRecord[]>) => unwrapList(response).map(normalizeClient),
      providesTags: (result) => [
        { type: "Clients", id: "LIST" },
        ...(result ?? []).map((item) => ({ type: "Clients" as const, id: item.externalId })),
      ],
    }),

    getClientById: builder.query<Client, string>({
      query: (externalId) => `/client/get-by-id/${externalId}`,
      transformResponse: (response: ApiEnvelope<ClientApiRecord>) => normalizeClient(unwrapResponse(response)),
      providesTags: (_result, _error, externalId) => [{ type: "Clients", id: externalId }],
    }),

    createClient: builder.mutation<Client, CreateClientRequest>({
      query: (body) => ({
        url: "/client",
        method: "POST",
        body,
      }),
      transformResponse: (response: ApiEnvelope<ClientApiRecord>) => normalizeClient(unwrapResponse(response)),
      invalidatesTags: [{ type: "Clients", id: "LIST" }],
    }),

    updateClient: builder.mutation<Client, { externalId: string; body: UpdateClientRequest }>({
      query: ({ externalId, body }) => ({
        url: `/client/update/${externalId}`,
        method: "PUT",
        body,
      }),
      transformResponse: (response: ApiEnvelope<ClientApiRecord>) => normalizeClient(unwrapResponse(response)),
      invalidatesTags: (_result, _error, { externalId }) => [
        { type: "Clients", id: externalId },
        { type: "Clients", id: "LIST" },
      ],
    }),

    deleteClient: builder.mutation<void, string>({
      query: (externalId) => ({
        url: `/client/delete/${externalId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, externalId) => [
        { type: "Clients", id: externalId },
        { type: "Clients", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetClientsQuery,
  useGetClientByIdQuery,
  useLazyGetClientByIdQuery,
  useCreateClientMutation,
  useUpdateClientMutation,
  useDeleteClientMutation,
} = clientApi;
