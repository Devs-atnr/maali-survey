import type { SurveyStatusName } from "./domain";

export type StaffRoleName = "SUPER_ADMIN" | "ADMIN" | "TECHNICIAN";

export type WorkflowAction =
  | "start"
  | "submit_for_review"
  | "request_changes"
  | "approve"
  | "publish"
  | "reopen";

type Transition = {
  from: readonly SurveyStatusName[];
  to: SurveyStatusName;
  adminOnly: boolean;
  label: string;
};

export const TRANSITIONS: Record<WorkflowAction, Transition> = {
  start: { from: ["DRAFT"], to: "IN_PROGRESS", adminOnly: false, label: "Start visit" },
  submit_for_review: {
    from: ["DRAFT", "IN_PROGRESS", "CHANGES_REQUESTED"],
    to: "AWAITING_ADMIN_REVIEW",
    adminOnly: false,
    label: "Submit for admin review",
  },
  request_changes: {
    from: ["AWAITING_ADMIN_REVIEW", "APPROVED"],
    to: "CHANGES_REQUESTED",
    adminOnly: true,
    label: "Request changes",
  },
  approve: {
    from: ["DRAFT", "IN_PROGRESS", "AWAITING_ADMIN_REVIEW", "CHANGES_REQUESTED"],
    to: "APPROVED",
    adminOnly: true,
    label: "Approve",
  },
  publish: {
    from: ["APPROVED"],
    to: "SUBMITTED",
    adminOnly: true,
    label: "Publish final report",
  },
  reopen: { from: ["SUBMITTED"], to: "IN_PROGRESS", adminOnly: true, label: "Reopen for edits" },
};

export function isAdminRole(role: StaffRoleName) {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export function isWorkflowAction(value: string): value is WorkflowAction {
  return value in TRANSITIONS;
}

export function availableActions(status: SurveyStatusName, role: StaffRoleName) {
  return (Object.keys(TRANSITIONS) as WorkflowAction[]).filter((action) => {
    const transition = TRANSITIONS[action];
    return transition.from.includes(status) && (!transition.adminOnly || isAdminRole(role));
  });
}

export function nextStatus(
  status: SurveyStatusName,
  action: WorkflowAction,
  role: StaffRoleName,
): SurveyStatusName {
  const transition = TRANSITIONS[action];
  if (transition.adminOnly && !isAdminRole(role)) {
    throw new Error("Only an admin can do that.");
  }
  if (!transition.from.includes(status)) {
    throw new Error(`A survey that is ${status.toLowerCase().replaceAll("_", " ")} cannot do that.`);
  }
  return transition.to;
}

// Published reports are frozen; an admin must reopen them, which leads to a
// new version on the next publish.
export function canEditSurvey(status: SurveyStatusName, role: StaffRoleName) {
  if (isAdminRole(role)) return status !== "SUBMITTED";
  return status === "DRAFT" || status === "IN_PROGRESS" || status === "CHANGES_REQUESTED";
}

export function reviewBlockers(survey: {
  checklist: { name: string; status: string | null }[];
  signatures: { kind: string; pending: boolean }[];
}) {
  const blockers: string[] = [];
  const missing = survey.checklist.filter((item) => !item.status);
  if (missing.length) {
    blockers.push(
      `Set a status for every checklist item (missing: ${missing.map((i) => i.name).join(", ")}).`,
    );
  }
  const technician = survey.signatures.find((s) => s.kind === "TECHNICIAN");
  if (!technician || technician.pending) {
    blockers.push("The technician signature is still pending.");
  }
  return blockers;
}
