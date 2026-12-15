import { Form, Link } from "react-router";
import { SURVEY_STATUSES, statusLabel } from "../services/survey/domain";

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
  return (
    <Form
      className="maali-filters"
      method="get"
      action={action}
      key={JSON.stringify(values)}
    >
      <label>
        Search
        <input
          type="search"
          name="q"
          defaultValue={values.q}
          placeholder="Reference, customer, location"
        />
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
        Survey status
        <select name="status" defaultValue={values.status}>
          <option value="">All statuses</option>
          {SURVEY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {statusLabel(status)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Shopify order
        <input
          name="order"
          defaultValue={values.order}
          placeholder="Order number"
        />
      </label>
      <button className="maali-button" type="submit">
        Apply
      </button>
      <Link className="maali-button-secondary" to={action}>
        Clear
      </Link>
    </Form>
  );
}
