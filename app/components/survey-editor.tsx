import { Fragment } from "react";
import { Form, useNavigation } from "react-router";
import { SignaturePad } from "./signature-pad";
import type { SurveyEditorView } from "../services/survey/editor.server";
import { TRANSITIONS, availableActions, type WorkflowAction } from "../services/survey/workflow";

export type EditorResult = { message?: string; error?: string } | undefined;

const CHECKLIST_LABELS = {
  COMPLETED: "Completed",
  NOT_COMPLETED: "Not completed",
  NOT_APPLICABLE: "Not applicable",
} as const;

const SEVERITY_LABELS = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical" } as const;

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

function label(status: string) {
  return status.toLowerCase().replaceAll("_", " ");
}

function SaveButton({ children = "Save" }: { children?: string }) {
  const navigation = useNavigation();
  return (
    <button className="maali-button" type="submit" disabled={navigation.state === "submitting"}>
      {navigation.state === "submitting" ? "Saving…" : children}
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
  const role = survey.isAdmin ? "ADMIN" : "TECHNICIAN";
  const actions = availableActions(survey.status, role);

  return (
    <div className="maali-editor">
      <div className="maali-actions">
        <span className="maali-status">{label(survey.status)}</span>
        {survey.currentVersion ? (
          <span className="maali-note">Published version {survey.currentVersion}</span>
        ) : null}
      </div>
      {result?.error ? <p className="maali-error">{result.error}</p> : null}
      {result?.message ? <p className="maali-success">{result.message}</p> : null}
      {!editable ? (
        <p className="maali-warning">
          {survey.status === "SUBMITTED"
            ? "This report is published and locked. Reopen it to make changes; the next publish creates a new version."
            : "This survey is waiting for admin review, so it cannot be edited right now."}
        </p>
      ) : null}
      {survey.reviewNote && survey.status === "CHANGES_REQUESTED" ? (
        <p className="maali-warning">
          <strong>Changes requested:</strong> {survey.reviewNote}
        </p>
      ) : null}

      <WorkflowPanel survey={survey} actions={actions} />

      <section className="maali-section">
        <h2>A. Customer and visit details</h2>
        <dl className="maali-dl">
          {[
            ["Customer", survey.customer.name],
            ["Shopify customer ID", survey.customer.shopifyCustomerId || "Not linked"],
            ["Email", survey.customer.email || "Not recorded"],
            ["Phone", survey.customer.phone || "Not recorded"],
            ["Address", survey.customer.address || "Not recorded"],
            ["Shopify order", survey.orderNumber || "Manual visit"],
            ["Visit day", survey.visitDay],
            ["Technicians", survey.technicianNames.join(", ") || "Unassigned"],
          ].map(([term, value]) => (
            <Fragment key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
        <Form method="post" className="maali-form" key={`details-${JSON.stringify([survey.serviceLocation, survey.visitDate, survey.totalPlants, survey.additionalNotes, survey.adminComment, survey.reviewNote])}`}>
          <input type="hidden" name="intent" value="details" />
          <fieldset disabled={!editable} className="maali-fieldset">
            {survey.isAdmin ? (
              <>
                <label>
                  Service location
                  <input name="serviceLocation" defaultValue={survey.serviceLocation} required />
                </label>
                <div className="maali-split">
                  <label>
                    Visit date
                    <input type="date" name="visitDate" defaultValue={survey.visitDate} required />
                  </label>
                  <div className="maali-split">
                    <label>
                      Start time
                      <input type="time" name="visitStartTime" defaultValue={survey.visitStartTime} />
                    </label>
                    <label>
                      End time
                      <input type="time" name="visitEndTime" defaultValue={survey.visitEndTime} />
                    </label>
                  </div>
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
              Additional notes (shown to the customer)
              <textarea name="additionalNotes" rows={3} defaultValue={survey.additionalNotes} />
            </label>
            {survey.isAdmin ? (
              <>
                <label>
                  Admin comment (shown to the customer)
                  <textarea name="adminComment" rows={3} defaultValue={survey.adminComment} />
                </label>
                <label>
                  Review note (internal, never shown to the customer)
                  <textarea name="reviewNote" rows={2} defaultValue={survey.reviewNote} />
                </label>
              </>
            ) : null}
            {editable ? <SaveButton>Save details</SaveButton> : null}
          </fieldset>
        </Form>
        {survey.isAdmin && editable ? (
          <Form method="post" className="maali-form" key={`techs-${survey.technicianIds.join()}`}>
            <input type="hidden" name="intent" value="technicians" />
            <h3>Assigned technicians</h3>
            {technicians.length ? (
              <div className="maali-checks">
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
              </div>
            ) : (
              <p className="maali-note">Add technicians on the Technicians page first.</p>
            )}
            <SaveButton>Save assignments</SaveButton>
          </Form>
        ) : null}
      </section>

      <ChecklistSection survey={survey} editable={editable} />
      <ObservationsSection survey={survey} editable={editable && survey.canEditObservations} />
      <PhotosSection survey={survey} editable={editable && survey.canUploadPhotos} />
      <FollowUpSection survey={survey} editable={editable} />
      <SignaturesSection survey={survey} editable={editable} />

      {survey.versions.length ? (
        <section className="maali-section">
          <h2>Published versions</h2>
          <ul>
            {survey.versions.map((version) => (
              <li key={version.versionNumber}>
                Version {version.versionNumber}, published{" "}
                {new Date(version.createdAt).toLocaleString("en-GB")}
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
  const needsReview = actions.some((a) => a === "submit_for_review" || a === "approve" || a === "publish");
  return (
    <section className="maali-section maali-workflow">
      <h2>Workflow</h2>
      {needsReview && survey.blockers.length ? (
        <ul className="maali-warning">
          {survey.blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      ) : null}
      <div className="maali-actions">
        {actions
          .filter((action) => action !== "request_changes")
          .map((action) => (
            <Form method="post" key={action}>
              <input type="hidden" name="intent" value="workflow" />
              <input type="hidden" name="action" value={action} />
              <button
                type="submit"
                className={action === "publish" || action === "approve" ? "maali-button" : "maali-button-secondary"}
              >
                {TRANSITIONS[action].label}
              </button>
            </Form>
          ))}
      </div>
      {actions.includes("request_changes") ? (
        <Form method="post" className="maali-form">
          <input type="hidden" name="intent" value="workflow" />
          <input type="hidden" name="action" value="request_changes" />
          <label>
            Changes needed (sent back to the technician)
            <textarea name="reviewNote" rows={2} required />
          </label>
          <button type="submit" className="maali-button-secondary">
            Request changes
          </button>
        </Form>
      ) : null}
    </section>
  );
}

function ChecklistSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  return (
    <section className="maali-section">
      <h2>B. Maintenance checklist</h2>
      {survey.checklist.length ? (
        <Form method="post" key={`checklist-${JSON.stringify(survey.checklist)}`}>
          <input type="hidden" name="intent" value="checklist" />
          <fieldset disabled={!editable} className="maali-fieldset maali-cards">
            {survey.checklist.map((item) => (
              <div className="maali-card" key={item.id}>
                <strong>{item.name}</strong>
                <div className="maali-form">
                  <label>
                    Status
                    <select name={`status_${item.id}`} defaultValue={item.status ?? ""}>
                      <option value="">Not recorded</option>
                      {Object.entries(CHECKLIST_LABELS).map(([value, text]) => (
                        <option key={value} value={value}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Customer-visible comment
                    <textarea name={`comment_${item.id}`} rows={2} defaultValue={item.customerComment} />
                  </label>
                  <label>
                    Private internal note
                    <textarea name={`note_${item.id}`} rows={2} defaultValue={item.privateNote} />
                  </label>
                  {item.completedBy ? (
                    <p className="maali-note">
                      Recorded by {item.completedBy}
                      {item.completedAt ? ` on ${new Date(item.completedAt).toLocaleString("en-GB")}` : ""}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
            {editable ? <SaveButton>Save checklist</SaveButton> : null}
          </fieldset>
        </Form>
      ) : (
        <p className="maali-note">This survey has no checklist items.</p>
      )}
      {survey.isAdmin && editable ? (
        <div className="maali-section">
          <h3>Edit checklist items</h3>
          <ul className="maali-reorder">
            {survey.checklist.map((item, index) => (
              <li key={item.id}>
                <span>{item.name}</span>
                <Form method="post">
                  <input type="hidden" name="intent" value="checklist_move" />
                  <input type="hidden" name="itemId" value={item.id} />
                  <button type="submit" name="direction" value="up" className="maali-button-secondary" disabled={index === 0}>
                    Up
                  </button>
                  <button type="submit" name="direction" value="down" className="maali-button-secondary" disabled={index === survey.checklist.length - 1}>
                    Down
                  </button>
                </Form>
                <Form method="post">
                  <input type="hidden" name="intent" value="checklist_remove" />
                  <input type="hidden" name="itemId" value={item.id} />
                  <button type="submit" className="maali-button-secondary">
                    Remove
                  </button>
                </Form>
              </li>
            ))}
          </ul>
          <Form method="post" className="maali-filters">
            <input type="hidden" name="intent" value="checklist_add" />
            <label>
              New item
              <input name="name" required />
            </label>
            <button type="submit" className="maali-button-secondary">
              Add item
            </button>
          </Form>
        </div>
      ) : null}
    </section>
  );
}

function ObservationFields({ observation }: { observation?: SurveyEditorView["observations"][number] }) {
  return (
    <>
      <div className="maali-split">
        <label>
          Plant identification
          <input name="plantIdentification" defaultValue={observation?.plantIdentification} required />
        </label>
        <label>
          Observed condition
          <input name="observedCondition" defaultValue={observation?.observedCondition} required />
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
      <label>
        Corrective action taken
        <textarea name="correctiveAction" rows={2} defaultValue={observation?.correctiveAction} />
      </label>
      <label>
        Additional notes
        <textarea name="additionalNotes" rows={2} defaultValue={observation?.additionalNotes} />
      </label>
    </>
  );
}

function ObservationsSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  return (
    <section className="maali-section">
      <h2>C. Plant health observations</h2>
      {survey.observations.length === 0 ? <p className="maali-note">No observations recorded yet.</p> : null}
      <div className="maali-cards">
        {survey.observations.map((observation) => (
          <div className="maali-card" key={observation.id}>
            <Form method="post" className="maali-form" key={JSON.stringify(observation)}>
              <input type="hidden" name="intent" value="observation_save" />
              <input type="hidden" name="observationId" value={observation.id} />
              <fieldset disabled={!editable} className="maali-fieldset">
                <ObservationFields observation={observation} />
                {editable ? <SaveButton>Save observation</SaveButton> : null}
              </fieldset>
            </Form>
            {editable ? (
              <Form method="post">
                <input type="hidden" name="intent" value="observation_delete" />
                <input type="hidden" name="observationId" value={observation.id} />
                <button type="submit" className="maali-button-secondary">
                  Delete observation
                </button>
              </Form>
            ) : null}
          </div>
        ))}
      </div>
      {editable ? (
        <details className="maali-card">
          <summary>Add a plant observation</summary>
          <Form method="post" className="maali-form" key={`new-observation-${survey.observations.length}`}>
            <input type="hidden" name="intent" value="observation_save" />
            <ObservationFields />
            <SaveButton>Add observation</SaveButton>
          </Form>
        </details>
      ) : null}
    </section>
  );
}

function PhotosSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  return (
    <section className="maali-section">
      <h2>D. Photographic documentation</h2>
      {(Object.keys(PHOTO_LABELS) as (keyof typeof PHOTO_LABELS)[]).map((category) => {
        const photos = survey.photos.filter((p) => p.category === category);
        return (
          <div key={category} className="maali-photo-group">
            <h3>{PHOTO_LABELS[category]}</h3>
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
                          <input name="caption" defaultValue={photo.caption ?? ""} placeholder="Caption" />
                          <select name="category" defaultValue={photo.category}>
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
                          <button type="submit" className="maali-button-secondary">
                            Delete
                          </button>
                        </Form>
                      </>
                    ) : (
                      <figcaption>{photo.caption}</figcaption>
                    )}
                  </figure>
                ))}
              </div>
            ) : (
              <p className="maali-note">No photographs in this category.</p>
            )}
          </div>
        );
      })}
      {editable ? (
        <Form method="post" encType="multipart/form-data" className="maali-form maali-card" key={`upload-${survey.photos.length}`}>
          <input type="hidden" name="intent" value="photo_upload" />
          <h3>Upload photographs</h3>
          <div className="maali-split">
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
              Caption (optional)
              <input name="caption" />
            </label>
          </div>
          <label>
            Images (JPEG, PNG or WebP, up to 10 at a time)
            <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required />
          </label>
          <SaveButton>Upload</SaveButton>
        </Form>
      ) : null}
    </section>
  );
}

function FollowUpSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  const f = survey.followUp;
  return (
    <section className="maali-section">
      <h2>E. Actions taken and follow-up</h2>
      <Form method="post" className="maali-form" key={`followup-${JSON.stringify(f)}`}>
        <input type="hidden" name="intent" value="followup" />
        <fieldset disabled={!editable} className="maali-fieldset">
          <label>
            Recorded actions
            <textarea name="recordedActions" rows={2} defaultValue={f.recordedActions} />
          </label>
          <label>
            Corrective treatment
            <textarea name="correctiveTreatment" rows={2} defaultValue={f.correctiveTreatment} />
          </label>
          <label>
            Technician remarks
            <textarea name="technicianRemarks" rows={2} defaultValue={f.technicianRemarks} />
          </label>
          <label>
            Recommendations
            <textarea name="recommendations" rows={2} defaultValue={f.recommendations} />
          </label>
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
          {editable ? <SaveButton>Save follow-up</SaveButton> : null}
        </fieldset>
      </Form>
    </section>
  );
}

function SignaturesSection({ survey, editable }: { survey: SurveyEditorView; editable: boolean }) {
  return (
    <section className="maali-section">
      <h2>F. Verification and sign-off</h2>
      <div className="maali-cards">
        {survey.signatures.map((signature) => {
          const allowed = editable && (signature.kind !== "AUTHORIZED_SIGNATORY" || survey.isAdmin);
          return (
            <div className="maali-card" key={signature.kind}>
              <h3>{SIGNATURE_LABELS[signature.kind]}</h3>
              {signature.pending ? (
                <p className="maali-pending">Signature pending</p>
              ) : (
                <>
                  {signature.url ? <img className="maali-signature" src={signature.url} alt={`${SIGNATURE_LABELS[signature.kind]} signature`} /> : null}
                  <p className="maali-note">
                    Signed by {signature.signerName}
                    {signature.signedAt ? ` on ${new Date(signature.signedAt).toLocaleString("en-GB")}` : ""}
                  </p>
                </>
              )}
              {allowed ? (
                <>
                  <Form method="post" className="maali-form" key={`${signature.kind}-${signature.signedAt}`}>
                    <input type="hidden" name="intent" value="signature_save" />
                    <input type="hidden" name="kind" value={signature.kind} />
                    <label>
                      Signer name
                      <input name="signerName" defaultValue={signature.signerName ?? ""} required />
                    </label>
                    <SignaturePad name="signature" />
                    <SaveButton>{signature.pending ? "Save signature" : "Replace signature"}</SaveButton>
                  </Form>
                  {!signature.pending ? (
                    <Form method="post">
                      <input type="hidden" name="intent" value="signature_clear" />
                      <input type="hidden" name="kind" value={signature.kind} />
                      <button type="submit" className="maali-button-secondary">
                        Mark as pending
                      </button>
                    </Form>
                  ) : null}
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
