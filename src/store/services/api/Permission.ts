import { api } from "../api";
import type {
	CreateUserPermissionRequest,
	UpdateUserPermissionRequest,
	UserPermissionListParams,
	UserPermissionRecord,
} from "@/interfaces/Permission";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type PermissionApiRecord = {
	id?: string | number;
	externalId?: string;
	userId?: string;
	user?: { id?: string | number; externalId?: string };
	menuItemId?: string;
	menuItem?: { id?: string | number; externalId?: string };
	view?: boolean;
	add?: boolean;
	edit?: boolean;
	delete?: boolean;
	filter?: boolean;
	print?: boolean;
	excel?: boolean;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
	value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;

const refId = (value: unknown): string => {
	if (value == null || value === "") return "";
	if (typeof value === "string" || typeof value === "number") return String(value);
	const record = asRecord(value);
	if (!record) return "";
	const id = record.externalId ?? record.id;
	return id == null ? "" : String(id);
};

const normalizePermission = (record: PermissionApiRecord): UserPermissionRecord => {
	const id = String(record.externalId ?? record.id ?? "");
	return {
		id,
		externalId: id,
		userId: record.userId ? String(record.userId) : refId(record.user),
		menuItemId: record.menuItemId ? String(record.menuItemId) : refId(record.menuItem),
		view: Boolean(record.view),
		add: Boolean(record.add),
		edit: Boolean(record.edit),
		delete: Boolean(record.delete),
		filter: Boolean(record.filter),
		print: Boolean(record.print),
		excel: Boolean(record.excel),
	};
};

const unwrapPermissionList = (response: unknown): PermissionApiRecord[] => {
	if (Array.isArray(response)) return response;
	const envelope = asRecord(response);
	if (!envelope) return [];
	const nested = envelope.data ?? envelope.items ?? envelope.records ?? envelope.results;
	if (Array.isArray(nested)) return nested as PermissionApiRecord[];
	const nestedRecord = asRecord(nested);
	if (nestedRecord) {
		const inner = nestedRecord.items ?? nestedRecord.records ?? nestedRecord.data;
		if (Array.isArray(inner)) return inner as PermissionApiRecord[];
	}
	return unwrapList(response as ApiEnvelope<PermissionApiRecord[]>);
};

export const permissionApi = api.injectEndpoints({
	endpoints: (builder) => ({
		getUserPermissions: builder.query<UserPermissionRecord[], UserPermissionListParams | void>({
			query: (params) => ({
				url: "/permissions",
				params: {
					page: params?.page ?? 1,
					limit: params?.limit ?? 1000,
					...(params?.userId ? { userId: params.userId } : {}),
				},
			}),
			transformResponse: (response: unknown) => unwrapPermissionList(response).map(normalizePermission),
			providesTags: (result) => [
				{ type: "Permissions" as const, id: "LIST" },
				...(result ?? []).map((item) => ({ type: "Permissions" as const, id: item.externalId })),
			],
		}),

		getUserPermissionById: builder.query<UserPermissionRecord, string>({
			query: (externalId) => `/permissions/${encodeURIComponent(externalId)}`,
			transformResponse: (response: ApiEnvelope<PermissionApiRecord>) =>
				normalizePermission(unwrapResponse(response) ?? {}),
			providesTags: (_result, _error, externalId) => [{ type: "Permissions", id: externalId }],
		}),

		createUserPermission: builder.mutation<UserPermissionRecord, CreateUserPermissionRequest>({
			query: (body) => ({
				url: "/permissions",
				method: "POST",
				body,
			}),
			transformResponse: (response: ApiEnvelope<PermissionApiRecord>) =>
				normalizePermission(unwrapResponse(response) ?? {}),
			invalidatesTags: [{ type: "Permissions", id: "LIST" }],
		}),

		updateUserPermission: builder.mutation<
			UserPermissionRecord,
			{ externalId: string; body: UpdateUserPermissionRequest }
		>({
			query: ({ externalId, body }) => ({
				url: `/permissions/${encodeURIComponent(externalId)}`,
				method: "PUT",
				body,
			}),
			transformResponse: (response: ApiEnvelope<PermissionApiRecord>) =>
				normalizePermission(unwrapResponse(response) ?? {}),
			invalidatesTags: (_result, _error, { externalId }) => [
				{ type: "Permissions", id: externalId },
				{ type: "Permissions", id: "LIST" },
			],
		}),

		deleteUserPermission: builder.mutation<void, string>({
			query: (externalId) => ({
				url: `/permissions/${encodeURIComponent(externalId)}`,
				method: "DELETE",
			}),
			invalidatesTags: (_result, _error, externalId) => [
				{ type: "Permissions", id: externalId },
				{ type: "Permissions", id: "LIST" },
			],
		}),
	}),
	overrideExisting: false,
});

export const {
	useGetUserPermissionsQuery,
	useGetUserPermissionByIdQuery,
	useCreateUserPermissionMutation,
	useUpdateUserPermissionMutation,
	useDeleteUserPermissionMutation,
} = permissionApi;
