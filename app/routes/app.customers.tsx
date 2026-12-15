import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const customers = await prisma.customer.findMany({
    where: { shopId: shop.id },
    include: { _count: { select: { surveys: true, orders: true } } },
    orderBy: { name: "asc" },
  });

  return {
    customers: customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      shopifyCustomerId: customer.shopifyCustomerId,
      surveys: customer._count.surveys,
      orders: customer._count.orders,
      whatsappConsent: customer.whatsappConsent,
    })),
  };
};

export default function CustomersPage() {
  const { customers } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Customers">
      <s-section>
        <p className="maali-lead">
          Customers are created from survey visits. Shopify customer IDs are
          stored only when a lookup succeeds. WhatsApp consent stays off until
          a customer opts in.
        </p>
        {customers.length === 0 ? (
          <p className="maali-note">No customers yet.</p>
        ) : (
          <div className="maali-table-wrap">
            <table className="maali-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Shopify customer</th>
                  <th>Orders</th>
                  <th>Surveys</th>
                  <th>WhatsApp consent</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id}>
                    <td>{customer.name}</td>
                    <td>{customer.email || "—"}</td>
                    <td>{customer.phone || "—"}</td>
                    <td>{customer.shopifyCustomerId || "Not linked"}</td>
                    <td>{customer.orders}</td>
                    <td>{customer.surveys}</td>
                    <td>{customer.whatsappConsent ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </s-section>
    </s-page>
  );
}
