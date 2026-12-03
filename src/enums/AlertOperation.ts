/** Condition operations for Add Alert → Custom Alert. Values match the custom alert API. */
export enum AlertOperation {
  EQUAL = "Equal",
  NOT_EQUAL = "Not Equal",
  GREATER_THAN = "Greater Than",
  LESS_THAN = "Less Than",
  GREATER_THAN_OR_EQUAL = "Greater Than or Equal",
  LESS_THAN_OR_EQUAL = "Less Than or Equal",
}

export const alertOperationOptions = [
  { value: AlertOperation.EQUAL, label: "Equal (=)" },
  { value: AlertOperation.NOT_EQUAL, label: "Not Equal (!=)" },
  { value: AlertOperation.GREATER_THAN, label: "Greater Than (>)" },
  { value: AlertOperation.LESS_THAN, label: "Less Than (<)" },
  { value: AlertOperation.GREATER_THAN_OR_EQUAL, label: "Greater Than or Equal (>=)" },
  { value: AlertOperation.LESS_THAN_OR_EQUAL, label: "Less Than or Equal (<=)" },
];
