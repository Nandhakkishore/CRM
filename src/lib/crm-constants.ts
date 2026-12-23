import type { ActivityType, LeadSource, LeadStatus, StageKey, TaskPriority, TaskStatus } from "@prisma/client";

export const LEAD_STATUS_OPTIONS: ReadonlyArray<{
  value: LeadStatus;
  label: string;
  badgeVariant: "info" | "warning" | "purple" | "secondary" | "success" | "destructive";
}> = [
  { value: "NEW", label: "New", badgeVariant: "info" },
  { value: "CONTACTED", label: "Contacted", badgeVariant: "warning" },
  { value: "QUALIFIED", label: "Qualified", badgeVariant: "purple" },
  { value: "UNQUALIFIED", label: "Unqualified", badgeVariant: "secondary" },
  { value: "CONVERTED", label: "Converted", badgeVariant: "success" },
];

export const LEAD_SOURCE_OPTIONS: ReadonlyArray<{
  value: LeadSource;
  label: string;
}> = [
  { value: "WEBSITE", label: "Website" },
  { value: "REFERRAL", label: "Referral" },
  { value: "COLD_CALL", label: "Cold Call" },
  { value: "SOCIAL_MEDIA", label: "Social Media" },
  { value: "EMAIL_CAMPAIGN", label: "Email Campaign" },
  { value: "EVENT", label: "Event" },
  { value: "PARTNER", label: "Partner" },
  { value: "OTHER", label: "Other" },
];

export const STAGE_LABELS: Record<StageKey, string> = {
  NEW: "New",
  QUALIFIED: "Qualified",
  PROPOSAL: "Proposal",
  WON: "Won",
  LOST: "Lost",
};

export const STAGE_BADGE_VARIANTS: Record<
  StageKey,
  "info" | "purple" | "warning" | "success" | "destructive"
> = {
  NEW: "info",
  QUALIFIED: "purple",
  PROPOSAL: "warning",
  WON: "success",
  LOST: "destructive",
};

export function getLeadStatusMeta(status: LeadStatus) {
  return (
    LEAD_STATUS_OPTIONS.find((o) => o.value === status) ?? {
      value: status,
      label: status,
      badgeVariant: "secondary" as const,
    }
  );
}

export function getLeadSourceLabel(source: LeadSource): string {
  return LEAD_SOURCE_OPTIONS.find((o) => o.value === source)?.label ?? source;
}

export const STAGE_ORDER: readonly StageKey[] = ["NEW", "QUALIFIED", "PROPOSAL", "WON", "LOST"];

export const ACTIVITY_TYPE_OPTIONS: ReadonlyArray<{ value: ActivityType; label: string }> = [
  { value: "CALL", label: "Call" },
  { value: "MEETING", label: "Meeting" },
  { value: "NOTE", label: "Note" },
];

export const TASK_PRIORITY_OPTIONS: ReadonlyArray<{
  value: TaskPriority;
  label: string;
  variant: "secondary" | "info" | "warning" | "destructive";
}> = [
  { value: "LOW", label: "Low", variant: "secondary" },
  { value: "MEDIUM", label: "Medium", variant: "info" },
  { value: "HIGH", label: "High", variant: "warning" },
  { value: "URGENT", label: "Urgent", variant: "destructive" },
];

export const TASK_STATUS_OPTIONS: ReadonlyArray<{
  value: TaskStatus;
  label: string;
  variant: "secondary" | "warning" | "success";
}> = [
  { value: "TODO", label: "To Do", variant: "secondary" },
  { value: "IN_PROGRESS", label: "In Progress", variant: "warning" },
  { value: "DONE", label: "Done", variant: "success" },
];

export function getTaskPriorityMeta(priority: TaskPriority) {
  return TASK_PRIORITY_OPTIONS.find((o) => o.value === priority) ?? TASK_PRIORITY_OPTIONS[1]!;
}

export function getTaskStatusMeta(status: TaskStatus) {
  return TASK_STATUS_OPTIONS.find((o) => o.value === status) ?? TASK_STATUS_OPTIONS[0]!;
}
