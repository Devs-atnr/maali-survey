import type { Prisma } from "@prisma/client";
import { DEFAULT_CHECKLIST } from "../survey/domain";

type Transaction = Prisma.TransactionClient;

export async function ensureDefaultTemplate(tx: Transaction, shopId: string) {
  const existing = await tx.checklistTemplate.findFirst({
    where: { shopId, isDefault: true },
  });
  if (existing) return existing;

  return tx.checklistTemplate.create({
    data: {
      shopId,
      name: "MAALI maintenance visit",
      isDefault: true,
      items: {
        create: DEFAULT_CHECKLIST.map((name, position) => ({
          name,
          position,
        })),
      },
    },
  });
}
