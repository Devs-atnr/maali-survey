import type {
  ChecklistItemStatus,
  ObservationSeverity,
  PhotoCategory,
  Prisma,
  SignatureKind,
} from "@prisma/client";
import prisma from "../../db.server";
import { recordAudit } from "../audit.server";
import { decodePngDataUrl, readUploadedImage } from "../storage/files";
import {
  deleteObject,
  newStorageKey,
  putObject,
  signedFileUrl,
} from "../storage/storage.server";
import { parseVisitDate, visitDayName } from "./domain";
import { buildCustomerSnapshot } from "./snapshot.server";
import {
  canEditSurvey,
  isAdminRole,
  isWorkflowAction,
  nextStatus,
  reviewBlockers,
  type StaffRoleName,
} from "./workflow";

export type EditorActor = {
  id: string;
  shopId: string;
  role: StaffRoleName;
  name: string;
};

export class EditorError extends Error {}

// Validation and permission failures are shown on the page; anything else
// (database or storage outages) is logged and reported generically.
export async function runEditorAction(
  run: () => Promise<string>,
): Promise<{ message?: string; error?: string }> {
  try {
    return { message: await run() };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (error instanceof EditorError || isUserFacing(error)) {
      return { error: (error as Error).message };
    }
    console.error("Survey edit failed", error);
    return { error: "Something went wrong while saving. Please try again." };
  }
}

function isUserFacing(error: unknown) {
  return error instanceof Error && error.name === "Error" && !("code" in error);
}

export const CHECKLIST_STATUSES: ChecklistItemStatus[] = [
  "COMPLETED",
  "NOT_COMPLETED",
  "NOT_APPLICABLE",
];
export const SEVERITIES: ObservationSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const PHOTO_CATEGORIES: PhotoCategory[] = [
  "AFFECTED_PLANT",
  "BEFORE_ACTION",
  "AFTER_ACTION",
  "ADDITIONAL_INSPECTION",
];
export const SIGNATURE_KINDS: SignatureKind[] = [
  "TECHNICIAN",
  "AUTHORIZED_SIGNATORY",
  "CUSTOMER",
];

const surveyInclude = {
  customer: true,
  serviceOrder: true,
  assignments: { include: { staffUser: true } },
  checklist: { orderBy: { position: "asc" }, include: { completedBy: true } },
  observations: { orderBy: { createdAt: "asc" } },
  photos: { orderBy: { uploadedAt: "asc" } },
  followUp: true,
  signatures: true,
  versions: { orderBy: { versionNumber: "desc" } },
} satisfies Prisma.SurveyInclude;

export async function loadSurveyForActor(actor: EditorActor, surveyId: string) {
  const survey = await prisma.survey.findFirst({
    where: {
      id: surveyId,
      shopId: actor.shopId,
      ...(isAdminRole(actor.role)
        ? {}
        : { assignments: { some: { staffUserId: actor.id } } }),
    },
    include: surveyInclude,
  });
  if (!survey) throw new Response("Survey not found.", { status: 404 });
  return survey;
}

type LoadedSurvey = Awaited<ReturnType<typeof loadSurveyForActor>>;

function text(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(form: FormData, name: string) {
  return text(form, name) || null;
}

function wholeNumber(form: FormData, name: string, label: string) {
  const raw = text(form, name);
  const value = Number(raw || "0");
  if (!Number.isInteger(value) || value < 0) {
    throw new EditorError(`${label} must be a whole number.`);
  }
  return value;
}

function pick<T extends string>(value: string, allowed: readonly T[], label: string): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new EditorError(`Choose a valid ${label}.`);
  }
  return value as T;
}

