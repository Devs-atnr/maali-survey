import { Form, Link } from "react-router";
import { SURVEY_STATUSES } from "../services/survey/domain";
import { statusText } from "./ui";

type Option = { id: string; name: string };

export function SurveyFilters({
  action,
  customers,
  technicians,
  values,
}: {
  action: string;
  customers: Option[];
  technicians: Option[];
  values: {
    q: string;
    from: string;
    to: string;
    customer: string;
    technician: string;
    status: string;
    order: string;
  };
}) {
  const active = Object.values(values).some(Boolean);

  return (
    <Form className="maali-filters" method="get" action={action} key={JSON.stringify(values)}>
      <label className="maali-filter-search">
        Search
        <input
          type="search"
          name="q"
          defaultValue={values.q}
          placeholder="Reference, customer, location, phone…"
        />
      </label>
      <label>
        Status
        <select name="status" defaultValue={values.status}>
          <option value="">All statuses</option>
          {SURVEY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {statusText(status)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Customer
        <select name="customer" defaultValue={values.customer}>
          <option value="">All customers</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Technician
        <select name="technician" defaultValue={values.technician}>
          <option value="">All technicians</option>
          {technicians.map((technician) => (
            <option key={technician.id} value={technician.id}>
              {technician.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        From
        <input type="date" name="from" defaultValue={values.from} />
      </label>
      <label>
        To
        <input type="date" name="to" defaultValue={values.to} />
      </label>
      <label>
        Shopify order
        <input name="order" defaultValue={values.order} placeholder="#1001" />
      </label>
      <div className="maali-actions">
        <button className="maali-button" type="submit">
          Apply filters
        </button>
        {active ? (
          <Link className="maali-button-plain" to={action}>
            Clear
          </Link>
        ) : null}
      </div>
    </Form>
  );
}
