import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { SurveyFilters } from "../components/survey-filters";
import { SurveyTable, type SurveyRow } from "../components/survey-table";
import { STATUS_COLORS, activityText, relativeTime, statusText } from "../components/ui";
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
    changesRequested: stats.counts.CHANGES_REQUESTED ?? 0,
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
  const kpis = [
    { label: "Total surveys", value: data.total, tone: "green", to: "/app/surveys" },
    { label: "Awaiting your review", value: data.awaitingReview, tone: "amber", to: "/app/surveys?status=AWAITING_ADMIN_REVIEW" },
    { label: "In progress", value: data.inProgress, tone: "blue", to: "/app/surveys?status=IN_PROGRESS" },
    { label: "Published reports", value: data.submitted, tone: "green", to: "/app/surveys?status=SUBMITTED" },
  ];
  const pipeline = [
    { status: "DRAFT", count: data.draft },
    { status: "IN_PROGRESS", count: data.inProgress },
    { status: "AWAITING_ADMIN_REVIEW", count: data.awaitingReview },
    { status: "CHANGES_REQUESTED", count: data.changesRequested },
    { status: "APPROVED", count: data.approved },
    { status: "SUBMITTED", count: data.submitted },
  ];

  return (
    <s-page heading="Dashboard">
      <div className="maali-stack">
        <div className="maali-row">
          <p className="maali-lead">
            {data.filtered
              ? "Showing figures for the filters you applied."
              : "An overview of maintenance visits across all customers."}
          </p>
          <Link className="maali-button" to="/app/surveys/new">
            Create survey
          </Link>
        </div>

        <div className="maali-grid">
          {kpis.map((kpi) => (
            <Link className="maali-stat" data-tone={kpi.tone} key={kpi.label} to={kpi.to}>
              <span>{kpi.label}</span>
              <strong>{kpi.value}</strong>
            </Link>
          ))}
        </div>

        <section className="maali-card">
          <header>
            <h2>Survey pipeline</h2>
            <span className="maali-note">{data.total} total</span>
          </header>
          <div className="maali-pipeline" role="img" aria-label="Surveys by status">
            {data.total > 0
              ? pipeline.map((step) =>
                  step.count ? (
                    <span
                      key={step.status}
                      style={{ width: `${(step.count / data.total) * 100}%`, background: STATUS_COLORS[step.status] }}
                      title={`${statusText(step.status)}: ${step.count}`}
                    />
                  ) : null,
                )
              : null}
          </div>
          <div className="maali-legend">
            {pipeline.map((step) => (
              <span key={step.status}>
                <i style={{ background: STATUS_COLORS[step.status] }} />
                {statusText(step.status)} <strong>{step.count}</strong>
              </span>
            ))}
          </div>
        </section>

        <details className="maali-card" open={data.filtered}>
          <summary>Filter dashboard</summary>
          <SurveyFilters
            action="/app"
            customers={data.customers}
            technicians={data.technicians}
            values={data.values}
          />
        </details>

        <div className="maali-columns">
          <section className="maali-card maali-card-flush">
            <header>
              <h2>{data.filtered ? "Matching surveys" : "Latest surveys"}</h2>
              <Link className="maali-button-plain" to="/app/surveys">
                View all
              </Link>
            </header>
            <SurveyTable
              rows={data.rows}
              emptyTitle={data.filtered ? "No surveys match these filters" : "No surveys yet"}
              emptyAction={
                <Link className="maali-button" to="/app/surveys/new">
                  Create your first survey
                </Link>
              }
            />
          </section>

          <div className="maali-stack">
            <section className="maali-card">
              <h2>WhatsApp delivery</h2>
              <div className="maali-split">
                <div className="maali-stat">
                  <span>Sent</span>
                  <strong>{data.whatsappSent}</strong>
                </div>
                <div className="maali-stat" data-tone={data.whatsappFailed ? "red" : "gray"}>
                  <span>Failed</span>
                  <strong>{data.whatsappFailed}</strong>
                </div>
              </div>
            </section>
            <section className="maali-card">
              <h2>Recent activity</h2>
              {data.recent.length === 0 ? (
                <p className="maali-note">Nothing has happened yet.</p>
              ) : (
                <ul className="maali-feed">
                  {data.recent.map((entry) => (
                    <li key={entry.id}>
                      <div>
                        <p>
                          <strong>{entry.actor}</strong> {activityText(entry.action)}
                        </p>
                        <time dateTime={entry.createdAt} suppressHydrationWarning>
                          {relativeTime(entry.createdAt)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </s-page>
  );
}
