export enum ExpenseReportType {
	VEHICLE_WISE = "Vehicle Wise",
	DRIVER_WISE = "Driver Wise",
	TRIP_WISE = "Trip Wise",
	GENERAL_WISE = "General Wise",
}

export const expenseReportTypeOptions: { value: ExpenseReportType; label: string }[] = [
	{ value: ExpenseReportType.VEHICLE_WISE, label: "Vehicle Wise" },
	{ value: ExpenseReportType.DRIVER_WISE, label: "Driver Wise" },
	{ value: ExpenseReportType.TRIP_WISE, label: "Trip Wise" },
	{ value: ExpenseReportType.GENERAL_WISE, label: "General Wise" },
];
