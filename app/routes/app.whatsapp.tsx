import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";
import { statusLabel } from "../services/survey/domain";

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
    <s-page heading="WhatsApp logs">
      <s-section>
        <p className="maali-lead">
          Message sending is not connected yet. This page lists notification
          records that already exist. Submitting a survey does not send a
          WhatsApp message in this phase.
        </p>
        {notifications.length === 0 ? (
          <p className="maali-note">No WhatsApp notifications have been queued.</p>
        ) : (
          <div className="maali-table-wrap">
            <table className="maali-table">
              <thead>
                <tr>
                  <th>Survey</th>
                  <th>Status</th>
                  <th>Phone</th>
                  <th>Attempts</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((notification) => (
                  <tr key={notification.id}>
                    <td>{notification.reference}</td>
                    <td>{statusLabel(notification.status)}</td>
                    <td>{notification.toPhone}</td>
                    <td>{notification.attemptCount}</td>
                    <td>{new Date(notification.createdAt).toLocaleString("en-GB")}</td>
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
