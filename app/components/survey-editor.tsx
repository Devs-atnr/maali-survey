import type { ReactNode } from "react";
import { Form, useNavigation } from "react-router";
import { SignaturePad } from "./signature-pad";
import { ActionResult, Badge, Banner, StatusBadge } from "./ui";
import type { SurveyEditorView } from "../services/survey/editor.server";
import { TRANSITIONS, availableActions, type WorkflowAction } from "../services/survey/workflow";

export type EditorResult = { message?: string; error?: string } | undefined;

const CHECKLIST_LABELS = {
  COMPLETED: "Completed",
  NOT_COMPLETED: "Not completed",
  NOT_APPLICABLE: "Not applicable",
} as const;

const SEVERITY_LABELS = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical" } as const;
const SEVERITY_TONES = { LOW: "green", MEDIUM: "amber", HIGH: "red", CRITICAL: "red" } as const;

export const PHOTO_LABELS = {
  AFFECTED_PLANT: "Affected plant",
  BEFORE_ACTION: "Before corrective action",
  AFTER_ACTION: "After corrective action",
  ADDITIONAL_INSPECTION: "Additional inspection",
} as const;

const SIGNATURE_LABELS = {
  TECHNICIAN: "Technician",
  AUTHORIZED_SIGNATORY: "Authorized signatory",
  CUSTOMER: "Customer",
} as const;

const STEPS = [
  { status: "DRAFT", label: "Draft" },
  { status: "IN_PROGRESS", label: "In progress" },
  { status: "AWAITING_ADMIN_REVIEW", label: "Admin review" },
  { status: "APPROVED", label: "Approved" },
  { status: "SUBMITTED", label: "Published" },
] as const;

const SECTIONS = [
  { id: "section-a", letter: "A", title: "Visit details" },
  { id: "section-b", letter: "B", title: "Checklist" },
  { id: "section-c", letter: "C", title: "Observations" },
  { id: "section-d", letter: "D", title: "Photographs" },
  { id: "section-e", letter: "E", title: "Follow-up" },
  { id: "section-f", letter: "F", title: "Sign-off" },
] as const;

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SaveButton({ children = "Save" }: { children?: string }) {
  const navigation = useNavigation();
  const busy = navigation.state === "submitting";
  return (
    <button className="maali-button" type="submit" disabled={busy}>
      {busy ? "Saving…" : children}
    </button>
  );
}

function YesNo({ name, value }: { name: string; value: boolean }) {
  return (
    <select name={name} defaultValue={value ? "yes" : "no"}>
      <option value="no">No</option>
      <option value="yes">Yes</option>
    </select>
  );
}

