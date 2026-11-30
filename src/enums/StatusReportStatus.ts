/** GPS / ignition statuses for Status Report "Select Status" filter. */
export enum StatusReportStatus {
  IGNITION_ON = "Ignition On",
  IGNITION_OFF = "Ignition Off",
  IDLE = "Idle",
  OVERSPEED = "Overspeed",
  AC_ON = "Ac On",
  UNREACHABLE = "Unreachable",
}

export const statusReportStatuses: StatusReportStatus[] = Object.values(StatusReportStatus);

export const statusReportStatusLabels: Record<StatusReportStatus, string> = {
  [StatusReportStatus.IGNITION_ON]: "Ignition On",
  [StatusReportStatus.IDLE]: "Idle",
  [StatusReportStatus.OVERSPEED]: "OverSpeed",
  [StatusReportStatus.UNREACHABLE]: "Unreachable",
  [StatusReportStatus.IGNITION_OFF]: "Ignition Off",
  [StatusReportStatus.AC_ON]: "Ac On",
};
