import type { Prisma, SurveyStatus } from "@prisma/client";
import prisma from "../../db.server";
import {
  parseVisitDate,
  visitDayName,
  validateSurveyDraft,
  type SurveyDraftInput,
  type SurveyListFilters,
} from "./domain";

export type { SurveyListFilters };

export type { SurveyDraftInput };

async function findOrCreateCustomer(
  tx: Prisma.TransactionClient,
  shopId: string,
  draft: SurveyDraftInput,
) {
  const name = draft.customerName.trim();
  const contact = {
    name,
    ...(draft.email ? { email: draft.email } : {}),
    ...(draft.phone ? { phone: draft.phone } : {}),
    ...(draft.address ? { address: draft.address } : {}),
  };

  if (draft.shopifyCustomerId) {
    return tx.customer.upsert({
      where: {
        shopId_shopifyCustomerId: {
          shopId,
          shopifyCustomerId: draft.shopifyCustomerId,
        },
      },
      create: {
        shopId,
        shopifyCustomerId: draft.shopifyCustomerId,
        name,
        email: draft.email,
        phone: draft.phone,
        address: draft.address,
      },
      update: contact,
    });
  }

  const existing = await tx.customer.findFirst({
    where: {
      shopId,
      shopifyCustomerId: null,
      name: { equals: name, mode: "insensitive" },
    },
  });
  if (existing) {
    return tx.customer.update({ where: { id: existing.id }, data: contact });
  }

  return tx.customer.create({
    data: {
      shopId,
      name,
      email: draft.email,
      phone: draft.phone,
      address: draft.address,
    },
  });
}

async function findOrCreateOrder(
  tx: Prisma.TransactionClient,
  shopId: string,
  customerId: string,
  draft: SurveyDraftInput,
) {
  const orderNumber = draft.orderNumber?.trim() || null;
  if (draft.shopifyOrderId) {
    return tx.serviceOrder.upsert({
      where: {
        shopId_shopifyOrderId: {
          shopId,
          shopifyOrderId: draft.shopifyOrderId,
        },
      },
      create: {
        shopId,
        customerId,
        shopifyOrderId: draft.shopifyOrderId,
        orderNumber,
      },
      update: { orderNumber },
    });
  }

  if (orderNumber) {
    const existing = await tx.serviceOrder.findFirst({
      where: { shopId, orderNumber },
    });
    if (existing) return existing;
  }

  return tx.serviceOrder.create({
    data: { shopId, customerId, orderNumber },
  });
}

export async function createSurvey(input: {
  shopId: string;
  actorId: string;
  draft: SurveyDraftInput;
}) {
  const error = validateSurveyDraft(input.draft);
  if (error) throw new Error(error);
  const visitDate = parseVisitDate(input.draft.visitDate);
  if (!visitDate) throw new Error("Visit date is required.");

  return prisma.$transaction(async (tx) => {
    const shop = await tx.shop.update({
      where: { id: input.shopId },
      data: { surveySequence: { increment: 1 } },
    });
    const year = visitDate.getUTCFullYear();
    const reference = `MAALI-${year}-${String(shop.surveySequence).padStart(4, "0")}`;

    const customer = await findOrCreateCustomer(tx, input.shopId, input.draft);
    const order = await findOrCreateOrder(
      tx,
      input.shopId,
      customer.id,
      input.draft,
    );

    const items = { items: { where: { active: true }, orderBy: { position: "asc" } } } as const;
    const chosen = input.draft.templateId
      ? await tx.checklistTemplate.findFirst({
          where: { shopId: input.shopId, id: input.draft.templateId },
          include: items,
        })
      : null;
    const template =
      chosen ??
      (await tx.checklistTemplate.findFirst({
        where: { shopId: input.shopId, isDefault: true },
        include: items,
      }));

    const technicians = await tx.staffUser.findMany({
      where: {
        shopId: input.shopId,
        id: { in: input.draft.technicianIds },
        active: true,
      },
    });

    const survey = await tx.survey.create({
      data: {
        shopId: input.shopId,
        customerId: customer.id,
        serviceOrderId: order.id,
        reference,
        status: "DRAFT",
        serviceLocation: input.draft.serviceLocation.trim(),
        visitDate,
        visitDay: visitDayName(visitDate),
        visitStartTime: input.draft.visitStartTime || null,
        visitEndTime: input.draft.visitEndTime || null,
        totalPlants: input.draft.totalPlants,
        replacementRequired: input.draft.replacementRequired,
        additionalNotes: input.draft.additionalNotes?.trim() || null,
        assignments: {
          create: technicians.map((technician) => ({
            staffUserId: technician.id,
          })),
        },
        checklist: {
          create: (template?.items ?? []).map((item) => ({
            name: item.name,
            position: item.position,
          })),
        },
      },
    });

    await tx.auditLog.create({
      data: {
        shopId: input.shopId,
        actorId: input.actorId,
        action: "survey.created",
        entityType: "Survey",
        entityId: survey.id,
        metadata: { reference },
      },
    });

    return survey;
  });
}

