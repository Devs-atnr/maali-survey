import type { ReactNode } from "react";

type Tone = "gray" | "blue" | "amber" | "red" | "green" | "success";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Draft", tone: "gray" },
  IN_PROGRESS: { label: "In progress", tone: "blue" },
  AWAITING_ADMIN_REVIEW: { label: "Awaiting review", tone: "amber" },
  CHANGES_REQUESTED: { label: "Changes requested", tone: "red" },
  APPROVED: { label: "Approved", tone: "green" },
  SUBMITTED: { label: "Published", tone: "success" },
  QUEUED: { label: "Queued", tone: "gray" },
  PROCESSING: { label: "Sending", tone: "blue" },
  SENT: { label: "Sent", tone: "green" },
  DELIVERED: { label: "Delivered", tone: "green" },
  READ: { label: "Read", tone: "success" },
  FAILED: { label: "Failed", tone: "red" },
};

export const STATUS_COLORS: Record<string, string> = {
  DRAFT: "#b5b5b5",
  IN_PROGRESS: "#2c6ecb",
  AWAITING_ADMIN_REVIEW: "#d79a1a",
  CHANGES_REQUESTED: "#d72c0d",
  APPROVED: "#5fb07e",
  SUBMITTED: "#247342",
};

export function statusText(status: string) {
  return STATUS[status]?.label ?? status.toLowerCase().replaceAll("_", " ");
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className="maali-badge" data-tone={STATUS[status]?.tone ?? "gray"}>
      {statusText(status)}
    </span>
  );
}

export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="maali-badge" data-tone={tone}>
      {children}
    </span>
  );
}

export function EmptyState({
  icon = "✿",
  title,
  children,
  action,
}: {
  icon?: string;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="maali-empty">
      <span className="maali-empty-icon" aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      {children ? <p className="maali-note">{children}</p> : null}
      {action}
    </div>
  );
}

export function Banner({
  tone,
  children,
}: {
  tone: "error" | "warning" | "success" | "info";
  children: ReactNode;
}) {
  return (
    <div className={`maali-${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function ActionResult({ result }: { result?: { error?: string | null; message?: string | null } }) {
  if (result?.error) return <Banner tone="error">{result.error}</Banner>;
  if (result?.message) return <Banner tone="success">{result.message}</Banner>;
  return null;
}

const ACTIVITY: Record<string, string> = {
  "survey.created": "created a survey",
  "survey.status_changed": "changed a survey status",
  "survey.details_updated": "updated visit details",
  "survey.technicians_updated": "changed technician assignments",
  "survey.checklist_updated": "updated a checklist",
  "survey.checklist_item_added": "added a checklist item",
  "survey.checklist_item_removed": "removed a checklist item",
  "survey.observation_added": "added a plant observation",
  "survey.observation_updated": "edited a plant observation",
  "survey.observation_deleted": "deleted a plant observation",
  "survey.photos_uploaded": "uploaded photographs",
  "survey.photo_deleted": "deleted a photograph",
  "survey.followup_updated": "updated the follow-up",
  "survey.signature_saved": "added a signature",
  "survey.signature_cleared": "cleared a signature",
  "technician.created": "added a technician",
  "technician.activated": "reactivated a technician",
  "technician.deactivated": "deactivated a technician",
  "technician.login_link_created": "created a technician login link",
  "technician.login_link_emailed": "requested a login email",
  "technician.signed_in": "signed in to the technician portal",
  "customers.synced": "synced customers from Shopify",
  "customer.whatsapp_consent_granted": "recorded WhatsApp consent",
  "customer.whatsapp_consent_revoked": "removed WhatsApp consent",
  "settings.updated": "updated settings",
  "template.created": "created a checklist template",
  "template.renamed": "renamed a checklist template",
  "template.set_default": "changed the default template",
  "template.deleted": "deleted a checklist template",
  "template.item_added": "added a template item",
  "template.item_activated": "reactivated a template item",
  "template.item_deactivated": "deactivated a template item",
};

export function activityText(action: string) {
  return ACTIVITY[action] ?? action.replaceAll(".", " ").replaceAll("_", " ");
}

export function relativeTime(iso: string) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