export async function surveyEditorView(survey: LoadedSurvey, actor: EditorActor) {
  const settings = await prisma.appSetting.findUnique({ where: { shopId: actor.shopId } });
  const [photos, signatures] = await Promise.all([
    Promise.all(
      survey.photos.map(async (photo) => ({
        id: photo.id,
        category: photo.category,
        caption: photo.caption,
        url: await signedFileUrl(photo.storageKey),
      })),
    ),
    Promise.all(
      SIGNATURE_KINDS.map(async (kind) => {
        const signature = survey.signatures.find((s) => s.kind === kind);
        return {
          kind,
          signerName: signature?.signerName ?? null,
          signedAt: signature?.signedAt?.toISOString() ?? null,
          pending: !signature || signature.pending || !signature.storageKey,
          url:
            signature && !signature.pending && signature.storageKey
              ? await signedFileUrl(signature.storageKey)
              : null,
        };
      }),
    ),
  ]);
  const admin = isAdminRole(actor.role);

  return {
    id: survey.id,
    reference: survey.reference,
    status: survey.status,
    currentVersion: survey.currentVersion,
    canEdit: canEditSurvey(survey.status, actor.role),
    isAdmin: admin,
    canUploadPhotos: admin || (settings?.technicianCanUploadPhotos ?? true),
    canEditObservations: admin || (settings?.technicianCanEditObservations ?? true),
    customer: {
      name: survey.customer.name,
      email: survey.customer.email,
      phone: survey.customer.phone,
      address: survey.customer.address,
      shopifyCustomerId: survey.customer.shopifyCustomerId,
    },
    orderNumber: survey.serviceOrder.orderNumber,
    shopifyOrderId: survey.serviceOrder.shopifyOrderId,
    serviceLocation: survey.serviceLocation,
    visitDate: survey.visitDate.toISOString().slice(0, 10),
    visitDay: survey.visitDay,
    visitStartTime: survey.visitStartTime ?? "",
    visitEndTime: survey.visitEndTime ?? "",
    technicianIds: survey.assignments.map((a) => a.staffUserId),
    technicianNames: survey.assignments.map((a) => a.staffUser.name),
    totalPlants: survey.totalPlants,
    replacementRequired: survey.replacementRequired,
    additionalNotes: survey.additionalNotes ?? "",
    adminComment: survey.adminComment ?? "",
    reviewNote: survey.reviewNote ?? "",
    checklist: survey.checklist.map((item) => ({
      id: item.id,
      name: item.name,
      status: item.status,
      customerComment: item.customerComment ?? "",
      privateNote: item.privateNote ?? "",
      completedBy: item.completedBy?.name ?? null,
      completedAt: item.completedAt?.toISOString() ?? null,
    })),
    observations: survey.observations.map((o) => ({
      id: o.id,
      plantIdentification: o.plantIdentification,
      observedCondition: o.observedCondition,
      issueDescription: o.issueDescription ?? "",
      severity: o.severity,
      replacementRequired: o.replacementRequired,
      correctiveAction: o.correctiveAction ?? "",
      additionalNotes: o.additionalNotes ?? "",
    })),
    photos,
    followUp: {
      recordedActions: survey.followUp?.recordedActions ?? "",
      correctiveTreatment: survey.followUp?.correctiveTreatment ?? "",
      technicianRemarks: survey.followUp?.technicianRemarks ?? "",
      recommendations: survey.followUp?.recommendations ?? "",
      followUpRequired: survey.followUp?.followUpRequired ?? false,
      nextVisitDate: survey.followUp?.nextVisitDate?.toISOString().slice(0, 10) ?? "",
      followUpNotes: survey.followUp?.followUpNotes ?? "",
    },
    signatures,
    versions: survey.versions.map((v) => ({
      versionNumber: v.versionNumber,
      createdAt: v.createdAt.toISOString(),
      hasPdf: Boolean(v.pdfStorageKey),
    })),
    blockers: reviewBlockers(survey),
  };
}

export type SurveyEditorView = Awaited<ReturnType<typeof surveyEditorView>>;

async function markInProgress(survey: LoadedSurvey, actor: EditorActor) {
  if (survey.status !== "DRAFT") return;
  await prisma.survey.update({ where: { id: survey.id }, data: { status: "IN_PROGRESS" } });
  await audit(actor, survey, "survey.status_changed", { from: "DRAFT", to: "IN_PROGRESS" });
}

function audit(
  actor: EditorActor,
  survey: { id: string },
  action: string,
  metadata?: Prisma.InputJsonValue,
) {
  return recordAudit({
    shopId: actor.shopId,
    actorId: actor.id,
    action,
    entityType: "Survey",
    entityId: survey.id,
    metadata,
  });
}

function requireAdmin(actor: EditorActor) {
  if (!isAdminRole(actor.role)) throw new EditorError("Only an admin can do that.");
}

