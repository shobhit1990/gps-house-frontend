export type InventoryStatus = "active" | "inactive";

export interface BulkUploadInventoryRequest {
	assignType: string;
	inventoryType: string;
	file: File;
	/** Present when assignType is client. */
	client?: string;
	/** Present when assignType is technician. */
	technician?: string;
}

export interface CreateInventoryRequest {
	inventoryType: string;
	imei: string;
	simNumber: string;
	simOperator: string;
	/** Optional — omit when empty; API requires exactly 24 digits if sent. */
	secondarySimNumber?: string;
	secondarySimOperator?: string;
	deviceType: string;
	assignType: string;
	/** Only when assignType is client. Omit for a technician assignment. */
	client?: string;
	/** Only when assignType is technician. Omit for a client assignment. */
	technician?: string;
	password?: string;
	ignitionWireConnected: boolean;
	airConditionWireConnected: boolean;
	analogSensor: boolean;
	status: InventoryStatus;
	reason: string;
}

export type UpdateInventoryRequest = Partial<CreateInventoryRequest>;

export interface Inventory extends Omit<CreateInventoryRequest, "client" | "technician"> {
	id?: string | number;
	externalId: string;
	client: string;
	technician?: string | null;
	/** Resolved display labels from nested API refs (when present). */
	clientName?: string;
	technicianName?: string;
	deviceTypeName?: string;
	createdAt?: string;
	updatedAt?: string;
}
