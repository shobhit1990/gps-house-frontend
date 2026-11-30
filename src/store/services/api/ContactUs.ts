import { api } from "../api";
import { Status } from "@/enums/Status";
import type {
	ContactUs,
	ContactUsApiRecord,
	CreateContactUsRequest,
	DeleteContactUsResponse,
	UpdateContactUsRequest,
	UpdateContactUsStatusRequest,
} from "@/interfaces/ContactUs";
import { normalizeReason, statusChangeBody } from "@/lib/statusPayload";
import { unwrapList, unwrapResponse, type ApiEnvelope } from "../utils/unwrapResponse";

function normalizeContactUs(record: ContactUsApiRecord): ContactUs {
	const status = record.status?.toLowerCase();
	return {
		id: record.id,
		externalId: String(record.externalId ?? record.id ?? ""),
		name: record.name ?? "",
		mobile: record.mobile ?? "",
		email: record.email ?? "",
		status: Object.values(Status).includes(status as Status) ? (status as Status) : Status.ACTIVE,
		reason: normalizeReason(record.reason) || undefined,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
	};
}

function requireContactUs(response: ApiEnvelope<ContactUsApiRecord>): ContactUsApiRecord {
	const record = unwrapResponse(response);
	if (!record) throw new Error("The contact response was empty.");
	return record;
}

export const contactUsApi = api.injectEndpoints({
	endpoints: (builder) => ({
		getContacts: builder.query<ContactUs[], void>({
			query: () => "/contactUs/getAll",
			transformResponse: (response: ApiEnvelope<ContactUsApiRecord[]>) =>
				unwrapList(response).map(normalizeContactUs),
			providesTags: (result) => [
				{ type: "ContactUs", id: "LIST" },
				...(result ?? []).map((item) => ({ type: "ContactUs" as const, id: item.externalId })),
			],
		}),

		getContactById: builder.query<ContactUs, string>({
			query: (externalId) => `/contactUs/getById/${encodeURIComponent(externalId)}`,
			transformResponse: (response: ApiEnvelope<ContactUsApiRecord>) =>
				normalizeContactUs(requireContactUs(response)),
			providesTags: (_result, _error, externalId) => [{ type: "ContactUs", id: externalId }],
		}),

		createContact: builder.mutation<ContactUs, CreateContactUsRequest>({
			query: (body) => ({
				url: "/contactUs/",
				method: "POST",
				body,
			}),
			transformResponse: (response: ApiEnvelope<ContactUsApiRecord>) =>
				normalizeContactUs(requireContactUs(response)),
			invalidatesTags: [{ type: "ContactUs", id: "LIST" }],
		}),

		updateContact: builder.mutation<ContactUs, UpdateContactUsRequest>({
			query: ({ externalId, name, mobile, email }) => ({
				url: `/contactUs/update/${encodeURIComponent(externalId)}`,
				method: "PUT",
				body: { name, mobile, email },
			}),
			transformResponse: (response: ApiEnvelope<ContactUsApiRecord>) =>
				normalizeContactUs(requireContactUs(response)),
			invalidatesTags: (_result, _error, { externalId }) => [
				{ type: "ContactUs", id: externalId },
				{ type: "ContactUs", id: "LIST" },
			],
		}),

		updateContactStatus: builder.mutation<ContactUs, UpdateContactUsStatusRequest>({
			query: ({ externalId, status, reason }) => ({
				url: `/contactUs/update/${encodeURIComponent(externalId)}`,
				method: "PUT",
				body: statusChangeBody(status, reason),
			}),
			transformResponse: (response: ApiEnvelope<ContactUsApiRecord>) =>
				normalizeContactUs(requireContactUs(response)),
			invalidatesTags: (_result, _error, { externalId }) => [
				{ type: "ContactUs", id: externalId },
				{ type: "ContactUs", id: "LIST" },
			],
		}),

		deleteContact: builder.mutation<DeleteContactUsResponse, string>({
			query: (externalId) => ({
				url: `/contactUs/delete/${encodeURIComponent(externalId)}`,
				method: "DELETE",
			}),
			invalidatesTags: (_result, _error, externalId) => [
				{ type: "ContactUs", id: externalId },
				{ type: "ContactUs", id: "LIST" },
			],
		}),
	}),
	overrideExisting: false,
});

export const {
	useGetContactsQuery,
	useGetContactByIdQuery,
	useCreateContactMutation,
	useUpdateContactMutation,
	useUpdateContactStatusMutation,
	useDeleteContactMutation,
} = contactUsApi;
