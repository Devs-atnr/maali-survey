import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { SurveyFilters } from "../components/survey-filters";
import { SurveyTable, type SurveyRow } from "../components/survey-table";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  filterValues,
  filtersFromSearch,
  formatVisitDate,
} from "../services/survey/domain";
import {
  dashboardCounts,
  listFilterOptions,
  listSurveys,
} from "../services/survey/survey.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const url = new URL(request.url);
  const filters = filtersFromSearch(url.searchParams);
  const [stats, options, surveys] = await Promise.all([
    dashboardCounts(shop.id, filters),
    listFilterOptions(shop.id),
    listSurveys(shop.id, filters),
  ]);

  const rows: SurveyRow[] = surveys.slice(0, 8).map((survey) => ({
    id: survey.id,
    reference: survey.reference,
    customer: survey.customer.name,
    order: survey.serviceOrder.orderNumber || "Manual visit",
    visitDate: formatVisitDate(survey.visitDate),
    technicians:
      survey.assignments.map((assignment) => assignment.staffUser.name).join(", ") ||
      "Unassigned",
    status: survey.status,
    location: survey.serviceLocation,
  }));

  return {
    total: stats.total,
    draft: stats.counts.DRAFT ?? 0,
    inProgress: stats.counts.IN_PROGRESS ?? 0,
    awaitingReview: stats.counts.AWAITING_ADMIN_REVIEW ?? 0,
    approved: stats.counts.APPROVED ?? 0,
    submitted: stats.counts.SUBMITTED ?? 0,
    whatsappSent: stats.whatsappSent,
    whatsappFailed: stats.whatsappFailed,
    recent: stats.recent.map((entry) => ({
      id: entry.id,
      action: entry.action,
      actor: entry.actor?.name || "System",
      createdAt: entry.createdAt.toISOString(),
    })),
    rows,
    customers: options.customers,
    technicians: options.technicians,
    values: filterValues(url.searchParams),
    filtered: url.searchParams.size > 0,
  };
};

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const cards = [
    ["Total surveys", data.total],
    ["Draft surveys", data.draft],
    ["Surveys in progress", data.inProgress],
    ["Awaiting admin review", data.awaitingReview],
    ["Approved surveys", data.approved],
    ["Submitted surveys", data.submitted],
    ["WhatsApp messages sent", data.whatsappSent],
    ["WhatsApp delivery failures", data.whatsappFailed],
  ] as const;

  return (
    <s-page heading="Dashboard">
      <s-section>
        <p className="maali-lead">
          Maintenance visit surveys for this shop. Counts follow the filters
          below.
        </p>
        <SurveyFilters
          action="/app"
          customers={data.customers}
          technicians={data.technicians}
          values={data.values}
        />
        <div className="maali-grid">
          {cards.map(([label, value]) => (
            <article className="maali-stat" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
        <div className="maali-section">
          <h2>{data.filtered ? "Matching surveys" : "Latest surveys"}</h2>
          <SurveyTable rows={data.rows} />
        </div>
        <div className="maali-section">
          <h2>Recent survey activity</h2>
          {data.recent.length === 0 ? (
            <p className="maali-note">No activity yet.</p>
          ) : (
            <ul>
              {data.recent.map((entry) => (
                <li key={entry.id}>
                  {entry.actor} · {entry.action.replaceAll(".", " ")} ·{" "}
                  {new Date(entry.createdAt).toLocaleString("en-GB")}
                </li>
              ))}
            </ul>
          )}
        </div>
      </s-section>
    </s-page>
  );
}
