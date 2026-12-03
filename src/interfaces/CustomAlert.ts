export interface CreateCustomAlertRequest {
  alertName: string;
  operation: string;
  value: string;
  enableGeofenceRestrictions: boolean;
  geofenceSelectType?: string;
  enableTripRestrictions: boolean;
  tripSelectType?: string;
  subject: string;
  messageBody: string;
  mobile: boolean;
}

export type UpdateCustomAlertRequest = Partial<CreateCustomAlertRequest>;

export interface CustomAlert extends CreateCustomAlertRequest {
  id: string | number;
  externalId: string;
  createdAt?: string;
  updatedAt?: string;
}
