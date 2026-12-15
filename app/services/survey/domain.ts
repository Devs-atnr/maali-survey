export const DEFAULT_CHECKLIST = [
  "Watering",
  "Pruning",
  "Pest inspection",
  "Plant health inspection",
  "Pot and leaf cleaning",
] as const;

export const MAALI_GREEN = "#247342";
export const MAALI_HEADING = "#245c37";

export function visitDayName(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
}

export function parseVisitDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function canManageSurveys(role: "SUPER_ADMIN" | "ADMIN" | "TECHNICIAN") {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export const SURVEY_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "AWAITING_ADMIN_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "SUBMITTED",
] as const;

export type SurveyStatusName = (typeof SURVEY_STATUSES)[number];

export function isSurveyStatus(value: string): value is SurveyStatusName {
  return (SURVEY_STATUSES as readonly string[]).includes(value);
}

export function statusLabel(status: string) {
  return status.toLowerCase().replaceAll("_", " ");
}

export type SurveyListFilters = {
  search?: string;
  status?: SurveyStatusName;
  customerId?: string;
  technicianId?: string;
  orderNumber?: string;
  from?: Date;
  to?: Date;
};

export function filterValues(params: URLSearchParams) {
  return {
    q: params.get("q") || "",
    from: params.get("from") || "",
    to: params.get("to") || "",
    customer: params.get("customer") || "",
    technician: params.get("technician") || "",
    status: params.get("status") || "",
    order: params.get("order") || "",
  };
}

export function filtersFromSearch(params: URLSearchParams): SurveyListFilters {
  const status = params.get("status") || "";
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  return {
    search: params.get("q")?.trim() || undefined,
    status: isSurveyStatus(status) ? status : undefined,
    customerId: params.get("customer") || undefined,
    technicianId: params.get("technician") || undefined,
    orderNumber: params.get("order") || undefined,
    from: from ? (parseVisitDate(from) ?? undefined) : undefined,
    to: to ? (parseVisitDate(to) ?? undefined) : undefined,
  };
}

export function formatVisitDate(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export type SurveyDraftInput = {
  customerName: string;
  shopifyCustomerId?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  orderNumber?: string | null;
  shopifyOrderId?: string | null;
  serviceLocation: string;
  visitDate: string;
  visitStartTime?: string | null;
  visitEndTime?: string | null;
  technicianIds: string[];
  totalPlants: number;
  replacementRequired: boolean;
  additionalNotes?: string | null;
  templateId?: string | null;
};

export function validateSurveyDraft(input: SurveyDraftInput) {
  if (!input.customerName.trim()) return "Customer name is required.";
  if (!input.serviceLocation.trim()) return "Service location is required.";
  if (!parseVisitDate(input.visitDate)) return "Visit date is required.";
  if (!Number.isInteger(input.totalPlants) || input.totalPlants < 0) {
    return "Total plants maintained must be a whole number.";
  }
  return null;
}
