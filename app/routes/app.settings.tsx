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
    whatsappTemplateLanguage: settings.whatsappTemplateLanguage,
    customerPortalEnabled: settings.customerPortalEnabled,
    pdfPaperSize: settings.pdfPaperSize,
    technicianCanUploadPhotos: settings.technicianCanUploadPhotos,
    technicianCanEditObservations: settings.technicianCanEditObservations,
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
    whatsappTemplateLanguage: String(form.get("whatsappTemplateLanguage") || ""),
    customerPortalEnabled: form.get("customerPortalEnabled") === "yes",
    pdfPaperSize: String(form.get("pdfPaperSize") || ""),
    technicianCanUploadPhotos: form.get("technicianCanUploadPhotos") === "yes",
    technicianCanEditObservations: form.get("technicianCanEditObservations") === "yes",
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

function YesNo({ name, value, yes, no }: { name: string; value: boolean; yes: string; no: string }) {
  return (
    <select name={name} defaultValue={value ? "yes" : "no"}>
      <option value="yes">{yes}</option>
      <option value="no">{no}</option>
    </select>
  );
}

export default function SettingsPage() {
  const settings = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Settings">
      <s-section>
        <p className="maali-lead">
          These values are stored for this shop. Integrations listed at the bottom
          stay disconnected until their credentials are configured on the server.
        </p>
        {result && "error" in result && result.error ? (
          <p className="maali-error">{result.error}</p>
        ) : null}
        {result && "saved" in result && result.saved ? (
          <p className="maali-success">Settings saved.</p>
        ) : null}
        <Form className="maali-form" method="post">
          <h2>Company and report</h2>
          <label>
            Company name
            <input name="companyName" defaultValue={settings.companyName} required />
          </label>
          <label>
            Company address
            <textarea name="companyAddress" rows={3} defaultValue={settings.companyAddress} />
          </label>
          <label>
            Report footer
            <input name="reportFooter" defaultValue={settings.reportFooter} />
          </label>
          <div className="maali-split">
            <label>
              Brand color
              <input name="brandColor" defaultValue={settings.brandColor} />
            </label>
            <label>
              PDF paper size
              <select name="pdfPaperSize" defaultValue={settings.pdfPaperSize}>
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
              </select>
            </label>
          </div>
          <h2>WhatsApp</h2>
          <div className="maali-split">
            <label>
              Approved message template name
              <input name="whatsappTemplateName" defaultValue={settings.whatsappTemplateName} />
            </label>
            <label>
              Template language code
              <input name="whatsappTemplateLanguage" defaultValue={settings.whatsappTemplateLanguage} />
            </label>
          </div>
          <h2>Technician permissions</h2>
          <div className="maali-split">
            <label>
              Upload photographs
              <YesNo name="technicianCanUploadPhotos" value={settings.technicianCanUploadPhotos} yes="Allowed" no="Admins only" />
            </label>
            <label>
              Add and edit plant observations
              <YesNo name="technicianCanEditObservations" value={settings.technicianCanEditObservations} yes="Allowed" no="Admins only" />
            </label>
          </div>
          <h2>Customer portal</h2>
          <label>
            My Service Reports in customer accounts
            <YesNo name="customerPortalEnabled" value={settings.customerPortalEnabled} yes="Enabled" no="Disabled" />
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
