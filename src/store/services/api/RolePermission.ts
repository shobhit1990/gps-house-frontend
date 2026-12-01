import { api } from "../api";
import type {
	CreateRolePermissionRequest,
	RolePermissionListParams,
	RolePermissionRecord,
	UpdateRolePermissionRequest,
} from "@/interfaces/RolePermission";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type RolePermissionApiRecord = {
	id?: string | number;
	externalId?: string;
	roleId?: string;
	role?: { id?: string | number; externalId?: string };
	menuItemId?: string;
	menuItem?: { id?: string | number; externalId?: string };
	view?: boolean;
	add?: boolean;
	edit?: boolean;
	delete?: boolean;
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

const normalizeRolePermission = (record: RolePermissionApiRecord): RolePermissionRecord => {
	const id = String(record.externalId ?? record.id ?? "");
	return {
		id,
		externalId: id,
		roleId: record.roleId ? String(record.roleId) : refId(record.role),
		menuItemId: record.menuItemId ? String(record.menuItemId) : refId(record.menuItem),
		view: Boolean(record.view),
		add: Boolean(record.add),
		edit: Boolean(record.edit),
		delete: Boolean(record.delete),
	};
};

const unwrapRolePermissionList = (response: unknown): RolePermissionApiRecord[] => {
	if (Array.isArray(response)) return response;
	const envelope = asRecord(response);
	if (!envelope) return [];
	const nested = envelope.data ?? envelope.items ?? envelope.records ?? envelope.results;
	if (Array.isArray(nested)) return nested as RolePermissionApiRecord[];
	const nestedRecord = asRecord(nested);
	if (nestedRecord) {
		const inner = nestedRecord.items ?? nestedRecord.records ?? nestedRecord.data;
		if (Array.isArray(inner)) return inner as RolePermissionApiRecord[];
	}
	return unwrapList(response as ApiEnvelope<RolePermissionApiRecord[]>);
};

export const rolePermissionApi = api.injectEndpoints({
	endpoints: (builder) => ({
		getRolePermissions: builder.query<RolePermissionRecord[], RolePermissionListParams | void>({
			query: (params) => ({
				url: "/role-permissions",
				params: {
					...(params?.roleId ? { roleId: params.roleId } : {}),
				},
			}),
			transformResponse: (response: unknown) =>
				unwrapRolePermissionList(response).map(normalizeRolePermission),
			providesTags: (result) => [
				{ type: "RolePermissions" as const, id: "LIST" },
				...(result ?? []).map((item) => ({ type: "RolePermissions" as const, id: item.externalId })),
			],
		}),

		createRolePermission: builder.mutation<RolePermissionRecord, CreateRolePermissionRequest>({
			query: (body) => ({
				url: "/role-permissions",
				method: "POST",
				body,
			}),
			transformResponse: (response: ApiEnvelope<RolePermissionApiRecord>) =>
				normalizeRolePermission(unwrapResponse(response) ?? {}),
			invalidatesTags: [{ type: "RolePermissions", id: "LIST" }],
		}),

		updateRolePermission: builder.mutation<
			RolePermissionRecord,
			{ externalId: string; body: UpdateRolePermissionRequest }
		>({
			query: ({ externalId, body }) => ({
				url: `/role-permissions/${encodeURIComponent(externalId)}`,
				method: "PUT",
				body,
			}),
			transformResponse: (response: ApiEnvelope<RolePermissionApiRecord>) =>
				normalizeRolePermission(unwrapResponse(response) ?? {}),
			invalidatesTags: (_result, _error, { externalId }) => [
				{ type: "RolePermissions", id: externalId },
				{ type: "RolePermissions", id: "LIST" },
			],
		}),

		deleteRolePermission: builder.mutation<void, string>({
			query: (externalId) => ({
				url: `/role-permissions/${encodeURIComponent(externalId)}`,
				method: "DELETE",
			}),
			invalidatesTags: (_result, _error, externalId) => [
				{ type: "RolePermissions", id: externalId },
				{ type: "RolePermissions", id: "LIST" },
			],
		}),
	}),
	overrideExisting: false,
});

export const {
	useGetRolePermissionsQuery,
	useCreateRolePermissionMutation,
	useUpdateRolePermissionMutation,
	useDeleteRolePermissionMutation,
} = rolePermissionApi;
