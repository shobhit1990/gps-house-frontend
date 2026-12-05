import { api } from "../api";
import { Status } from "@/enums/Status";
import type { CreateVehicleDetailRequest, VehicleDetail } from "@/interfaces/VehicleDetail";
import { normalizeReason } from "@/lib/statusPayload";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

type NestedParty =
	| string
	| number
	| {
			id?: string | number;
			externalId?: string;
			name?: string;
			companyName?: string;
			vehicle?: string;
			vehicleNo?: string;
			vehicleNickname?: string;
	  }
	| null
	| undefined;

type VehicleDetailApiRecord = {
	id?: string | number;
	externalId?: string;
	client?: NestedParty;
	transporter?: NestedParty;
	vehicle?: NestedParty;
	vehicleNo?: string;
	ownerName?: string;
	ownedBy?: string;
	vehicleBrand?: string;
	vehicleModel?: string;
	vehicleBody?: string;
	capacity?: number | string;
	manufactureDate?: string;
	purchaseDate?: string;
	status?: Status | string;
	reason?: string | null;
	active?: boolean;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
	value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const asId = (value: NestedParty): string => {
	if (value == null || value === "") return "";
	if (typeof value === "string" || typeof value === "number") return String(value).trim();
	return String(value.externalId ?? value.id ?? "").trim();
};

const asPartyName = (value: NestedParty): string => {
	if (value == null || value === "") return "";
	if (typeof value === "string" || typeof value === "number") return String(value).trim();
	return (value.name ?? value.companyName ?? "").trim();
};

const asVehicleNo = (value: NestedParty): string => {
	if (!value || typeof value === "string" || typeof value === "number") return "";
	return (
		value.vehicle?.trim() ||
		value.vehicleNo?.trim() ||
		value.vehicleNickname?.trim() ||
		value.name?.trim() ||
		""
	);
};

const normalizeStatus = (status?: string, active?: boolean): Status => {
	const value = String(status ?? "").trim().toLowerCase();
	if (value === Status.INACTIVE || value === "inactive") return Status.INACTIVE;
	if (value === Status.ACTIVE || value === "active") return Status.ACTIVE;
	if (typeof active === "boolean") return active ? Status.ACTIVE : Status.INACTIVE;
	return Status.ACTIVE;
};

const dayValue = (value?: string) => (value ? String(value).slice(0, 10) : "");

const normalizeVehicleDetail = (record: VehicleDetailApiRecord): VehicleDetail => {
	const vehicleId = asId(record.vehicle);
	const plate = asVehicleNo(record.vehicle) || String(record.vehicleNo ?? "").trim();
	return {
		id: record.id ?? "",
		externalId: String(record.externalId ?? record.id ?? ""),
		client: asId(record.client),
		clientName: asPartyName(record.client),
		transporter: asId(record.transporter),
		transporterName: asPartyName(record.transporter),
		vehicle: vehicleId || plate,
		vehicleNo: plate || vehicleId,
		ownerName: record.ownerName ?? "",
		ownedBy: record.ownedBy ?? "",
		vehicleBrand: record.vehicleBrand ?? "",
		vehicleModel: record.vehicleModel ?? "",
		vehicleBody: record.vehicleBody ?? "",
		capacity: Number(record.capacity ?? 0) || 0,
		manufactureDate: dayValue(record.manufactureDate),
		purchaseDate: dayValue(record.purchaseDate),
		status: normalizeStatus(record.status, record.active),
		reason: normalizeReason(record.reason),
	};
};

const unwrapVehicleDetailList = (response: unknown): VehicleDetailApiRecord[] => {
	if (Array.isArray(response)) return response as VehicleDetailApiRecord[];
	const envelope = asRecord(response);
	if (!envelope) return [];
	const nested = envelope.data ?? envelope.items ?? envelope.records ?? envelope.results;
	if (Array.isArray(nested)) return nested as VehicleDetailApiRecord[];
	const nestedRecord = asRecord(nested);
	if (nestedRecord) {
		const inner = nestedRecord.items ?? nestedRecord.records ?? nestedRecord.data ?? nestedRecord.docs;
		if (Array.isArray(inner)) return inner as VehicleDetailApiRecord[];
	}
	return unwrapList(response as ApiEnvelope<VehicleDetailApiRecord[]>);
};

const normalizeCreateResponse = (response: ApiEnvelope<VehicleDetailApiRecord>): VehicleDetail => {
	const record = unwrapResponse(response);
	if (record && typeof record === "object") return normalizeVehicleDetail(record);
	return normalizeVehicleDetail({ id: "" });
};

export const vehicleDetailApi = api.injectEndpoints({
	endpoints: (builder) => ({
		getVehicleDetails: builder.query<VehicleDetail[], void>({
			query: () => "/vehicleDetail/getAll",
			transformResponse: (response: unknown) => unwrapVehicleDetailList(response).map(normalizeVehicleDetail),
			providesTags: (result) => [
				{ type: "VehicleDetails", id: "LIST" },
				...(result ?? []).map((item) => ({ type: "VehicleDetails" as const, id: item.externalId })),
			],
		}),

		createVehicleDetail: builder.mutation<VehicleDetail, CreateVehicleDetailRequest>({
			query: (body) => ({
				url: "/vehicleDetail",
				method: "POST",
				body,
			}),
			transformResponse: normalizeCreateResponse,
			invalidatesTags: [{ type: "VehicleDetails", id: "LIST" }],
		}),

		deleteVehicleDetail: builder.mutation<void, string>({
			query: (externalId) => ({
				url: `/vehicleDetail/delete/${encodeURIComponent(externalId)}`,
				method: "DELETE",
			}),
			invalidatesTags: (_result, _error, externalId) => [
				{ type: "VehicleDetails", id: externalId },
				{ type: "VehicleDetails", id: "LIST" },
				{ type: "Vehicles", id: "LIST" },
			],
		}),
	}),
	overrideExisting: false,
});

export const { useGetVehicleDetailsQuery, useCreateVehicleDetailMutation, useDeleteVehicleDetailMutation } = vehicleDetailApi;
