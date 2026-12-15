import type { LoaderFunctionArgs } from "react-router";
import { Form, Link, useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireTechnician } from "../services/auth/technician.server";
import { formatVisitDate, isSurveyStatus, statusLabel } from "../services/survey/domain";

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
  return (
    <section>
      <h1>My assigned visits</h1>
      <Form method="get" className="maali-filters" key={`${q}-${status}`}>
        <label>
          Search
          <input name="q" defaultValue={q} placeholder="Reference, customer, location, order" />
        </label>
        <label>
          Status
          <select name="status" defaultValue={status}>
            <option value="">All</option>
            {["DRAFT", "IN_PROGRESS", "AWAITING_ADMIN_REVIEW", "CHANGES_REQUESTED", "APPROVED", "SUBMITTED"].map(
              (value) => (
                <option key={value} value={value}>
                  {statusLabel(value)}
                </option>
              ),
            )}
          </select>
        </label>
        <button type="submit" className="maali-button">
          Search
        </button>
        <Link to="/tech" className="maali-button-secondary">
          Clear
        </Link>
      </Form>
      {surveys.length === 0 ? (
        <p className="maali-note">No visits match. New assignments from your admin appear here.</p>
      ) : (
        <div className="maali-cards">
          {surveys.map((survey) => (
            <Link key={survey.id} to={`/tech/surveys/${survey.id}`} className="maali-card maali-tech-visit">
              <strong>{survey.reference}</strong>
              <span>{survey.customer}</span>
              <span className="maali-note">
                {survey.visitDate} · {survey.location}
              </span>
              <span className="maali-status">{statusLabel(survey.status)}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
