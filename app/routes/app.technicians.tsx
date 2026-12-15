import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  ADMIN_LINK_HOURS,
  createLoginLink,
  requestEmailLogin,
} from "../services/auth/technician.server";
import { recordAudit } from "../services/audit.server";
import { emailConfigured } from "../services/email.server";
import {
  createTechnician,
  listStaff,
  setStaffActive,
  technicianForShop,
  validateTechnician,
} from "../services/staff.server";
import { statusLabel } from "../services/survey/domain";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const staff = await listStaff(shop.id);
  return {
    emailEnabled: emailConfigured(),
    linkHours: ADMIN_LINK_HOURS,
    portalUrl: `${(process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "")}/tech`,
    staff: staff.map((person) => ({
      id: person.id,
      name: person.name,
      email: person.email,
      role: person.role,
      active: person.active,
    })),
  };
};

type ActionResult = { error?: string; message?: string; link?: string; linkFor?: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { shop, staff } = await requireAdmin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "create");
  const staffId = String(form.get("staffId") || "");

  try {
    if (intent === "copy_link") {
      const technician = await technicianForShop(shop.id, staffId);
      const link = await createLoginLink(technician.id, ADMIN_LINK_HOURS * 60);
      await recordAudit({
        shopId: shop.id,
        actorId: staff.id,
        action: "technician.login_link_created",
        entityType: "StaffUser",
        entityId: technician.id,
      });
      return { link, linkFor: technician.name };
    }
    if (intent === "email_link") {
      const technician = await technicianForShop(shop.id, staffId);
      const { emailEnabled } = await requestEmailLogin(technician.email);
      if (!emailEnabled) return { error: "SMTP is not configured, so emails cannot be sent yet." };
      return { message: `Login link emailed to ${technician.email}.` };
    }
    if (intent === "deactivate" || intent === "activate") {
      const technician = await setStaffActive({
        shopId: shop.id,
        actorId: staff.id,
        staffId,
        active: intent === "activate",
      });
      return {
        message:
          intent === "activate"
            ? `${technician.name} can sign in again.`
            : `${technician.name} is deactivated and signed out of the portal.`,
      };
    }

    const name = String(form.get("name") || "");
    const email = String(form.get("email") || "");
    const validation = validateTechnician(name, email);
    if (validation) return { error: validation };
    await createTechnician({ shopId: shop.id, actorId: staff.id, name, email });
    return { message: `Added ${name.trim()}.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Something went wrong." };
  }
};

export default function TechniciansPage() {
  const { staff, emailEnabled, portalUrl, linkHours } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Technicians">
      <s-section>
        <p className="maali-lead">
          Technicians sign in to the mobile portal at <strong>{portalUrl}</strong>. They only
          see visits assigned to them, can save drafts and submit for review, and cannot
          publish reports or send WhatsApp messages.
        </p>
        {!emailEnabled ? (
          <p className="maali-warning">
            Email sign-in is not configured yet (SMTP settings are missing). Use “Copy login
            link” and send the link to the technician yourself. Each link works once and
            expires after {linkHours} hours.
          </p>
        ) : null}
        {result?.error ? <p className="maali-error">{result.error}</p> : null}
        {result?.message ? <p className="maali-success">{result.message}</p> : null}
        {result?.link ? (
          <div className="maali-success">
            <p>
              One-time login link for {result.linkFor} (expires in {linkHours} hours):
            </p>
            <input
              readOnly
              value={result.link}
              onFocus={(event) => event.currentTarget.select()}
              style={{ width: "100%" }}
            />
            <button
              type="button"
              className="maali-button-secondary"
              onClick={() => navigator.clipboard?.writeText(result.link || "")}
            >
              Copy to clipboard
            </button>
          </div>
        ) : null}
        <Form className="maali-form" method="post" key={staff.length}>
          <input type="hidden" name="intent" value="create" />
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
                  <th>Portal access</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((person) => (
                  <tr key={person.id}>
                    <td>{person.name}</td>
                    <td>{person.email}</td>
                    <td>{statusLabel(person.role)}</td>
                    <td>{person.active ? "Yes" : "No"}</td>
                    <td>
                      {person.role === "TECHNICIAN" ? (
                        <div className="maali-actions">
                          {person.active ? (
                            <>
                              <Form method="post">
                                <input type="hidden" name="intent" value="copy_link" />
                                <input type="hidden" name="staffId" value={person.id} />
                                <button type="submit" className="maali-button-secondary">
                                  Copy login link
                                </button>
                              </Form>
                              {emailEnabled ? (
                                <Form method="post">
                                  <input type="hidden" name="intent" value="email_link" />
                                  <input type="hidden" name="staffId" value={person.id} />
                                  <button type="submit" className="maali-button-secondary">
                                    Email login link
                                  </button>
                                </Form>
                              ) : null}
                            </>
                          ) : null}
                          <Form method="post">
                            <input
                              type="hidden"
                              name="intent"
                              value={person.active ? "deactivate" : "activate"}
                            />
                            <input type="hidden" name="staffId" value={person.id} />
                            <button type="submit" className="maali-button-secondary">
                              {person.active ? "Deactivate" : "Activate"}
                            </button>
                          </Form>
                        </div>
                      ) : (
                        <span className="maali-note">Uses Shopify admin</span>
                      )}
                    </td>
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