export async function applySurveyEdit(
  actor: EditorActor,
  surveyId: string,
  form: FormData,
): Promise<string> {
  const survey = await loadSurveyForActor(actor, surveyId);
  const intent = text(form, "intent");

  if (intent === "workflow") return runWorkflow(actor, survey, form);

  if (!canEditSurvey(survey.status, actor.role)) {
    throw new EditorError(
      survey.status === "SUBMITTED"
        ? "This report has been published. Reopen it to make changes."
        : "This survey is waiting for admin review and cannot be edited right now.",
    );
  }

  const message = await runEdit(actor, survey, intent, form);
  if (!isAdminRole(actor.role)) await markInProgress(survey, actor);
  return message;
}

async function runEdit(
  actor: EditorActor,
  survey: LoadedSurvey,
  intent: string,
  form: FormData,
): Promise<string> {
  const admin = isAdminRole(actor.role);
  const settings = await prisma.appSetting.findUnique({ where: { shopId: actor.shopId } });

  switch (intent) {
    case "details": {
      const data: Prisma.SurveyUpdateInput = {
        totalPlants: wholeNumber(form, "totalPlants", "Total plants maintained"),
        replacementRequired: text(form, "replacementRequired") === "yes",
        additionalNotes: optionalText(form, "additionalNotes"),
      };
      if (admin) {
        const location = text(form, "serviceLocation");
        if (!location) throw new EditorError("Service location is required.");
        const visitDate = parseVisitDate(text(form, "visitDate"));
        if (!visitDate) throw new EditorError("Visit date is required.");
        Object.assign(data, {
          serviceLocation: location,
          visitDate,
          visitDay: visitDayName(visitDate),
          visitStartTime: optionalText(form, "visitStartTime"),
          visitEndTime: optionalText(form, "visitEndTime"),
          adminComment: optionalText(form, "adminComment"),
          reviewNote: optionalText(form, "reviewNote"),
        });
      }
      await prisma.survey.update({ where: { id: survey.id }, data });
      await audit(actor, survey, "survey.details_updated");
      return "Visit details saved.";
    }

    case "technicians": {
      requireAdmin(actor);
      const ids = form.getAll("technicianIds").map(String);
      const technicians = await prisma.staffUser.findMany({
        where: { shopId: actor.shopId, id: { in: ids }, role: "TECHNICIAN", active: true },
      });
      const keep = technicians.map((t) => t.id);
      await prisma.$transaction([
        prisma.surveyAssignment.deleteMany({
          where: { surveyId: survey.id, staffUserId: { notIn: keep } },
        }),
        prisma.surveyAssignment.createMany({
          data: keep.map((staffUserId) => ({ surveyId: survey.id, staffUserId })),
          skipDuplicates: true,
        }),
      ]);
      await audit(actor, survey, "survey.technicians_updated", {
        technicians: technicians.map((t) => t.name),
      });
      return "Technician assignments saved.";
    }

    case "checklist": {
      const now = new Date();
      const updates = survey.checklist.map((item) => {
        const raw = text(form, `status_${item.id}`);
        const status = raw ? pick(raw, CHECKLIST_STATUSES, "checklist status") : null;
        const statusChanged = status !== item.status;
        return prisma.surveyChecklistItem.update({
          where: { id: item.id },
          data: {
            status,
            customerComment: optionalText(form, `comment_${item.id}`),
            privateNote: optionalText(form, `note_${item.id}`),
            ...(statusChanged
              ? status
                ? { completedById: actor.id, completedAt: now }
                : { completedById: null, completedAt: null }
              : {}),
          },
        });
      });
      await prisma.$transaction(updates);
      await audit(actor, survey, "survey.checklist_updated");
      return "Checklist saved.";
    }

    case "checklist_add": {
      requireAdmin(actor);
      const name = text(form, "name");
      if (!name) throw new EditorError("Checklist item name is required.");
      const last = survey.checklist.at(-1)?.position ?? 0;
      await prisma.surveyChecklistItem.create({
        data: { surveyId: survey.id, name, position: last + 1 },
      });
      await audit(actor, survey, "survey.checklist_item_added", { name });
      return `Added "${name}" to the checklist.`;
    }

    case "checklist_remove": {
      requireAdmin(actor);
      const item = survey.checklist.find((i) => i.id === text(form, "itemId"));
      if (!item) throw new EditorError("Checklist item not found.");
      await prisma.surveyChecklistItem.delete({ where: { id: item.id } });
      await audit(actor, survey, "survey.checklist_item_removed", { name: item.name });
      return `Removed "${item.name}" from the checklist.`;
    }

    case "checklist_move": {
      requireAdmin(actor);
      const index = survey.checklist.findIndex((i) => i.id === text(form, "itemId"));
      const offset = text(form, "direction") === "up" ? -1 : 1;
      const other = survey.checklist[index + offset];
      if (index < 0 || !other) return "Checklist order unchanged.";
      const item = survey.checklist[index];
      await prisma.$transaction([
        prisma.surveyChecklistItem.update({
          where: { id: item.id },
          data: { position: other.position },
        }),
        prisma.surveyChecklistItem.update({
          where: { id: other.id },
          data: { position: item.position },
        }),
      ]);
      return "Checklist order updated.";
    }

    case "observation_save": {
      if (!admin && !settings?.technicianCanEditObservations) {
        throw new EditorError("Technicians are not allowed to edit plant observations.");
      }
      const plantIdentification = text(form, "plantIdentification");
      const observedCondition = text(form, "observedCondition");
      if (!plantIdentification) throw new EditorError("Plant identification is required.");
      if (!observedCondition) throw new EditorError("Observed condition is required.");
      const severityRaw = text(form, "severity");
      const data = {
        plantIdentification,
        observedCondition,
        issueDescription: optionalText(form, "issueDescription"),
        severity: severityRaw ? pick(severityRaw, SEVERITIES, "severity") : null,
        replacementRequired: text(form, "replacementRequired") === "yes",
        correctiveAction: optionalText(form, "correctiveAction"),
        additionalNotes: optionalText(form, "additionalNotes"),
      };
      const id = text(form, "observationId");
      if (id) {
        if (!survey.observations.some((o) => o.id === id)) {
          throw new EditorError("Observation not found.");
        }
        await prisma.plantObservation.update({ where: { id }, data });
        await audit(actor, survey, "survey.observation_updated", { plantIdentification });
        return "Observation updated.";
      }
      await prisma.plantObservation.create({ data: { ...data, surveyId: survey.id } });
      await audit(actor, survey, "survey.observation_added", { plantIdentification });
      return "Observation added.";
    }

    case "observation_delete": {
      if (!admin && !settings?.technicianCanEditObservations) {
        throw new EditorError("Technicians are not allowed to edit plant observations.");
      }
      const observation = survey.observations.find((o) => o.id === text(form, "observationId"));
      if (!observation) throw new EditorError("Observation not found.");
      await prisma.plantObservation.delete({ where: { id: observation.id } });
      await audit(actor, survey, "survey.observation_deleted", {
        plantIdentification: observation.plantIdentification,
      });
      return "Observation deleted.";
    }

    case "photo_upload": {
      if (!admin && !settings?.technicianCanUploadPhotos) {
        throw new EditorError("Technicians are not allowed to upload photographs.");
      }
      const category = pick(text(form, "category"), PHOTO_CATEGORIES, "photo category");
      const files = form.getAll("photos").filter((f): f is File => typeof f !== "string" && f.size > 0);
      if (!files.length) throw new EditorError("Choose at least one image to upload.");
      if (files.length > 10) throw new EditorError("Upload at most 10 images at a time.");
      const images = await Promise.all(files.map(readUploadedImage));
      const caption = optionalText(form, "caption");
      for (const image of images) {
        const key = newStorageKey(
          ["shops", actor.shopId, "surveys", survey.id, "photos"],
          image.extension,
        );
        await putObject(key, image.bytes, image.contentType);
        await prisma.surveyPhoto.create({
          data: {
            surveyId: survey.id,
            category,
            caption,
            storageKey: key,
            contentType: image.contentType,
            sizeBytes: image.bytes.length,
            uploadedById: actor.id,
          },
        });
      }
      await audit(actor, survey, "survey.photos_uploaded", { count: images.length, category });
      return images.length === 1 ? "Photo uploaded." : `${images.length} photos uploaded.`;
    }

    case "photo_update": {
      const photo = survey.photos.find((p) => p.id === text(form, "photoId"));
      if (!photo) throw new EditorError("Photo not found.");
      await prisma.surveyPhoto.update({
        where: { id: photo.id },
        data: {
          caption: optionalText(form, "caption"),
          category: pick(text(form, "category"), PHOTO_CATEGORIES, "photo category"),
        },
      });
      return "Photo updated.";
    }

    case "photo_delete": {
      const photo = survey.photos.find((p) => p.id === text(form, "photoId"));
      if (!photo) throw new EditorError("Photo not found.");
      if (!admin && photo.uploadedById !== actor.id) {
        throw new EditorError("Technicians can only delete photos they uploaded.");
      }
      await prisma.surveyPhoto.delete({ where: { id: photo.id } });
      // Published versions keep pointing at their files, so only unpublished
      // uploads are removed from storage.
      if (survey.currentVersion === 0) await deleteObject(photo.storageKey);
      await audit(actor, survey, "survey.photo_deleted", { category: photo.category });
      return "Photo deleted.";
    }

    case "followup": {
      const nextVisitRaw = text(form, "nextVisitDate");
      const nextVisitDate = nextVisitRaw ? parseVisitDate(nextVisitRaw) : null;
      if (nextVisitRaw && !nextVisitDate) throw new EditorError("Next visit date is invalid.");
      const data = {
        recordedActions: optionalText(form, "recordedActions"),
        correctiveTreatment: optionalText(form, "correctiveTreatment"),
        technicianRemarks: optionalText(form, "technicianRemarks"),
        recommendations: optionalText(form, "recommendations"),
        followUpRequired: text(form, "followUpRequired") === "yes",
        nextVisitDate,
        followUpNotes: optionalText(form, "followUpNotes"),
      };
      await prisma.surveyFollowUp.upsert({
        where: { surveyId: survey.id },
        create: { ...data, surveyId: survey.id },
        update: data,
      });
      await audit(actor, survey, "survey.followup_updated");
      return "Follow-up saved.";
    }

    case "signature_save": {
      const kind = pick(text(form, "kind"), SIGNATURE_KINDS, "signature");
      if (kind === "AUTHORIZED_SIGNATORY") requireAdmin(actor);
      const signerName = text(form, "signerName");
      if (!signerName) throw new EditorError("Enter the signer's name.");
      const bytes = decodePngDataUrl(text(form, "signature"));
      const key = newStorageKey(["shops", actor.shopId, "surveys", survey.id, "signatures"], "png");
      await putObject(key, bytes, "image/png");
      const data = { signerName, storageKey: key, signedAt: new Date(), pending: false };
      await prisma.surveySignature.upsert({
        where: { surveyId_kind: { surveyId: survey.id, kind } },
        create: { ...data, surveyId: survey.id, kind },
        update: data,
      });
      await audit(actor, survey, "survey.signature_saved", { kind, signerName });
      return "Signature saved.";
    }

    case "signature_clear": {
      const kind = pick(text(form, "kind"), SIGNATURE_KINDS, "signature");
      if (kind === "AUTHORIZED_SIGNATORY") requireAdmin(actor);
      await prisma.surveySignature.updateMany({
        where: { surveyId: survey.id, kind },
        data: { pending: true, storageKey: null, signedAt: null },
      });
      await audit(actor, survey, "survey.signature_cleared", { kind });
      return "Signature cleared. It now shows as pending.";
    }

    default:
      throw new EditorError("Unknown action.");
  }
}

