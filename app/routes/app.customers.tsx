import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  syncErrorMessage,
  syncShopifyCustomers,
} from "../services/shopify/customer-sync.server";

export { headers } from "../shopify-boundary";

type SyncResult = { synced?: number; truncated?: boolean; error?: string };

async function runSync(
  context: Awaited<ReturnType<typeof requireAdmin>>,
): Promise<SyncResult> {
  try {
    return await syncShopifyCustomers({
      admin: context.admin,
      shopId: context.shop.id,
      actorId: context.staff.id,
    });
  } catch (error) {
    if (error instanceof Response) throw error;
    return { error: syncErrorMessage(error) };
  }
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const context = await requireAdmin(request);
  const { shop } = context;

  const linked = await prisma.customer.count({
    where: { shopId: shop.id, shopifyCustomerId: { not: null } },
  });
  const autoSync = linked === 0 ? await runSync(context) : null;

  const customers = await prisma.customer.findMany({
    where: { shopId: shop.id },
    include: { _count: { select: { surveys: true, orders: true } } },
    orderBy: { name: "asc" },
  });

  return {
    autoSync,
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

export const action = async ({ request }: ActionFunctionArgs) => {
  const context = await requireAdmin(request);
  return runSync(context);
};

function SyncMessage({ result }: { result: SyncResult | null | undefined }) {
  if (!result) return null;
  if (result.error) return <p className="maali-error">{result.error}</p>;
  return (
    <p className="maali-note">
      Synced {result.synced} customers from Shopify.
      {result.truncated
        ? " Your store has more customers; press Sync again to continue updating."
        : ""}
    </p>
  );
}

export default function CustomersPage() {
  const { customers, autoSync } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const syncing = navigation.state !== "idle" && navigation.formMethod === "POST";

  return (
    <s-page heading="Customers">
      <s-section>
        <p className="maali-lead">
          Customers from your Shopify store, plus anyone added manually on a
          survey. WhatsApp consent stays off until a customer opts in.
        </p>
        <Form method="post" className="maali-actions">
          <button className="maali-button" type="submit" disabled={syncing}>
            {syncing ? "Syncing…" : "Sync from Shopify"}
          </button>
        </Form>
        <SyncMessage result={result ?? autoSync} />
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
                    <td>
                      {customer.shopifyCustomerId
                        ? customer.shopifyCustomerId.split("/").pop()
                        : "Not linked"}
                    </td>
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
