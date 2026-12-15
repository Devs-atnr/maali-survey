import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CHECKLIST,
  canManageSurveys,
  filtersFromSearch,
  formatVisitDate,
  parseVisitDate,
  validateSurveyDraft,
  visitDayName,
} from "../app/services/survey/domain.ts";

const draft = {
  customerName: "ATNR",
  serviceLocation: "176-F, PECHS Block 2, Karachi",
  visitDate: "2026-12-12",
  technicianIds: [],
  totalPlants: 50,
  replacementRequired: false,
};

describe("survey domain", () => {
  it("keeps the five MAALI checklist tasks", () => {
    assert.deepEqual(DEFAULT_CHECKLIST, [
      "Watering",
      "Pruning",
      "Pest inspection",
      "Plant health inspection",
      "Pot and leaf cleaning",
    ]);
  });

  it("allows only admin roles to manage surveys", () => {
    assert.equal(canManageSurveys("SUPER_ADMIN"), true);
    assert.equal(canManageSurveys("ADMIN"), true);
    assert.equal(canManageSurveys("TECHNICIAN"), false);
  });

  it("names the visit day from the UTC date", () => {
    const date = parseVisitDate("2026-12-12");
    assert.ok(date);
    assert.equal(visitDayName(date), "Saturday");
    assert.equal(formatVisitDate(date), "12 December 2026");
  });

  it("rejects an incomplete survey draft", () => {
    assert.equal(
      validateSurveyDraft({ ...draft, customerName: " " }),
      "Customer name is required.",
    );
    assert.equal(
      validateSurveyDraft({ ...draft, totalPlants: 1.5 }),
      "Total plants maintained must be a whole number.",
    );
    assert.equal(validateSurveyDraft(draft), null);
  });

  it("reads list filters and ignores an unknown status", () => {
    const params = new URLSearchParams(
      "q=+PECHS+&status=DRAFT&customer=cust_1&technician=tech_1&order=%231001&from=2026-12-01&to=2026-12-31",
    );
    assert.deepEqual(filtersFromSearch(params), {
      search: "PECHS",
      status: "DRAFT",
      customerId: "cust_1",
      technicianId: "tech_1",
      orderNumber: "#1001",
      from: parseVisitDate("2026-12-01"),
      to: parseVisitDate("2026-12-31"),
    });
    assert.equal(
      filtersFromSearch(new URLSearchParams("status=PUBLISHED")).status,
      undefined,
    );
  });
});