async function runWorkflow(actor: EditorActor, survey: LoadedSurvey, form: FormData) {
  const action = text(form, "action");
  if (!isWorkflowAction(action)) throw new EditorError("Unknown workflow action.");
  const to = nextStatus(survey.status, action, actor.role);

  if (action === "submit_for_review" || action === "approve" || action === "publish") {
    const blockers = reviewBlockers(survey);
    if (blockers.length) throw new EditorError(blockers.join(" "));
  }

  if (action === "request_changes") {
    const note = text(form, "reviewNote");
    if (!note) throw new EditorError("Explain what the technician needs to change.");
    await prisma.survey.update({ where: { id: survey.id }, data: { status: to, reviewNote: note } });
  } else if (action === "publish") {
    const versionNumber = survey.currentVersion + 1;
    await prisma.$transaction([
      prisma.surveyVersion.create({
        data: {
          surveyId: survey.id,
          versionNumber,
          snapshot: buildCustomerSnapshot(survey, versionNumber),
        },
      }),
      prisma.survey.update({
        where: { id: survey.id },
        data: { status: to, currentVersion: versionNumber, submittedAt: new Date() },
      }),
    ]);
  } else {
    await prisma.survey.update({ where: { id: survey.id }, data: { status: to } });
  }

  await audit(actor, survey, "survey.status_changed", { from: survey.status, to, action });
  return action === "publish"
    ? `Published version ${survey.currentVersion + 1}.`
    : `Survey moved to ${to.toLowerCase().replaceAll("_", " ")}.`;
}
