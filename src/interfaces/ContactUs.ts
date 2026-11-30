import { Status } from "@/enums/Status";

export interface ContactUsApiRecord {
	id?: string | number;
	externalId?: string;
	name?: string;
	mobile?: string;
	email?: string;
	status?: string;
	reason?: string;
	createdAt?: string;
	updatedAt?: string;
}

export interface ContactUs {
	id?: string | number;
	externalId: string;
	name: string;
	mobile: string;
	email: string;
	status: Status;
	reason?: string;
	createdAt?: string;
	updatedAt?: string;
}

export interface CreateContactUsRequest {
	name: string;
	mobile: string;
	email: string;
}

export type UpdateContactUsRequest = CreateContactUsRequest & {
	externalId: string;
};

export interface UpdateContactUsStatusRequest {
	externalId: string;
	status: Status;
	reason?: string;
}

export interface DeleteContactUsResponse {
	success: boolean;
	id: string | number;
}
