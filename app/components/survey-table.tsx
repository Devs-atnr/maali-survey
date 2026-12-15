import { Link } from "react-router";
import { statusLabel } from "../services/survey/domain";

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

export function SurveyTable({ rows }: { rows: SurveyRow[] }) {
  if (rows.length === 0) {
    return <p className="maali-note">No surveys match these filters.</p>;
  }

  return (
    <div className="maali-table-wrap">
      <table className="maali-table">
        <thead>
          <tr>
            <th>Survey</th>
            <th>Customer</th>
            <th>Order</th>
            <th>Visit date</th>
            <th>Location</th>
            <th>Technicians</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <Link to={`/app/surveys/${row.id}`}>{row.reference}</Link>
              </td>
              <td>{row.customer}</td>
              <td>{row.order}</td>
              <td>{row.visitDate}</td>
              <td>{row.location}</td>
              <td>{row.technicians}</td>
              <td>
                <span className="maali-status">{statusLabel(row.status)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
