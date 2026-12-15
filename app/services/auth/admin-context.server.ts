import type { Prisma, StaffRole } from "@prisma/client";
import prisma from "../../db.server";
import { authenticate } from "../../shopify.server";
import { canManageSurveys } from "../survey/domain";
import { ensureDefaultTemplate } from "../checklist/templates.server";

type AdminSession = {
  shop: string;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  userId?: bigint | number | null;
  onlineAccessInfo?: {
    associated_user?: {
      email?: string;
      first_name?: string;
      last_name?: string;
    };
  };
};

function sessionEmail(session: AdminSession) {
  return (
    session.onlineAccessInfo?.associated_user?.email ||
    session.email ||
    `owner@${session.shop}`
  ).toLowerCase();
}

function sessionName(session: AdminSession) {
  const user = session.onlineAccessInfo?.associated_user;
  const first = user?.first_name || session.firstName || "";
  const last = user?.last_name || session.lastName || "";
  const name = `${first} ${last}`.trim();
  return name || "Shop owner";
}

async function ensureShopStaff(
  tx: Prisma.TransactionClient,
  session: AdminSession,
) {
  const shop = await tx.shop.upsert({
    where: { domain: session.shop },
    create: { domain: session.shop },
    update: {},
  });

  const template = await ensureDefaultTemplate(tx, shop.id);
  const settings = await tx.appSetting.upsert({
    where: { shopId: shop.id },
    create: { shopId: shop.id, defaultTemplateId: template.id },
    update: {},
  });
  if (!settings.defaultTemplateId) {
    await tx.appSetting.update({
      where: { shopId: shop.id },
      data: { defaultTemplateId: template.id },
    });
  }

  const email = sessionEmail(session);
  const existing = await tx.staffUser.findUnique({
    where: { shopId_email: { shopId: shop.id, email } },
  });
  if (existing) return { shop, staff: existing };

  const staffCount = await tx.staffUser.count({ where: { shopId: shop.id } });
  const staff = await tx.staffUser.create({
    data: {
      shopId: shop.id,
      email,
      name: sessionName(session),
      role: staffCount === 0 ? "SUPER_ADMIN" : "ADMIN",
      shopifyUserId: session.userId ? String(session.userId) : null,
    },
  });
  return { shop, staff };
}

function isUniqueConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "P2002"
  );
}

// Shopify loads several embedded requests at once on first install, so two of
// them can race to create the same shop or staff row.
async function loadShopStaff(session: AdminSession) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction((tx) => ensureShopStaff(tx, session));
    } catch (error) {
      if (!isUniqueConflict(error) || attempt >= 3) throw error;
    }
  }
}

export async function requireAdmin(request: Request) {
  const { admin, session } = await authenticate.admin(request);
  const context = await loadShopStaff(session as AdminSession);

  if (!canManageSurveys(context.staff.role)) {
    throw new Response(
      "This account is a technician and cannot open the admin dashboard.",
      { status: 403 },
    );
  }

  return { admin, session, ...context };
}

export function assertRole(
  role: StaffRole,
  allowed: StaffRole[],
) {
  if (!allowed.includes(role)) {
    throw new Response("You do not have permission to do that.", {
      status: 403,
    });
  }
}
