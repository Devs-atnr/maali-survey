import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  integrationStatus,
  updateSettings,
  validateSettings,
} from "../services/settings.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const settings = await prisma.appSetting.findUnique({
    where: { shopId: shop.id },
  });
  if (!settings) {
    throw new Response("Shop settings were not created.", { status: 500 });
  }

  return {
    companyName: settings.companyName,
    companyAddress: settings.companyAddress,
    reportFooter: settings.reportFooter,
    brandColor: settings.brandColor,
    whatsappTemplateName: settings.whatsappTemplateName,
    customerPortalEnabled: settings.customerPortalEnabled,
    integrations: integrationStatus(),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, staff } = await requireAdmin(request);
  const form = await request.formData();
  const input = {
    companyName: String(form.get("companyName") || ""),
    companyAddress: String(form.get("companyAddress") || ""),
    reportFooter: String(form.get("reportFooter") || ""),
    brandColor: String(form.get("brandColor") || ""),
    whatsappTemplateName: String(form.get("whatsappTemplateName") || ""),
    customerPortalEnabled: form.get("customerPortalEnabled") === "yes",
  };
  const validation = validateSettings(input);
  if (validation) return { error: validation };

  await updateSettings({
    shopId: shop.id,
    actorId: staff.id,
    ...input,
  });
  return { error: null, saved: true };
};

export default function SettingsPage() {
  const settings = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Settings">
      <s-section>
        <p className="maali-lead">
          These values are stored for this shop. WhatsApp, PDF, and file storage
          stay disconnected until their credentials are configured and those
          features are built.
        </p>
        {result && "error" in result && result.error ? (
          <p className="maali-error">{result.error}</p>
        ) : null}
        {result && "saved" in result && result.saved ? (
          <p className="maali-note">Settings saved.</p>
        ) : null}
        <Form className="maali-form" method="post">
          <label>
            Company name
            <input name="companyName" defaultValue={settings.companyName} required />
          </label>
          <label>
            Company address
            <textarea
              name="companyAddress"
              rows={3}
              defaultValue={settings.companyAddress}
            />
          </label>
          <label>
            Report footer
            <input name="reportFooter" defaultValue={settings.reportFooter} />
          </label>
          <label>
            Brand color
            <input name="brandColor" defaultValue={settings.brandColor} />
          </label>
          <label>
            WhatsApp message template name
            <input
              name="whatsappTemplateName"
              defaultValue={settings.whatsappTemplateName}
            />
          </label>
          <label>
            Customer portal
            <select
              name="customerPortalEnabled"
              defaultValue={settings.customerPortalEnabled ? "yes" : "no"}
            >
              <option value="yes">Enabled when the extension is installed</option>
              <option value="no">Disabled</option>
            </select>
          </label>
          <button className="maali-button" type="submit">
            Save settings
          </button>
        </Form>
        <div className="maali-section">
          <h2>External configuration</h2>
          <p className="maali-note">
            This list only shows whether a variable is present. Secret values
            are not displayed.
          </p>
          <ul>
            {settings.integrations.map((item) => (
              <li key={item.name}>
                {item.name}: {item.configured ? "set" : "missing"}
              </li>
            ))}
          </ul>
        </div>
      </s-section>
    </s-page>
  );
}
