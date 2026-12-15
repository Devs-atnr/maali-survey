import type { LoaderFunctionArgs } from "react-router";
import { Form, Link, useLoaderData } from "react-router";
import { EmptyState, StatusBadge, statusText } from "../components/ui";
import prisma from "../db.server";
import { requireTechnician } from "../services/auth/technician.server";
import { formatVisitDate, isSurveyStatus } from "../services/survey/domain";

const SURVEY_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "AWAITING_ADMIN_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "SUBMITTED",
] as const;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { staff } = await requireTechnician(request);
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") || "").trim();
  const status = params.get("status") || "";
  const surveys = await prisma.survey.findMany({
    where: {
      shopId: staff.shopId,
      assignments: { some: { staffUserId: staff.id } },
      status: isSurveyStatus(status) ? status : undefined,
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: "insensitive" } },
              { serviceLocation: { contains: q, mode: "insensitive" } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
              { serviceOrder: { orderNumber: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: { customer: true },
    orderBy: [{ visitDate: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  return {
    q,
    status,
    surveys: surveys.map((s) => ({
      id: s.id,
      reference: s.reference,
      customer: s.customer.name,
      location: s.serviceLocation,
      visitDate: formatVisitDate(s.visitDate),
      status: s.status,
    })),
  };
};

export default function TechnicianSurveys() {
  const { surveys, q, status } = useLoaderData<typeof loader>();
  const filtered = Boolean(q || status);
  const needsAction = surveys.filter((s) => s.status === "CHANGES_REQUESTED").length;
  return (
    <>
      <div className="maali-row">
        <div>
          <h1>My visits</h1>
          <p className="maali-note">
            {surveys.length} visit{surveys.length === 1 ? "" : "s"}
            {filtered ? " match your search" : " assigned to you"}
          </p>
        </div>
        {needsAction > 0 ? (
          <Link to="/tech?status=CHANGES_REQUESTED" className="maali-badge" data-tone="red">
            {needsAction} need{needsAction === 1 ? "s" : ""} changes
          </Link>
        ) : null}
      </div>
      <Form method="get" className="maali-tech-search" key={`${q}-${status}`}>
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Search visits"
          placeholder="Search customer, location or reference"
        />
        <select name="status" defaultValue={status} aria-label="Status">
          <option value="">All statuses</option>
          {SURVEY_STATUSES.map((value) => (
            <option key={value} value={value}>
              {statusText(value)}
            </option>
          ))}
        </select>
        <button type="submit" className="maali-button">
          Search
        </button>
        {filtered ? (
          <Link to="/tech" className="maali-button-plain">
            Clear
          </Link>
        ) : null}
      </Form>
      {surveys.length === 0 ? (
        <div className="maali-card">
          <EmptyState title={filtered ? "No visits match" : "No visits assigned yet"}>
            {filtered
              ? "Try a different search or status."
              : "When your admin assigns you a visit, it will appear here."}
          </EmptyState>
        </div>
      ) : (
        <div className="maali-tech-list">
          {surveys.map((survey) => (
            <Link key={survey.id} to={`/tech/surveys/${survey.id}`} className="maali-card maali-tech-visit">
              <div className="maali-tech-visit-date">
                <span>{survey.visitDate}</span>
              </div>
              <div className="maali-tech-visit-body">
                <strong>{survey.customer}</strong>
                <span className="maali-note">{survey.location}</span>
                <span className="maali-cell-sub">{survey.reference}</span>
              </div>
              <StatusBadge status={survey.status} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
