import type { Prisma } from "@prisma/client";
import prisma from "../../db.server";
import { recordAudit } from "../audit.server";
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

export class TemplateError extends Error {}

export async function listTemplates(shopId: string) {
  return prisma.checklistTemplate.findMany({
    where: { shopId },
    include: { items: { orderBy: { position: "asc" } } },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

async function templateForShop(shopId: string, templateId: string) {
  const template = await prisma.checklistTemplate.findFirst({
    where: { id: templateId, shopId },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!template) throw new TemplateError("Template not found.");
  return template;
}

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function applyTemplateAction(input: {
  shopId: string;
  actorId: string;
  form: FormData;
}): Promise<string> {
  const { shopId, actorId, form } = input;
  const intent = field(form, "intent");
  const log = (action: string, entityId: string, metadata?: Prisma.InputJsonValue) =>
    recordAudit({ shopId, actorId, action, entityType: "ChecklistTemplate", entityId, metadata });

  if (intent === "create") {
    const name = field(form, "name");
    if (!name) throw new TemplateError("Template name is required.");
    const copyFrom = field(form, "copyFromId");
    const source = copyFrom ? await templateForShop(shopId, copyFrom) : null;
    const template = await prisma.checklistTemplate.create({
      data: {
        shopId,
        name,
        items: {
          create: (source?.items ?? [])
            .filter((item) => item.active)
            .map((item, position) => ({ name: item.name, position })),
        },
      },
    });
    await log("template.created", template.id, { name });
    return `Created template "${name}".`;
  }

  const template = await templateForShop(shopId, field(form, "templateId"));

  switch (intent) {
    case "rename": {
      const name = field(form, "name");
      if (!name) throw new TemplateError("Template name is required.");
      await prisma.checklistTemplate.update({ where: { id: template.id }, data: { name } });
      await log("template.renamed", template.id, { name });
      return "Template renamed.";
    }
    case "set_default": {
      await prisma.$transaction([
        prisma.checklistTemplate.updateMany({ where: { shopId }, data: { isDefault: false } }),
        prisma.checklistTemplate.update({ where: { id: template.id }, data: { isDefault: true } }),
        prisma.appSetting.updateMany({ where: { shopId }, data: { defaultTemplateId: template.id } }),
      ]);
      await log("template.set_default", template.id);
      return `"${template.name}" is now the default template.`;
    }
    case "delete": {
      if (template.isDefault) {
        throw new TemplateError("Choose another default template before deleting this one.");
      }
      await prisma.checklistTemplate.delete({ where: { id: template.id } });
      await log("template.deleted", template.id, { name: template.name });
      return `Deleted template "${template.name}". Existing surveys keep their checklist.`;
    }
    case "add_item": {
      const name = field(form, "name");
      if (!name) throw new TemplateError("Item name is required.");
      const last = template.items.at(-1)?.position ?? -1;
      await prisma.checklistTemplateItem.create({
        data: { templateId: template.id, name, position: last + 1 },
      });
      await log("template.item_added", template.id, { name });
      return `Added "${name}".`;
    }
    case "rename_item":
    case "toggle_item":
    case "move_item": {
      const index = template.items.findIndex((item) => item.id === field(form, "itemId"));
      const item = template.items[index];
      if (!item) throw new TemplateError("Checklist item not found.");
      if (intent === "rename_item") {
        const name = field(form, "name");
        if (!name) throw new TemplateError("Item name is required.");
        await prisma.checklistTemplateItem.update({ where: { id: item.id }, data: { name } });
        return "Item renamed.";
      }
      if (intent === "toggle_item") {
        await prisma.checklistTemplateItem.update({
          where: { id: item.id },
          data: { active: !item.active },
        });
        await log(item.active ? "template.item_deactivated" : "template.item_activated", template.id, {
          name: item.name,
        });
        return item.active
          ? `"${item.name}" will no longer be added to new surveys.`
          : `"${item.name}" will be added to new surveys again.`;
      }
      const other = template.items[index + (field(form, "direction") === "up" ? -1 : 1)];
      if (!other) return "Order unchanged.";
      await prisma.$transaction([
        prisma.checklistTemplateItem.update({ where: { id: item.id }, data: { position: other.position } }),
        prisma.checklistTemplateItem.update({ where: { id: other.id }, data: { position: item.position } }),
      ]);
      return "Order updated.";
    }
    default:
      throw new TemplateError("Unknown action.");
  }
}
