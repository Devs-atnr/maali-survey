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

export async function listStaff(shopId: string) {
  return prisma.staffUser.findMany({
    where: { shopId },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}
