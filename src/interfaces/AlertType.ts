export interface CreateAlertTypeRequest {
  alertTypes: string[];
  mobile: boolean;
}

export type UpdateAlertTypeRequest = Partial<CreateAlertTypeRequest>;

export interface AlertTypeRecord {
  id: string | number;
  externalId: string;
  alertTypes: string[];
  mobile: boolean;
}
