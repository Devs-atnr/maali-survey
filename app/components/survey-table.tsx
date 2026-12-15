import { Link } from "react-router";
import { EmptyState, StatusBadge } from "./ui";

export type SurveyRow = {
  id: string;
  reference: string;
  customer: string;
  order: string;
  visitDate: string;
  technicians: string;
  status: string;
  location: string;
};

export function SurveyTable({
  rows,
  emptyTitle = "No surveys match these filters",
  emptyAction,
}: {
  rows: SurveyRow[];
  emptyTitle?: string;
  emptyAction?: React.ReactNode;
}) {
  if (rows.length === 0) {
    return (
      <EmptyState icon="⌕" title={emptyTitle} action={emptyAction}>
        Try clearing a filter, or create a new survey for a visit.
      </EmptyState>
    );
  }

  return (
    <div className="maali-table-wrap">
      <table className="maali-table">
        <thead>
          <tr>
            <th>Survey</th>
            <th>Customer</th>
            <th>Visit date</th>
            <th>Technicians</th>
            <th>Order</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <Link to={`/app/surveys/${row.id}`}>{row.reference}</Link>
              </td>
              <td>
                <span className="maali-cell-main">{row.customer}</span>
                <span className="maali-cell-sub">{row.location}</span>
              </td>
              <td>{row.visitDate}</td>
              <td>{row.technicians}</td>
              <td className={row.order === "Manual visit" ? "maali-muted" : undefined}>{row.order}</td>
              <td>
                <StatusBadge status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