export function surveyWhere(
  shopId: string,
  filters: SurveyListFilters,
): Prisma.SurveyWhereInput {
  return {
    shopId,
    status: filters.status as SurveyStatus | undefined,
    customerId: filters.customerId || undefined,
    serviceOrder: filters.orderNumber
      ? { orderNumber: { contains: filters.orderNumber, mode: "insensitive" } }
      : undefined,
    assignments: filters.technicianId
      ? { some: { staffUserId: filters.technicianId } }
      : undefined,
    visitDate:
      filters.from || filters.to
        ? { gte: filters.from, lte: filters.to }
        : undefined,
    OR: filters.search
      ? [
          { reference: { contains: filters.search, mode: "insensitive" } },
          { serviceLocation: { contains: filters.search, mode: "insensitive" } },
          { customer: { name: { contains: filters.search, mode: "insensitive" } } },
          { customer: { email: { contains: filters.search, mode: "insensitive" } } },
          { customer: { phone: { contains: filters.search } } },
          { serviceOrder: { orderNumber: { contains: filters.search, mode: "insensitive" } } },
        ]
      : undefined,
  };
}

export async function listFilterOptions(shopId: string) {
  const [customers, technicians] = await Promise.all([
    prisma.customer.findMany({
      where: { shopId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.staffUser.findMany({
      where: { shopId, role: "TECHNICIAN", active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return { customers, technicians };
}

export async function listSurveys(shopId: string, filters: SurveyListFilters) {
  return prisma.survey.findMany({
    where: surveyWhere(shopId, filters),
    include: {
      customer: true,
      serviceOrder: true,
      assignments: { include: { staffUser: true } },
    },
    orderBy: [{ visitDate: "desc" }, { createdAt: "desc" }],
  });
}

export async function dashboardCounts(
  shopId: string,
  filters: SurveyListFilters = {},
) {
  const where = surveyWhere(shopId, filters);
  const grouped = await prisma.survey.groupBy({
    by: ["status"],
    where,
    _count: { _all: true },
  });
  const counts = Object.fromEntries(
    grouped.map((row) => [row.status, row._count._all]),
  ) as Partial<Record<SurveyStatus, number>>;
  const total = grouped.reduce((sum, row) => sum + row._count._all, 0);
  const [whatsappSent, whatsappFailed, recent] = await Promise.all([
    prisma.whatsAppNotification.count({
      where: {
        survey: where,
        status: { in: ["SENT", "DELIVERED", "READ"] },
      },
    }),
    prisma.whatsAppNotification.count({
      where: { survey: where, status: "FAILED" },
    }),
    prisma.auditLog.findMany({
      where: { shopId },
      include: { actor: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  return { counts, total, whatsappSent, whatsappFailed, recent };
}

export async function getSurveyForShop(shopId: string, surveyId: string) {
  return prisma.survey.findFirst({
    where: { id: surveyId, shopId },
    include: {
      customer: true,
      serviceOrder: true,
      assignments: { include: { staffUser: true } },
      checklist: { orderBy: { position: "asc" } },
      observations: true,
      photos: true,
      followUp: true,
      signatures: true,
    },
  });
}
