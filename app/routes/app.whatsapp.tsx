import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";
import { Banner, EmptyState, StatusBadge } from "../components/ui";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const notifications = await prisma.whatsAppNotification.findMany({
    where: { survey: { shopId: shop.id } },
    include: { survey: { select: { reference: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return {
    notifications: notifications.map((notification) => ({
      id: notification.id,
      reference: notification.survey.reference,
      status: notification.status,
      toPhone: notification.toPhone,
      attemptCount: notification.attemptCount,
      createdAt: notification.createdAt.toISOString(),
    })),
  };
};

export default function WhatsAppPage() {
  const { notifications } = useLoaderData<typeof loader>();

  return (
    <s-page heading="WhatsApp">
      <div className="maali-stack">
        <Banner tone="info">
          WhatsApp sending isn’t connected yet, so publishing a survey doesn’t send a message.
          Delivery records will appear here once the WhatsApp Cloud API is set up.
        </Banner>
        <section className="maali-card maali-card-flush">
          <header>
            <h2>Message log</h2>
            <span className="maali-note">Latest 50</span>
          </header>
          {notifications.length === 0 ? (
            <EmptyState icon="✉" title="No messages yet">
              Report notifications sent to customers will be listed here with their delivery status.
            </EmptyState>
          ) : (
            <div className="maali-table-wrap">
              <table className="maali-table">
                <thead>
                  <tr>
                    <th>Survey</th>
                    <th>Phone</th>
                    <th>Status</th>
                    <th>Attempts</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {notifications.map((notification) => (
                    <tr key={notification.id}>
                      <td className="maali-cell-main">{notification.reference}</td>
                      <td>{notification.toPhone}</td>
                      <td>
                        <StatusBadge status={notification.status} />
                      </td>
                      <td>{notification.attemptCount}</td>
                      <td>{new Date(notification.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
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
