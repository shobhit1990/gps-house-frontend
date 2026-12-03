/** Geofence restriction options for Add Alert → Custom Alert. */
export enum GeofenceSelectType {
  INSIDE_ANY = "INSIDE Any Geofence",
  OUTSIDE_ANY = "OUTSIDE Any Geofence",
}

export const geofenceSelectTypeOptions = Object.values(GeofenceSelectType).map((value) => ({
  value,
  label: value,
}));
