import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { api, authApi } from "./services/api";
import "./services/api/BillingDetails";
import "./services/api/Client";
import "./services/api/CoinBanking";
import "./services/api/ExpenseReport";
import "./services/api/PoiReport";
import "./services/api/Group";
import "./services/api/JobSheet";
import "./services/api/License";
import "./services/api/Master";
import "./services/api/Menu";
import "./services/api/Owner";
import "./services/api/PaymentDetails";
import "./services/api/Permission";
import "./services/api/Policy";
import "./services/api/ContactUs";
import "./services/api/Role";
import "./services/api/RolePermission";
import "./services/api/Technician";
import "./services/api/Transporter";
import "./services/api/User";
import "./services/api/Vehicle";
import "./services/api/VehicleDetail";
import "./services/api/VehicleHistoryTracking";
import "./services/api/VehicleLiveTracking";
import "./services/api/TravelSummaryReport";
import "./services/api/StoppageSummaryReport";
import "./services/api/AnalyticsDashboard";
import "./services/api/DriverAssignmentReport";
import "./services/api/DistanceReport";
import "./services/api/IdleSummaryReport";
import "./services/api/GeofenceReport";
import "./services/api/SensorReport";
import "./services/api/SendCommandLogReport";
import "./services/api/RideReport";
import "./services/api/RegisterMobileReport";
import "./services/api/SimTrackingReport";
import "./services/api/SpeedVsDistanceReport";
import "./services/api/VehicleLogReport";
import authReducer from "./slices/authSlice";
import globalLoaderReducer from "./slices/globalLoaderSlice";

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
    [authApi.reducerPath]: authApi.reducer,
    auth: authReducer,
    globalLoader: globalLoaderReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(api.middleware, authApi.middleware),
});

setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
