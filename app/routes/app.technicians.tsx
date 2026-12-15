import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  createTechnician,
  listStaff,
  validateTechnician,
} from "../services/staff.server";
import { statusLabel } from "../services/survey/domain";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const staff = await listStaff(shop.id);
  return {
    staff: staff.map((person) => ({
      id: person.id,
      name: person.name,
      email: person.email,
      role: person.role,
      active: person.active,
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, staff } = await requireAdmin(request);
  const form = await request.formData();
  const name = String(form.get("name") || "");
  const email = String(form.get("email") || "");
  const validation = validateTechnician(name, email);
  if (validation) return { error: validation };

  try {
    await createTechnician({
      shopId: shop.id,
      actorId: staff.id,
      name,
      email,
    });
    return { error: null };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not add the technician.",
    };
  }
};

export default function TechniciansPage() {
  const { staff } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Technicians">
      <s-section>
        <p className="maali-lead">
          Technician records are stored for survey assignment. Their mobile
          login is not available yet, and they cannot publish reports or send
          WhatsApp messages.
        </p>
        {result?.error ? <p className="maali-error">{result.error}</p> : null}
        <Form className="maali-form" method="post" key={staff.length}>
          <div className="maali-split">
            <label>
              Name
              <input name="name" required />
            </label>
            <label>
              Email
              <input name="email" type="email" required />
            </label>
          </div>
          <button className="maali-button" type="submit">
            Add technician
          </button>
        </Form>
        <div className="maali-section">
          <div className="maali-table-wrap">
            <table className="maali-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Active</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((person) => (
                  <tr key={person.id}>
                    <td>{person.name}</td>
                    <td>{person.email}</td>
                    <td>{statusLabel(person.role)}</td>
                    <td>{person.active ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </s-section>
    </s-page>
  );
}
