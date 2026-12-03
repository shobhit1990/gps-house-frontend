import type { Status } from "@/enums/Status";

export interface CreateVehicleDetailRequest {
	client: string;
	transporter: string;
	/** Vehicle externalId from the vehicle master. */
	vehicle: string;
	ownerName?: string;
	ownedBy?: string;
	vehicleBrand?: string;
	vehicleModel?: string;
	vehicleBody?: string;
	capacity?: number;
	manufactureDate?: string;
	purchaseDate?: string;
	status?: Status;
}

export interface VehicleDetail {
	id: string | number;
	externalId: string;
	client: string;
	clientName: string;
	transporter: string;
	transporterName: string;
	/** Vehicle externalId. */
	vehicle: string;
	/** Registration / plate shown in the table. */
	vehicleNo: string;
	ownerName: string;
	ownedBy: string;
	vehicleBrand: string;
	vehicleModel: string;
	vehicleBody: string;
	capacity: number;
	manufactureDate: string;
	purchaseDate: string;
	status: Status;
	reason: string;
}
