import prisma from "../db.server";
import { recordAudit } from "./audit.server";

const SECRET_ENV = [
  "STORAGE_DRIVER",
  "STORAGE_DIR",
  "FILE_SIGNING_SECRET",
  "TECH_SESSION_SECRET",
  "SMTP_HOST",
  "SMTP_FROM",
  "META_WHATSAPP_TOKEN",
  "META_PHONE_NUMBER_ID",
  "META_WHATSAPP_BUSINESS_ACCOUNT_ID",
  "META_GRAPH_API_VERSION",
  "META_WEBHOOK_VERIFY_TOKEN",
  "META_APP_SECRET",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "REDIS_URL",
] as const;

export function integrationStatus() {
  return SECRET_ENV.map((name) => ({
    name,
    configured: Boolean(process.env[name]),
  }));
}

export type SettingsInput = {
  companyName: string;
  companyAddress: string;
  reportFooter: string;
  brandColor: string;
  whatsappTemplateName: string;
  whatsappTemplateLanguage: string;
  customerPortalEnabled: boolean;
  pdfPaperSize: string;
  technicianCanUploadPhotos: boolean;
  technicianCanEditObservations: boolean;
};

export function validateSettings(input: SettingsInput) {
  if (!input.companyName.trim()) return "Company name is required.";
  if (!/^#[0-9a-fA-F]{6}$/.test(input.brandColor.trim())) {
    return "Brand color must be a hex color such as #247342.";
  }
  if (!/^[a-z0-9_]+$/.test(input.whatsappTemplateName.trim())) {
    return "WhatsApp template name can only use lowercase letters, numbers, and underscores.";
  }
  if (!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(input.whatsappTemplateLanguage.trim())) {
    return "WhatsApp template language must be a code such as en or en_US.";
  }
  if (input.pdfPaperSize !== "A4" && input.pdfPaperSize !== "Letter") {
    return "PDF paper size must be A4 or Letter.";
  }
  return null;
}

export async function updateSettings(input: SettingsInput & { shopId: string; actorId: string }) {
  const settings = await prisma.appSetting.update({
    where: { shopId: input.shopId },
    data: {
      companyName: input.companyName.trim(),
      companyAddress: input.companyAddress.trim(),
      reportFooter: input.reportFooter.trim(),
      brandColor: input.brandColor.trim(),
      whatsappTemplateName: input.whatsappTemplateName.trim(),
      whatsappTemplateLanguage: input.whatsappTemplateLanguage.trim(),
      customerPortalEnabled: input.customerPortalEnabled,
      pdfPaperSize: input.pdfPaperSize,
      technicianCanUploadPhotos: input.technicianCanUploadPhotos,
      technicianCanEditObservations: input.technicianCanEditObservations,
    },
  });

  await recordAudit({
    shopId: input.shopId,
    actorId: input.actorId,
    action: "settings.updated",
    entityType: "AppSetting",
    entityId: settings.id,
  });

  return settings;
}
