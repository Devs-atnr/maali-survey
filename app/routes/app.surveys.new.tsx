import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";
import { lookupShopifyParty } from "../services/shopify/lookup.server";
import {
  validateSurveyDraft,
  type SurveyDraftInput,
} from "../services/survey/domain";
import {
  createSurvey,
  listFilterOptions,
} from "../services/survey/survey.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const [options, templates] = await Promise.all([
    listFilterOptions(shop.id),
    prisma.checklistTemplate.findMany({
      where: { shopId: shop.id },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isDefault: true },
    }),
  ]);
  return { ...options, templates };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, shop, staff } = await requireAdmin(request);
  const form = await request.formData();
  const existingId = String(form.get("existingCustomerId") || "");
  const existing = existingId
    ? await prisma.customer.findFirst({ where: { id: existingId, shopId: shop.id } })
    : null;
  const enteredCustomerId = String(form.get("shopifyCustomerId") || "").trim();
  const enteredOrder = String(form.get("orderNumber") || "").trim();
  let warning: string | null = null;
  let party: Awaited<ReturnType<typeof lookupShopifyParty>>["party"] = existing
    ? {
        shopifyCustomerId: existing.shopifyCustomerId,
        name: existing.name,
        email: existing.email,
        phone: existing.phone,
        address: existing.address,
        shopifyOrderId: null,
        orderNumber: enteredOrder || null,
      }
    : null;

  if (!existing && (enteredCustomerId || enteredOrder)) {
    const lookup = await lookupShopifyParty(admin, {
      customerId: enteredCustomerId,
      orderNumber: enteredOrder,
    });
    warning = lookup.warning;
    party = lookup.party;
  }

  const draft: SurveyDraftInput = {
    customerName: String(form.get("customerName") || party?.name || ""),
    shopifyCustomerId: party?.shopifyCustomerId || null,
    email: String(form.get("email") || party?.email || "") || null,
    phone: String(form.get("phone") || party?.phone || "") || null,
    address: String(form.get("address") || party?.address || "") || null,
    orderNumber: party?.orderNumber || enteredOrder || null,
    shopifyOrderId: party?.shopifyOrderId || null,
    serviceLocation: String(
      form.get("serviceLocation") || party?.address || "",
    ),
    visitDate: String(form.get("visitDate") || ""),
    visitStartTime: String(form.get("visitStartTime") || "") || null,
    visitEndTime: String(form.get("visitEndTime") || "") || null,
    technicianIds: form.getAll("technicianIds").map(String),
    totalPlants: Number(form.get("totalPlants") || 0),
    replacementRequired: form.get("replacementRequired") === "yes",
    additionalNotes: String(form.get("additionalNotes") || "") || null,
    templateId: String(form.get("templateId") || "") || null,
  };

  const validation = validateSurveyDraft(draft);
  if (validation) return { error: validation, warning };

  try {
    const survey = await createSurvey({
      shopId: shop.id,
      actorId: staff.id,
      draft,
    });
    const notice = warning ? `?notice=${encodeURIComponent(warning)}` : "";
    return redirect(`/app/surveys/${survey.id}${notice}`);
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not create the survey.",
      warning,
    };
  }
};

export default function NewSurveyPage() {
  const { technicians, customers, templates } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Create survey">
      <Form className="maali-stack" method="post">
        <div>
          <Link className="maali-button-plain" to="/app/surveys">
            ← All surveys
          </Link>
        </div>
        <p className="maali-lead">
          Each maintenance visit gets its own survey, and one Shopify order can have
          many. Leave the Shopify fields blank to record a visit manually.
        </p>
        {result?.error ? <p className="maali-error">{result.error}</p> : null}
        {result?.warning ? <p className="maali-warning">{result.warning}</p> : null}

        <section className="maali-card maali-form">
          <header>
            <div className="maali-section-heading">
              <span className="maali-letter">1</span>
              <div>
                <h2>Customer</h2>
                <p className="maali-note">Pick a synced customer, or enter a new one.</p>
              </div>
            </div>
          </header>
          {customers.length > 0 ? (
            <label>
              Existing customer
              <select name="existingCustomerId" defaultValue="">
                <option value="">New customer — enter details below</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="maali-split">
            <label>
              Customer name
              <input name="customerName" placeholder="Not needed for an existing customer" />
            </label>
            <label>
              <span>
                Shopify customer ID <span className="maali-muted">(optional)</span>
              </span>
              <input name="shopifyCustomerId" placeholder="Numeric ID or GID" />
            </label>
          </div>
          <div className="maali-split">
            <label>
              Email
              <input name="email" type="email" />
            </label>
            <label>
              Phone
              <input name="phone" type="tel" />
            </label>
          </div>
          <label>
            Customer address
            <textarea name="address" rows={2} />
          </label>
        </section>

        <section className="maali-card maali-form">
          <header>
            <div className="maali-section-heading">
              <span className="maali-letter">2</span>
              <div>
                <h2>Visit</h2>
                <p className="maali-note">Where and when the maintenance takes place.</p>
              </div>
            </div>
          </header>
          <div className="maali-split">
            <label>
              Service location
              <input name="serviceLocation" required placeholder="e.g. 176-F PECHS Block 2, Karachi" />
            </label>
            <label>
              <span>
                Shopify order number <span className="maali-muted">(optional)</span>
              </span>
              <input name="orderNumber" placeholder="#1001" />
            </label>
          </div>
          <div className="maali-split-3">
            <label>
              Visit date
              <input name="visitDate" type="date" required />
            </label>
            <label>
              Start time
              <input name="visitStartTime" type="time" />
            </label>
            <label>
              End time
              <input name="visitEndTime" type="time" />
            </label>
          </div>
          <div className={templates.length > 1 ? "maali-split-3" : "maali-split"}>
            <label>
              Total plants maintained
              <input name="totalPlants" type="number" min="0" step="1" defaultValue="0" />
            </label>
            <label>
              Replacement required
              <select name="replacementRequired" defaultValue="no">
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>
            {templates.length > 1 ? (
              <label>
                Checklist template
                <select name="templateId" defaultValue={templates[0]?.id}>
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                      {template.isDefault ? " (default)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </section>

        <section className="maali-card maali-form">
          <header>
            <div className="maali-section-heading">
              <span className="maali-letter">3</span>
              <div>
                <h2>Team and notes</h2>
                <p className="maali-note">Assigned technicians see this visit in their portal.</p>
              </div>
            </div>
          </header>
          {technicians.length === 0 ? (
            <p className="maali-note">
              No technicians yet. You can create the survey now and assign someone later.
            </p>
          ) : (
            <fieldset className="maali-checks">
              <legend>Assigned technicians</legend>
              {technicians.map((technician) => (
                <label key={technician.id}>
                  <input type="checkbox" name="technicianIds" value={technician.id} />
                  {technician.name}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            <span>
              Additional visit notes <span className="maali-muted">(shown to the customer)</span>
            </span>
            <textarea name="additionalNotes" rows={3} />
          </label>
        </section>

        <div className="maali-form-footer">
          <Link className="maali-button-secondary" to="/app/surveys">
            Cancel
          </Link>
          <button className="maali-button" type="submit">
            Create draft survey
          </button>
        </div>
      </Form>
    </s-page>
  );
}
