import prisma from "../db.server";
import { recordAudit } from "./audit.server";

const SECRET_ENV = [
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

export function validateSettings(input: {
  companyName: string;
  brandColor: string;
  whatsappTemplateName: string;
}) {
  if (!input.companyName.trim()) return "Company name is required.";
  if (!/^#[0-9a-fA-F]{6}$/.test(input.brandColor.trim())) {
    return "Brand color must be a hex color such as #247342.";
  }
  if (!/^[a-z0-9_]+$/.test(input.whatsappTemplateName.trim())) {
    return "WhatsApp template name can only use lowercase letters, numbers, and underscores.";
  }
  return null;
}

export async function updateSettings(input: {
  shopId: string;
  actorId: string;
  companyName: string;
  companyAddress: string;
  reportFooter: string;
  brandColor: string;
  whatsappTemplateName: string;
  customerPortalEnabled: boolean;
}) {
  const settings = await prisma.appSetting.update({
    where: { shopId: input.shopId },
    data: {
      companyName: input.companyName.trim(),
      companyAddress: input.companyAddress.trim(),
      reportFooter: input.reportFooter.trim(),
      brandColor: input.brandColor.trim(),
      whatsappTemplateName: input.whatsappTemplateName.trim(),
      customerPortalEnabled: input.customerPortalEnabled,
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
