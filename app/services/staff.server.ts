import prisma from "../db.server";
import { recordAudit } from "./audit.server";

export function validateTechnician(name: string, email: string) {
  if (!name.trim()) return "Technician name is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return "A valid email is required.";
  }
  return null;
}

export async function createTechnician(input: {
  shopId: string;
  actorId: string;
  name: string;
  email: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.staffUser.findUnique({
    where: { shopId_email: { shopId: input.shopId, email } },
  });
  if (existing) {
    throw new Error("A staff member with that email already exists.");
  }

  const staff = await prisma.staffUser.create({
    data: {
      shopId: input.shopId,
      name: input.name.trim(),
      email,
      role: "TECHNICIAN",
    },
  });

  await recordAudit({
    shopId: input.shopId,
    actorId: input.actorId,
    action: "technician.created",
    entityType: "StaffUser",
    entityId: staff.id,
    metadata: { email },
  });

  return staff;
}

export async function setStaffActive(input: {
  shopId: string;
  actorId: string;
  staffId: string;
  active: boolean;
}) {
  const staff = await prisma.staffUser.findFirst({
    where: { id: input.staffId, shopId: input.shopId, role: "TECHNICIAN" },
  });
  if (!staff) throw new Error("Technician not found.");
  await prisma.staffUser.update({ where: { id: staff.id }, data: { active: input.active } });
  await recordAudit({
    shopId: input.shopId,
    actorId: input.actorId,
    action: input.active ? "technician.activated" : "technician.deactivated",
    entityType: "StaffUser",
    entityId: staff.id,
  });
  return staff;
}

export async function technicianForShop(shopId: string, staffId: string) {
  const staff = await prisma.staffUser.findFirst({
    where: { id: staffId, shopId, role: "TECHNICIAN", active: true },
  });
  if (!staff) throw new Error("Active technician not found.");
  return staff;
}

export async function listStaff(shopId: string) {
  return prisma.staffUser.findMany({
    where: { shopId },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}
