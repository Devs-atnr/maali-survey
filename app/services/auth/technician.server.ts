import { createHash, randomBytes } from "node:crypto";
import { createCookieSessionStorage, redirect } from "react-router";
import prisma from "../../db.server";
import { recordAudit } from "../audit.server";
import { emailConfigured, sendEmail } from "../email.server";
import type { EditorActor } from "../survey/editor.server";

export const EMAIL_LINK_MINUTES = 30;
export const ADMIN_LINK_HOURS = 24;
const MAX_LINKS_PER_HOUR = 5;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function appUrl() {
  return (process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "");
}

const sessionStorage = createCookieSessionStorage<{ staffId: string }>({
  cookie: {
    name: "maali_tech",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
    secrets: [process.env.TECH_SESSION_SECRET || process.env.SHOPIFY_API_SECRET || "development-only"],
  },
});

export async function createLoginLink(staffUserId: string, ttlMinutes: number) {
  const recent = await prisma.staffLoginToken.count({
    where: { staffUserId, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_LINKS_PER_HOUR) {
    throw new Error("Too many login links were requested. Try again in an hour.");
  }
  const token = randomBytes(32).toString("base64url");
  await prisma.staffLoginToken.create({
    data: {
      staffUserId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
    },
  });
  return `${appUrl()}/tech/verify?token=${token}`;
}

// Always reports success so the form cannot be used to discover which emails
// belong to technicians.
export async function requestEmailLogin(email: string) {
  if (!emailConfigured()) return { emailEnabled: false };
  const technicians = await prisma.staffUser.findMany({
    where: { email: email.trim().toLowerCase(), role: "TECHNICIAN", active: true },
    include: { shop: { include: { settings: true } } },
  });
  for (const technician of technicians) {
    try {
      const link = await createLoginLink(technician.id, EMAIL_LINK_MINUTES);
      const company = technician.shop.settings?.companyName || "MAALI";
      await sendEmail({
        to: technician.email,
        subject: `Your ${company} technician login link`,
        text: `Hello ${technician.name},\n\nOpen this link to sign in to the ${company} technician portal. It works once and expires in ${EMAIL_LINK_MINUTES} minutes.\n\n${link}\n\nIf you did not request this, you can ignore this email.`,
      });
      await recordAudit({
        shopId: technician.shopId,
        actorId: technician.id,
        action: "technician.login_link_emailed",
        entityType: "StaffUser",
        entityId: technician.id,
      });
    } catch (error) {
      console.error("Technician login email failed", error);
    }
  }
  return { emailEnabled: true };
}

export async function consumeLoginToken(token: string) {
  const record = await prisma.staffLoginToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { staffUser: true },
  });
  if (!record || record.usedAt || record.expiresAt < new Date()) return null;
  if (!record.staffUser.active || record.staffUser.role !== "TECHNICIAN") return null;
  const claimed = await prisma.staffLoginToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) return null;
  await recordAudit({
    shopId: record.staffUser.shopId,
    actorId: record.staffUser.id,
    action: "technician.signed_in",
    entityType: "StaffUser",
    entityId: record.staffUser.id,
  });
  return record.staffUser;
}

export async function signInResponse(request: Request, staffId: string) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  session.set("staffId", staffId);
  return redirect("/tech", {
    headers: { "Set-Cookie": await sessionStorage.commitSession(session) },
  });
}

export async function signOutResponse(request: Request) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  return redirect("/tech/login", {
    headers: { "Set-Cookie": await sessionStorage.destroySession(session) },
  });
}

export async function currentTechnician(request: Request) {
  const session = await sessionStorage.getSession(request.headers.get("Cookie"));
  const staffId = session.get("staffId");
  if (!staffId) return null;
  const staff = await prisma.staffUser.findUnique({
    where: { id: staffId },
    include: { shop: { include: { settings: true } } },
  });
  if (!staff || !staff.active || staff.role !== "TECHNICIAN") return null;
  return staff;
}

export async function requireTechnician(request: Request) {
  const staff = await currentTechnician(request);
  if (!staff) throw redirect("/tech/login");
  const actor: EditorActor = {
    id: staff.id,
    shopId: staff.shopId,
    role: staff.role,
    name: staff.name,
  };
  return { staff, actor };
}
