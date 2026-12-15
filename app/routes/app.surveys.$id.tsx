import { Fragment } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { requireAdmin } from "../services/auth/admin-context.server";
import { formatVisitDate, statusLabel } from "../services/survey/domain";
import { getSurveyForShop } from "../services/survey/survey.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const survey = await getSurveyForShop(shop.id, params.id || "");
  if (!survey) {
    throw new Response("Survey not found.", { status: 404 });
  }
  const notice = new URL(request.url).searchParams.get("notice");

  return {
    notice,
    reference: survey.reference,
    status: survey.status,
    customer: survey.customer.name,
    shopifyCustomerId: survey.customer.shopifyCustomerId,
    email: survey.customer.email,
    phone: survey.customer.phone,
    address: survey.customer.address,
    orderNumber: survey.serviceOrder.orderNumber,
    shopifyOrderId: survey.serviceOrder.shopifyOrderId,
    location: survey.serviceLocation,
    visitDate: formatVisitDate(survey.visitDate),
    visitDay: survey.visitDay,
    visitStartTime: survey.visitStartTime,
    visitEndTime: survey.visitEndTime,
    technicians: survey.assignments.map((assignment) => assignment.staffUser.name),
    totalPlants: survey.totalPlants,
    replacementRequired: survey.replacementRequired,
    additionalNotes: survey.additionalNotes,
    checklist: survey.checklist.map((item) => ({
      id: item.id,
      name: item.name,
      status: item.status,
      customerComment: item.customerComment,
      privateNote: item.privateNote,
    })),
    observationCount: survey.observations.length,
    photoCount: survey.photos.length,
  };
};

export default function SurveyDetailPage() {
  const survey = useLoaderData<typeof loader>();
  const facts = [
    ["Customer", survey.customer],
    ["Shopify customer ID", survey.shopifyCustomerId || "Not linked"],
    ["Email", survey.email || "Not recorded"],
    ["Phone", survey.phone || "Not recorded"],
    ["Address", survey.address || "Not recorded"],
    ["Shopify order", survey.orderNumber || "Manual visit"],
    ["Shopify order ID", survey.shopifyOrderId || "Not linked"],
    ["Service location", survey.location],
    ["Visit date", survey.visitDate],
    ["Visit day", survey.visitDay],
    ["Visit time", timeRange(survey.visitStartTime, survey.visitEndTime)],
    [
      "Technicians",
      survey.technicians.length ? survey.technicians.join(", ") : "Unassigned",
    ],
    ["Total plants maintained", String(survey.totalPlants)],
    ["Replacement required", survey.replacementRequired ? "Yes" : "No"],
    ["Additional notes", survey.additionalNotes || "None"],
  ];

  return (
    <s-page heading={survey.reference}>
      <s-section>
        <p className="maali-actions">
          <span className="maali-status">{statusLabel(survey.status)}</span>
          <Link className="maali-button-secondary" to="/app/surveys">
            All surveys
          </Link>
        </p>
        {survey.notice ? <p className="maali-warning">{survey.notice}</p> : null}
        <div className="maali-section">
          <h2>Customer and visit</h2>
          <dl className="maali-dl">
            {facts.map(([label, value]) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
        <div className="maali-section">
          <h2>Maintenance checklist</h2>
          <p className="maali-note">
            These items were copied from the checklist template when this survey
            was created. Later template edits will not change this visit.
            Technicians complete each item in the next phase.
          </p>
          <div className="maali-table-wrap">
            <table className="maali-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Customer comment</th>
                  <th>Private note</th>
                </tr>
              </thead>
              <tbody>
                {survey.checklist.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.status ? statusLabel(item.status) : "Not recorded"}</td>
                    <td>{item.customerComment || "None"}</td>
                    <td>{item.privateNote || "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="maali-section">
          <h2>Observations and photographs</h2>
          <p className="maali-note">
            {survey.observationCount} plant observations and {survey.photoCount}{" "}
            photographs are stored on this survey. Uploads and observations are
            added in the next phase.
          </p>
        </div>
      </s-section>
    </s-page>
  );
}

function timeRange(start: string | null, end: string | null) {
  if (!start && !end) return "Not recorded";
  return `${start || "—"} – ${end || "—"}`;
}
