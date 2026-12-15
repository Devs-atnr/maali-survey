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
import { ActionResult, Badge, Banner } from "../components/ui";

const ROLE_LABELS = { SUPER_ADMIN: "Owner", ADMIN: "Admin", TECHNICIAN: "Technician" } as const;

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
      <div className="maali-stack">
        <p className="maali-lead">
          Technicians use the mobile portal at <strong>{portalUrl}</strong>. They only see
          visits assigned to them and cannot publish reports or send WhatsApp messages.
        </p>
        {!emailEnabled ? (
          <Banner tone="info">
            Email sign-in isn’t set up yet. Use <strong>Copy login link</strong> and send it to
            the technician on WhatsApp or SMS. Each link works once and expires after {linkHours}{" "}
            hours.
          </Banner>
        ) : null}
        <ActionResult result={result} />
        {result?.link ? (
          <section className="maali-card">
            <h2>Login link for {result.linkFor}</h2>
            <p className="maali-note">Works once · expires in {linkHours} hours</p>
            <div className="maali-inline-form">
              <input
                readOnly
                value={result.link}
                aria-label="Login link"
                onFocus={(event) => event.currentTarget.select()}
                style={{ flex: "1 1 280px" }}
              />
              <button
                type="button"
                className="maali-button"
                onClick={() => navigator.clipboard?.writeText(result.link || "")}
              >
                Copy link
              </button>
            </div>
          </section>
        ) : null}

        <section className="maali-card">
          <h2>Add a technician</h2>
          <Form className="maali-inline-form" method="post" key={staff.length}>
            <input type="hidden" name="intent" value="create" />
            <label>
              Full name
              <input name="name" required />
            </label>
            <label>
              Email
              <input name="email" type="email" required />
            </label>
            <button className="maali-button" type="submit">
              Add technician
            </button>
          </Form>
        </section>

        <section className="maali-card maali-card-flush">
          <header>
            <h2>Staff</h2>
            <span className="maali-note">{staff.length} people</span>
          </header>
          <div className="maali-table-wrap">
            <table className="maali-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Portal access</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((person) => (
                  <tr key={person.id}>
                    <td>
                      <span className="maali-cell-main">{person.name}</span>
                      <span className="maali-cell-sub">{person.email}</span>
                    </td>
                    <td>{ROLE_LABELS[person.role]}</td>
                    <td>
                      <Badge tone={person.active ? "green" : "gray"}>{person.active ? "Active" : "Inactive"}</Badge>
                    </td>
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
                                    Email link
                                  </button>
                                </Form>
                              ) : null}
                            </>
                          ) : null}
                          <Form method="post">
                            <input type="hidden" name="intent" value={person.active ? "deactivate" : "activate"} />
                            <input type="hidden" name="staffId" value={person.id} />
                            <button
                              type="submit"
                              className={person.active ? "maali-button-plain" : "maali-button-secondary"}
                            >
                              {person.active ? "Deactivate" : "Reactivate"}
                            </button>
                          </Form>
                        </div>
                      ) : (
                        <span className="maali-note">Signs in through Shopify</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </s-page>
  );
}
