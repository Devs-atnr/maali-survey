import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router";
import { Badge, EmptyState } from "../components/ui";
import prisma from "../db.server";
import { recordAudit } from "../services/audit.server";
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
  const q = (new URL(request.url).searchParams.get("q") || "").trim();

  const customers = await prisma.customer.findMany({
    where: {
      shopId: shop.id,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q } },
              { shopifyCustomerId: { endsWith: `/${q}` } },
            ],
          }
        : {}),
    },
    include: { _count: { select: { surveys: true, orders: true } } },
    orderBy: { name: "asc" },
    take: 500,
  });

  return {
    q,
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

export const action = async ({ request }: ActionFunctionArgs): Promise<SyncResult & { message?: string }> => {
  const context = await requireAdmin(request);
  const form = await request.formData();
  if (form.get("intent") === "consent") {
    const customer = await prisma.customer.findFirst({
      where: { id: String(form.get("customerId") || ""), shopId: context.shop.id },
    });
    if (!customer) return { error: "Customer not found." };
    const consent = form.get("consent") === "yes";
    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        whatsappConsent: consent,
        whatsappConsentAt: consent ? new Date() : null,
        whatsappConsentSource: consent ? `admin:${context.staff.email}` : null,
      },
    });
    await recordAudit({
      shopId: context.shop.id,
      actorId: context.staff.id,
      action: consent ? "customer.whatsapp_consent_granted" : "customer.whatsapp_consent_revoked",
      entityType: "Customer",
      entityId: customer.id,
    });
    return {
      message: consent
        ? `Recorded WhatsApp consent for ${customer.name}.`
        : `Removed WhatsApp consent for ${customer.name}.`,
    };
  }
  return runSync(context);
};

function SyncMessage({ result }: { result: (SyncResult & { message?: string }) | null | undefined }) {
  if (!result) return null;
  if (result.error) return <p className="maali-error">{result.error}</p>;
  if (result.message) return <p className="maali-success">{result.message}</p>;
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
  const { customers, autoSync, q } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const syncing =
    navigation.state !== "idle" &&
    navigation.formMethod === "POST" &&
    navigation.formData?.get("intent") === "sync";

  return (
    <s-page heading="Customers">
      <div className="maali-stack">
        <div className="maali-row">
          <p className="maali-lead">
            Shopify customers plus anyone added manually on a survey. WhatsApp stays off
            until a customer opts in.
          </p>
          <Form method="post">
            <input type="hidden" name="intent" value="sync" />
            <button className="maali-button" type="submit" disabled={syncing}>
              {syncing ? "Syncing…" : "Sync from Shopify"}
            </button>
          </Form>
        </div>
        <SyncMessage result={result ?? autoSync} />

        <section className="maali-card maali-card-flush">
          <header>
            <Form method="get" className="maali-inline-form" key={q} style={{ flex: 1 }}>
              <input
                type="search"
                name="q"
                defaultValue={q}
                aria-label="Search customers"
                placeholder="Search by name, email, phone or Shopify ID"
                style={{ flex: "1 1 260px" }}
              />
              <button className="maali-button-secondary" type="submit">
                Search
              </button>
              {q ? (
                <Link className="maali-button-plain" to="/app/customers">
                  Clear
                </Link>
              ) : null}
            </Form>
          </header>
          {customers.length === 0 ? (
            <EmptyState
              title={q ? "No customers match that search" : "No customers yet"}
              action={
                q ? undefined : (
                  <span className="maali-note">Press “Sync from Shopify” to import your store’s customers.</span>
                )
              }
            >
              {q ? "Try a shorter name, or search by phone number or email." : null}
            </EmptyState>
          ) : (
            <div className="maali-table-wrap">
              <table className="maali-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Shopify</th>
                    <th>Orders</th>
                    <th>Surveys</th>
                    <th>WhatsApp</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <span className="maali-cell-main">{customer.name}</span>
                        <span className="maali-cell-sub">{customer.email || "No email"}</span>
                      </td>
                      <td>{customer.phone || <span className="maali-muted">—</span>}</td>
                      <td>
                        {customer.shopifyCustomerId ? (
                          <Badge tone="blue">#{customer.shopifyCustomerId.split("/").pop()}</Badge>
                        ) : (
                          <Badge tone="gray">Manual</Badge>
                        )}
                      </td>
                      <td>{customer.orders}</td>
                      <td>{customer.surveys}</td>
                      <td>
                        <Form method="post" className="maali-actions">
                          <input type="hidden" name="intent" value="consent" />
                          <input type="hidden" name="customerId" value={customer.id} />
                          <input type="hidden" name="consent" value={customer.whatsappConsent ? "no" : "yes"} />
                          <Badge tone={customer.whatsappConsent ? "green" : "gray"}>
                            {customer.whatsappConsent ? "Opted in" : "No consent"}
                          </Badge>
                          <button type="submit" className="maali-button-plain">
                            {customer.whatsappConsent ? "Remove" : "Record consent"}
                          </button>
                        </Form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </s-page>
  );
}
