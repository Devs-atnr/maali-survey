import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { SurveyFilters } from "../components/survey-filters";
import { SurveyTable, type SurveyRow } from "../components/survey-table";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  filterValues,
  filtersFromSearch,
  formatVisitDate,
} from "../services/survey/domain";
import {
  listFilterOptions,
  listSurveys,
} from "../services/survey/survey.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const url = new URL(request.url);
  const [options, surveys] = await Promise.all([
    listFilterOptions(shop.id),
    listSurveys(shop.id, filtersFromSearch(url.searchParams)),
  ]);
  const rows: SurveyRow[] = surveys.map((survey) => ({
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
    rows,
    customers: options.customers,
    technicians: options.technicians,
    values: filterValues(url.searchParams),
  };
};

export default function SurveysPage() {
  const data = useLoaderData<typeof loader>();

  return (
    <s-page heading="All surveys">
      <s-section>
        <div className="maali-actions">
          <Link className="maali-button" to="/app/surveys/new">
            Create survey
          </Link>
        </div>
        <SurveyFilters
          action="/app/surveys"
          customers={data.customers}
          technicians={data.technicians}
          values={data.values}
        />
        <SurveyTable rows={data.rows} />
      </s-section>
    </s-page>
  );
}
