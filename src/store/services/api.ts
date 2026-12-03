import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQueryWithInterceptor } from "./utils/baseQuery";

/** Shared API shell — domain endpoints are added with `api.injectEndpoints` in ./api/*. */
export const api = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithInterceptor,
  tagTypes: ["Auth", "Master", "Owners", "Roles", "Clients", "Transporters", "Vehicles", "VehicleDetails", "VehicleLiveTracking", "VehicleHistoryTracking", "VehicleLogReports", "TravelSummaryReports", "StoppageSummaryReports", "DriverAssignmentReports", "DistanceReports", "IdleSummaryReports", "SpeedVsDistanceReports", "StatusReports", "SensorReports", "SendCommandLogReports", "RideReports", "RegisterMobileReports", "SimTrackingReports", "AnalyticsDashboard", "Devices", "DeviceTypes", "GeoTypes","ExpenseTypes", "Licenses", "Inventory", "PaymentDetails", "BillingDetails", "Technicians", "DriverDetails", "JobSheets", "Groups", "Users", "Trips", "TripDetails", "TripEvents", "TripEventDetails", "Alerts", "AlertTypes", "CustomAlerts", "ServiceMaintenance", "ParkedSchedules", "Announcements", "RaiseTickets", "VehicleConfigs", "Expenses", "PoiReports", "GeofenceReports", "Menus", "Geofences", "TransferCoins", "Policies", "ContactUs", "Permissions", "RolePermissions"],
  endpoints: () => ({}),
});

export { authApi, useRefreshTokenMutation } from "./api/auth";
export { useLoginMutation } from "./api/login";
