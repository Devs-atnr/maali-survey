import type { Prisma } from "@prisma/client";

type SurveyForSnapshot = Prisma.SurveyGetPayload<{
  include: {
    customer: true;
    serviceOrder: true;
    assignments: { include: { staffUser: true } };
    checklist: true;
    observations: true;
    photos: true;
    followUp: true;
    signatures: true;
  };
}>;

// The snapshot is what the customer, the PDF and WhatsApp see, so internal
// fields (private notes, review notes) are deliberately left out.
export function buildCustomerSnapshot(survey: SurveyForSnapshot, versionNumber: number) {
  return {
    versionNumber,
    reference: survey.reference,
    publishedAt: new Date().toISOString(),
    customer: {
      name: survey.customer.name,
      email: survey.customer.email,
      phone: survey.customer.phone,
      address: survey.customer.address,
      shopifyCustomerId: survey.customer.shopifyCustomerId,
    },
    order: {
      orderNumber: survey.serviceOrder.orderNumber,
      shopifyOrderId: survey.serviceOrder.shopifyOrderId,
    },
    serviceLocation: survey.serviceLocation,
    visitDate: survey.visitDate.toISOString(),
    visitDay: survey.visitDay,
    visitStartTime: survey.visitStartTime,
    visitEndTime: survey.visitEndTime,
    technicians: survey.assignments.map((a) => a.staffUser.name),
    totalPlants: survey.totalPlants,
    replacementRequired: survey.replacementRequired,
    additionalNotes: survey.additionalNotes,
    adminComment: survey.adminComment,
    checklist: [...survey.checklist]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        name: item.name,
        status: item.status,
        customerComment: item.customerComment,
      })),
    observations: survey.observations.map((o) => ({
      plantIdentification: o.plantIdentification,
      observedCondition: o.observedCondition,
      issueDescription: o.issueDescription,
      severity: o.severity,
      replacementRequired: o.replacementRequired,
      correctiveAction: o.correctiveAction,
      additionalNotes: o.additionalNotes,
    })),
    photos: survey.photos.map((p) => ({
      category: p.category,
      caption: p.caption,
      storageKey: p.storageKey,
      contentType: p.contentType,
    })),
    followUp: survey.followUp
      ? {
          recordedActions: survey.followUp.recordedActions,
          correctiveTreatment: survey.followUp.correctiveTreatment,
          technicianRemarks: survey.followUp.technicianRemarks,
          recommendations: survey.followUp.recommendations,
          followUpRequired: survey.followUp.followUpRequired,
          nextVisitDate: survey.followUp.nextVisitDate?.toISOString() ?? null,
          followUpNotes: survey.followUp.followUpNotes,
        }
      : null,
    signatures: survey.signatures.map((s) => ({
      kind: s.kind,
      signerName: s.signerName,
      storageKey: s.pending ? null : s.storageKey,
      signedAt: s.signedAt?.toISOString() ?? null,
      pending: s.pending,
    })),
  };
}

export type CustomerSnapshot = ReturnType<typeof buildCustomerSnapshot>;