function SectionCard({
  index,
  description,
  aside,
  children,
}: {
  index: number;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const section = SECTIONS[index];
  return (
    <section className="maali-card maali-editor-section" id={section.id}>
      <header>
        <div className="maali-section-heading">
          <span className="maali-letter">{section.letter}</span>
          <div>
            <h2>{section.title}</h2>
            {description ? <p className="maali-note">{description}</p> : null}
          </div>
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Stepper({ status }: { status: string }) {
  const current =
    status === "CHANGES_REQUESTED" ? 2 : STEPS.findIndex((step) => step.status === status);
  return (
    <ol className="maali-stepper" aria-label="Survey progress">
      {STEPS.map((step, index) => {
        const state =
          status === "SUBMITTED" || index < current
            ? "done"
            : index === current
              ? status === "CHANGES_REQUESTED"
                ? "attention"
                : "current"
              : "upcoming";
        return (
          <li key={step.status} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            {index === 2 && status === "CHANGES_REQUESTED" ? "Changes requested" : step.label}
          </li>
        );
      })}
    </ol>
  );
}

export function SurveyEditor({
  survey,
  result,
  technicians = [],
}: {
  survey: SurveyEditorView;
  result: EditorResult;
  technicians?: { id: string; name: string }[];
}) {
  const editable = survey.canEdit;
  const actions = availableActions(survey.status, survey.isAdmin ? "ADMIN" : "TECHNICIAN");
  const completed = survey.checklist.filter((item) => item.status).length;

  return (
    <div className="maali-editor">
      <section className="maali-card maali-summary">
        <div className="maali-row">
          <div className="maali-summary-title">
            <h2>{survey.customer.name}</h2>
            <StatusBadge status={survey.status} />
            {survey.currentVersion ? <Badge>Version {survey.currentVersion}</Badge> : null}
          </div>
          <span className="maali-note">{survey.reference}</span>
        </div>
        <dl className="maali-dl">
          <div>
            <dt>Visit</dt>
            <dd>
              {survey.visitDay}, {new Date(survey.visitDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
              {survey.visitStartTime ? ` · ${survey.visitStartTime}–${survey.visitEndTime || "…"}` : ""}
            </dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{survey.serviceLocation}</dd>
          </div>
          <div>
            <dt>Technicians</dt>
            <dd>{survey.technicianNames.join(", ") || "Unassigned"}</dd>
          </div>
          <div>
            <dt>Checklist</dt>
            <dd>
              {completed} of {survey.checklist.length} recorded
            </dd>
          </div>
        </dl>
        <Stepper status={survey.status} />
      </section>

      <ActionResult result={result} />
      {!editable ? (
        <Banner tone="info">
          {survey.status === "SUBMITTED"
            ? "This report is published and locked. Reopen it to make changes; publishing again creates a new version."
            : "This survey is with the admin for review, so it can't be edited right now."}
        </Banner>
      ) : null}
      {survey.reviewNote && survey.status === "CHANGES_REQUESTED" ? (
        <Banner tone="warning">
          <strong>Changes requested:</strong> {survey.reviewNote}
        </Banner>
      ) : null}

      <WorkflowPanel survey={survey} actions={actions} />

      <nav className="maali-section-nav" aria-label="Survey sections">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.letter}. {section.title}
          </a>
        ))}
      </nav>

      <SectionCard index={0} description="Customer, visit and notes shown on the report.">
        <dl className="maali-dl">
          <div>
            <dt>Customer</dt>
            <dd>{survey.customer.name}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{survey.customer.email || "—"}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{survey.customer.phone || "—"}</dd>
          </div>
          <div>
            <dt>Shopify order</dt>
            <dd>{survey.orderNumber || "Manual visit"}</dd>
          </div>
          <div>
            <dt>Shopify customer ID</dt>
            <dd>{survey.customer.shopifyCustomerId?.split("/").pop() || "Not linked"}</dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>{survey.customer.address || "—"}</dd>
          </div>
        </dl>
        <Form
          method="post"
          className="maali-form"
          key={`details-${JSON.stringify([survey.serviceLocation, survey.visitDate, survey.visitStartTime, survey.visitEndTime, survey.totalPlants, survey.replacementRequired, survey.additionalNotes, survey.adminComment, survey.reviewNote])}`}
        >
          <input type="hidden" name="intent" value="details" />
          <fieldset disabled={!editable} className="maali-fieldset">
            {survey.isAdmin ? (
              <>
                <label>
                  Service location
                  <input name="serviceLocation" defaultValue={survey.serviceLocation} required />
                </label>
                <div className="maali-split-3">
                  <label>
                    Visit date
                    <input type="date" name="visitDate" defaultValue={survey.visitDate} required />
                  </label>
                  <label>
                    Start time
                    <input type="time" name="visitStartTime" defaultValue={survey.visitStartTime} />
                  </label>
                  <label>
                    End time
                    <input type="time" name="visitEndTime" defaultValue={survey.visitEndTime} />
                  </label>
                </div>
              </>
            ) : null}
            <div className="maali-split">
              <label>
                Total plants maintained
                <input type="number" min="0" step="1" name="totalPlants" defaultValue={survey.totalPlants} />
              </label>
              <label>
                Replacement required
                <YesNo name="replacementRequired" value={survey.replacementRequired} />
              </label>
            </div>
            <label>
              Additional notes <span className="maali-muted">· visible to the customer</span>
              <textarea name="additionalNotes" rows={3} defaultValue={survey.additionalNotes} />
            </label>
            {survey.isAdmin ? (
              <div className="maali-split">
                <label>
                  Admin comment <span className="maali-muted">· visible to the customer</span>
                  <textarea name="adminComment" rows={3} defaultValue={survey.adminComment} />
                </label>
                <label>
                  Review note <span className="maali-muted">· internal only</span>
                  <textarea name="reviewNote" rows={3} defaultValue={survey.reviewNote} />
                </label>
              </div>
            ) : null}
            {editable ? (
              <div className="maali-form-footer">
                <SaveButton>Save details</SaveButton>
              </div>
            ) : null}
          </fieldset>
        </Form>
        {survey.isAdmin && editable ? (
          <Form method="post" className="maali-card maali-form" key={`techs-${survey.technicianIds.join()}`}>
            <input type="hidden" name="intent" value="technicians" />
            {technicians.length ? (
              <fieldset className="maali-checks">
                <legend>Assigned technicians</legend>
                {technicians.map((technician) => (
                  <label key={technician.id}>
                    <input
                      type="checkbox"
                      name="technicianIds"
                      value={technician.id}
                      defaultChecked={survey.technicianIds.includes(technician.id)}
                    />
                    {technician.name}
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="maali-note">Add technicians on the Technicians page to assign them here.</p>
            )}
            {technicians.length ? (
              <div className="maali-form-footer">
                <SaveButton>Save assignments</SaveButton>
              </div>
            ) : null}
          </Form>
        ) : null}
      </SectionCard>

      <ChecklistSection survey={survey} editable={editable} />
      <ObservationsSection survey={survey} editable={editable && survey.canEditObservations} />
      <PhotosSection survey={survey} editable={editable && survey.canUploadPhotos} />
      <FollowUpSection survey={survey} editable={editable} />
      <SignaturesSection survey={survey} editable={editable} />

      {survey.versions.length ? (
        <section className="maali-card">
          <h2>Published versions</h2>
          <ul className="maali-versions">
            {survey.versions.map((version) => (
              <li key={version.versionNumber}>
                <strong>Version {version.versionNumber}</strong>
                <span className="maali-note">Published {formatDateTime(version.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function WorkflowPanel({ survey, actions }: { survey: SurveyEditorView; actions: WorkflowAction[] }) {
  if (!actions.length) return null;
  const gated = actions.some((a) => a === "submit_for_review" || a === "approve" || a === "publish");
  const primary: WorkflowAction[] = ["publish", "approve", "submit_for_review"];
  return (
    <section className="maali-card">
      <header>
        <div>
          <h2>Next step</h2>
          <p className="maali-note">
            {survey.isAdmin
              ? "Review the survey, then approve and publish the final report."
              : "Fill in every section, sign, then submit the survey for admin review."}
          </p>
        </div>
        <div className="maali-actions">
          {actions
            .filter((action) => action !== "request_changes")
            .map((action) => (
              <Form method="post" key={action}>
                <input type="hidden" name="intent" value="workflow" />
                <input type="hidden" name="action" value={action} />
                <button
                  type="submit"
                  className={primary.includes(action) ? "maali-button" : "maali-button-secondary"}
                >
                  {TRANSITIONS[action].label}
                </button>
              </Form>
            ))}
        </div>
      </header>
      {gated && survey.blockers.length ? (
        <Banner tone="warning">
          <strong>Before this survey can move on:</strong>
          <ul>
            {survey.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </Banner>
      ) : null}
      {actions.includes("request_changes") ? (
        <details>
          <summary className="maali-button-plain">Request changes from the technician</summary>
          <Form method="post" className="maali-form" style={{ marginTop: 10 }}>
            <input type="hidden" name="intent" value="workflow" />
            <input type="hidden" name="action" value="request_changes" />
            <label>
              What needs to change?
              <textarea name="reviewNote" rows={2} required />
            </label>
            <div className="maali-form-footer">
              <button type="submit" className="maali-button-secondary">
                Send back for changes
              </button>
            </div>
          </Form>
        </details>
      ) : null}
    </section>
  );
}

function ChecklistSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  const completed = survey.checklist.filter((item) => item.status).length;
  return (
    <SectionCard
      index={1}
      description="Record each task. Customer comments appear on the report; private notes never do."
      aside={<Badge tone={completed === survey.checklist.length && completed > 0 ? "green" : "gray"}>{completed}/{survey.checklist.length} recorded</Badge>}
    >
      {survey.checklist.length ? (
        <Form method="post" key={`checklist-${JSON.stringify(survey.checklist)}`}>
          <input type="hidden" name="intent" value="checklist" />
          <fieldset disabled={!editable} className="maali-fieldset">
            <div className="maali-checklist">
              {survey.checklist.map((item) => (
                <div className="maali-check-item" key={item.id} data-status={item.status ?? ""}>
                  <strong>{item.name}</strong>
                  <select name={`status_${item.id}`} defaultValue={item.status ?? ""} aria-label={`${item.name} status`}>
                    <option value="">Not recorded</option>
                    {Object.entries(CHECKLIST_LABELS).map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </select>
                  <div className="maali-split">
                    <label>
                      Customer comment
                      <textarea name={`comment_${item.id}`} rows={2} defaultValue={item.customerComment} />
                    </label>
                    <label>
                      Private note
                      <textarea name={`note_${item.id}`} rows={2} defaultValue={item.privateNote} />
                    </label>
                  </div>
                  {item.completedBy ? (
                    <span className="maali-check-meta">
                      Recorded by {item.completedBy}
                      {item.completedAt ? ` · ${formatDateTime(item.completedAt)}` : ""}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
            {editable ? (
              <div className="maali-form-footer">
                <SaveButton>Save checklist</SaveButton>
              </div>
            ) : null}
          </fieldset>
        </Form>
      ) : (
        <p className="maali-note">This survey has no checklist items yet.</p>
      )}
      {survey.isAdmin && editable ? (
        <details className="maali-card">
          <summary>Add, remove or reorder items</summary>
          <ul className="maali-reorder">
            {survey.checklist.map((item, index) => (
              <li key={item.id}>
                <span>{item.name}</span>
                <Form method="post">
                  <input type="hidden" name="intent" value="checklist_move" />
                  <input type="hidden" name="itemId" value={item.id} />
                  <button type="submit" name="direction" value="up" className="maali-button-secondary" disabled={index === 0} aria-label={`Move ${item.name} up`}>
                    ↑
                  </button>
                  <button type="submit" name="direction" value="down" className="maali-button-secondary" disabled={index === survey.checklist.length - 1} aria-label={`Move ${item.name} down`}>
                    ↓
                  </button>
                </Form>
                <Form method="post">
                  <input type="hidden" name="intent" value="checklist_remove" />
                  <input type="hidden" name="itemId" value={item.id} />
                  <button type="submit" className="maali-button-danger">
                    Remove
                  </button>
                </Form>
              </li>
            ))}
          </ul>
          <Form method="post" className="maali-inline-form" key={`add-${survey.checklist.length}`}>
            <input type="hidden" name="intent" value="checklist_add" />
            <label>
              New checklist item
              <input name="name" required placeholder="e.g. Soil moisture check" />
            </label>
            <button type="submit" className="maali-button-secondary">
              Add item
            </button>
          </Form>
        </details>
      ) : null}
    </SectionCard>
  );
}

function ObservationFields({ observation }: { observation?: SurveyEditorView["observations"][number] }) {
  return (
    <>
      <div className="maali-split">
        <label>
          Plant identification
          <input name="plantIdentification" defaultValue={observation?.plantIdentification} required placeholder="e.g. Ficus lyrata, reception" />
        </label>
        <label>
          Observed condition
          <input name="observedCondition" defaultValue={observation?.observedCondition} required placeholder="e.g. Yellowing lower leaves" />
        </label>
      </div>
      <label>
        Issue description
        <textarea name="issueDescription" rows={2} defaultValue={observation?.issueDescription} />
      </label>
      <div className="maali-split">
        <label>
          Severity
          <select name="severity" defaultValue={observation?.severity ?? ""}>
            <option value="">Not set</option>
            {Object.entries(SEVERITY_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Replacement required
          <YesNo name="replacementRequired" value={observation?.replacementRequired ?? false} />
        </label>
      </div>
      <div className="maali-split">
        <label>
          Corrective action taken
          <textarea name="correctiveAction" rows={2} defaultValue={observation?.correctiveAction} />
        </label>
        <label>
          Additional notes
          <textarea name="additionalNotes" rows={2} defaultValue={observation?.additionalNotes} />
        </label>
      </div>
    </>
  );
}

function ObservationsSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  return (
    <SectionCard
      index={2}
      description="Plants that need attention, with the action taken."
      aside={<Badge>{survey.observations.length} recorded</Badge>}
    >
      {survey.observations.length === 0 ? (
        <p className="maali-note">No observations recorded yet.</p>
      ) : (
        <div className="maali-cards">
          {survey.observations.map((observation) => (
            <details className="maali-card" key={observation.id}>
              <summary>
                {observation.plantIdentification} — {observation.observedCondition}{" "}
                {observation.severity ? (
                  <Badge tone={SEVERITY_TONES[observation.severity]}>{SEVERITY_LABELS[observation.severity]}</Badge>
                ) : null}{" "}
                {observation.replacementRequired ? <Badge tone="red">Replace</Badge> : null}
              </summary>
              <Form method="post" className="maali-form" key={JSON.stringify(observation)}>
                <input type="hidden" name="intent" value="observation_save" />
                <input type="hidden" name="observationId" value={observation.id} />
                <fieldset disabled={!editable} className="maali-fieldset">
                  <ObservationFields observation={observation} />
                  {editable ? (
                    <div className="maali-form-footer">
                      <SaveButton>Save observation</SaveButton>
                    </div>
                  ) : null}
                </fieldset>
              </Form>
              {editable ? (
                <Form method="post">
                  <input type="hidden" name="intent" value="observation_delete" />
                  <input type="hidden" name="observationId" value={observation.id} />
                  <button type="submit" className="maali-button-danger">
                    Delete observation
                  </button>
                </Form>
              ) : null}
            </details>
          ))}
        </div>
      )}
      {editable ? (
        <details className="maali-card">
          <summary>Add a plant observation</summary>
          <Form method="post" className="maali-form" key={`new-observation-${survey.observations.length}`}>
            <input type="hidden" name="intent" value="observation_save" />
            <ObservationFields />
            <div className="maali-form-footer">
              <SaveButton>Add observation</SaveButton>
            </div>
          </Form>
        </details>
      ) : null}
    </SectionCard>
  );
}

function PhotosSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  return (
    <SectionCard
      index={3}
      description="Photographs grouped the same way as the report."
      aside={<Badge>{survey.photos.length} photos</Badge>}
    >
      {editable ? (
        <Form method="post" encType="multipart/form-data" className="maali-card maali-upload maali-form" key={`upload-${survey.photos.length}`}>
          <input type="hidden" name="intent" value="photo_upload" />
          <div className="maali-split-3">
            <label>
              Category
              <select name="category" defaultValue="AFFECTED_PLANT">
                {Object.entries(PHOTO_LABELS).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Caption <span className="maali-muted">(optional)</span>
              </span>
              <input name="caption" />
            </label>
            <label>
              Images
              <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required />
            </label>
          </div>
          <div className="maali-row">
            <span className="maali-note">JPEG, PNG or WebP · up to 10 at a time</span>
            <SaveButton>Upload photos</SaveButton>
          </div>
        </Form>
      ) : null}
      {(Object.keys(PHOTO_LABELS) as (keyof typeof PHOTO_LABELS)[]).map((category) => {
        const photos = survey.photos.filter((p) => p.category === category);
        return (
          <div key={category} className="maali-photo-group">
            <h3>
              {PHOTO_LABELS[category]} <span className="maali-muted">({photos.length})</span>
            </h3>
            {photos.length ? (
              <div className="maali-photo-grid">
                {photos.map((photo) => (
                  <figure key={photo.id} className="maali-photo">
                    <a href={photo.url} target="_blank" rel="noreferrer">
                      <img src={photo.url} alt={photo.caption || PHOTO_LABELS[category]} loading="lazy" />
                    </a>
                    {editable ? (
                      <>
                        <Form method="post" className="maali-form" key={`${photo.id}-${photo.caption}-${photo.category}`}>
                          <input type="hidden" name="intent" value="photo_update" />
                          <input type="hidden" name="photoId" value={photo.id} />
                          <input name="caption" defaultValue={photo.caption ?? ""} placeholder="Caption" aria-label="Caption" />
                          <select name="category" defaultValue={photo.category} aria-label="Category">
                            {Object.entries(PHOTO_LABELS).map(([value, text]) => (
                              <option key={value} value={value}>
                                {text}
                              </option>
                            ))}
                          </select>
                          <button type="submit" className="maali-button-secondary">
                            Save
                          </button>
                        </Form>
                        <Form method="post">
                          <input type="hidden" name="intent" value="photo_delete" />
                          <input type="hidden" name="photoId" value={photo.id} />
                          <button type="submit" className="maali-button-danger" style={{ width: "100%" }}>
                            Delete
                          </button>
                        </Form>
                      </>
                    ) : photo.caption ? (
                      <figcaption>{photo.caption}</figcaption>
                    ) : null}
                  </figure>
                ))}
              </div>
            ) : (
              <p className="maali-note">No photographs yet.</p>
            )}
          </div>
        );
      })}
    </SectionCard>
  );
}

function FollowUpSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  const f = survey.followUp;
  return (
    <SectionCard index={4} description="What was done on this visit and what happens next.">
      <Form method="post" className="maali-form" key={`followup-${JSON.stringify(f)}`}>
        <input type="hidden" name="intent" value="followup" />
        <fieldset disabled={!editable} className="maali-fieldset">
          <div className="maali-split">
            <label>
              Recorded actions
              <textarea name="recordedActions" rows={3} defaultValue={f.recordedActions} />
            </label>
            <label>
              Corrective treatment
              <textarea name="correctiveTreatment" rows={3} defaultValue={f.correctiveTreatment} />
            </label>
          </div>
          <div className="maali-split">
            <label>
              Technician remarks
              <textarea name="technicianRemarks" rows={3} defaultValue={f.technicianRemarks} />
            </label>
            <label>
              Recommendations
              <textarea name="recommendations" rows={3} defaultValue={f.recommendations} />
            </label>
          </div>
          <div className="maali-split">
            <label>
              Follow-up required
              <YesNo name="followUpRequired" value={f.followUpRequired} />
            </label>
            <label>
              Next visit date
              <input type="date" name="nextVisitDate" defaultValue={f.nextVisitDate} />
            </label>
          </div>
          <label>
            Follow-up notes
            <textarea name="followUpNotes" rows={2} defaultValue={f.followUpNotes} />
          </label>
          {editable ? (
            <div className="maali-form-footer">
              <SaveButton>Save follow-up</SaveButton>
            </div>
          ) : null}
        </fieldset>
      </Form>
    </SectionCard>
  );
}

function SignaturesSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  const signed = survey.signatures.filter((s) => !s.pending).length;
  return (
    <SectionCard
      index={5}
      description="Draw signatures with a finger or mouse. Unsigned boxes stay marked as pending."
      aside={<Badge tone={signed === survey.signatures.length ? "green" : "gray"}>{signed}/{survey.signatures.length} signed</Badge>}
    >
      <div className="maali-signatures">
        {survey.signatures.map((signature) => {
          const allowed = editable && (signature.kind !== "AUTHORIZED_SIGNATORY" || survey.isAdmin);
          return (
            <div className="maali-card" key={signature.kind}>
              <div className="maali-row">
                <h3>{SIGNATURE_LABELS[signature.kind]}</h3>
                {signature.pending ? <Badge tone="amber">Pending</Badge> : <Badge tone="green">Signed</Badge>}
              </div>
              {signature.pending ? (
                <p className="maali-pending">Signature pending</p>
              ) : (
                <>
                  {signature.url ? (
                    <img className="maali-signature" src={signature.url} alt={`${SIGNATURE_LABELS[signature.kind]} signature`} />
                  ) : null}
                  <p className="maali-note">
                    {signature.signerName}
                    {signature.signedAt ? ` · ${formatDateTime(signature.signedAt)}` : ""}
                  </p>
                </>
              )}
              {allowed ? (
                <details>
                  <summary className="maali-button-plain">
                    {signature.pending ? "Sign now" : "Replace signature"}
                  </summary>
                  <Form method="post" className="maali-form" key={`${signature.kind}-${signature.signedAt}`} style={{ marginTop: 8 }}>
                    <input type="hidden" name="intent" value="signature_save" />
                    <input type="hidden" name="kind" value={signature.kind} />
                    <label>
                      Signer name
                      <input name="signerName" defaultValue={signature.signerName ?? ""} required />
                    </label>
                    <SignaturePad name="signature" />
                    <SaveButton>Save signature</SaveButton>
                  </Form>
                </details>
              ) : null}
              {allowed && !signature.pending ? (
                <Form method="post">
                  <input type="hidden" name="intent" value="signature_clear" />
                  <input type="hidden" name="kind" value={signature.kind} />
                  <button type="submit" className="maali-button-plain">
                    Mark as pending
                  </button>
                </Form>
              ) : null}
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
