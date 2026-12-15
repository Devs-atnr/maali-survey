import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import type { ReactNode } from "react";
import { Form, useActionData, useLoaderData } from "react-router";
import { Badge, Banner } from "../components/ui";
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

function SettingsGroup({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="maali-card maali-settings-group">
      <div>
        <h2>{title}</h2>
        <p className="maali-note">{description}</p>
      </div>
      <div className="maali-form">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const settings = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Settings">
      <div className="maali-stack">
        {result && "error" in result && result.error ? <Banner tone="error">{result.error}</Banner> : null}
        {result && "saved" in result && result.saved ? <Banner tone="success">Settings saved.</Banner> : null}
        <Form className="maali-stack" method="post">
          <SettingsGroup title="Company and report" description="Shown on every customer report and PDF.">
            <div className="maali-split">
              <label>
                Company name
                <input name="companyName" defaultValue={settings.companyName} required />
              </label>
              <label>
                Report footer
                <input name="reportFooter" defaultValue={settings.reportFooter} />
              </label>
            </div>
            <label>
              Company address
              <textarea name="companyAddress" rows={3} defaultValue={settings.companyAddress} />
            </label>
            <div className="maali-split">
              <label>
                Brand colour
                <span className="maali-inline-form">
                  <span
                    className="maali-swatch"
                    style={{ background: /^#[0-9a-f]{3,8}$/i.test(settings.brandColor) ? settings.brandColor : "transparent" }}
                    aria-hidden="true"
                  />
                  <input name="brandColor" defaultValue={settings.brandColor} style={{ flex: 1 }} />
                </span>
              </label>
              <label>
                PDF paper size
                <select name="pdfPaperSize" defaultValue={settings.pdfPaperSize}>
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>
              </label>
            </div>
          </SettingsGroup>

          <SettingsGroup title="WhatsApp" description="Use the exact name and language of a template approved in Meta.">
            <div className="maali-split">
              <label>
                Approved message template name
                <input name="whatsappTemplateName" defaultValue={settings.whatsappTemplateName} />
              </label>
              <label>
                Template language code
                <input name="whatsappTemplateLanguage" defaultValue={settings.whatsappTemplateLanguage} placeholder="en" />
              </label>
            </div>
          </SettingsGroup>

          <SettingsGroup title="Technician permissions" description="What technicians may do in the mobile portal.">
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
          </SettingsGroup>

          <SettingsGroup title="Customer portal" description="Published reports in Shopify customer accounts.">
            <label>
              My Service Reports
              <YesNo name="customerPortalEnabled" value={settings.customerPortalEnabled} yes="Enabled" no="Disabled" />
            </label>
          </SettingsGroup>

          <div className="maali-form-footer">
            <button className="maali-button" type="submit">
              Save settings
            </button>
          </div>
        </Form>

        <section className="maali-card maali-card-flush">
          <header>
            <div>
              <h2>Server integrations</h2>
              <p className="maali-note">Shows only whether each variable is present. Secrets are never displayed.</p>
            </div>
          </header>
          <ul className="maali-integrations">
            {settings.integrations.map((item) => (
              <li key={item.name}>
                <code>{item.name}</code>
                <Badge tone={item.configured ? "green" : "gray"}>{item.configured ? "Configured" : "Missing"}</Badge>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </s-page>
  );
}
