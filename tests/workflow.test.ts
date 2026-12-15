import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  availableActions,
  canEditSurvey,
  nextStatus,
  reviewBlockers,
} from "../app/services/survey/workflow.ts";

describe("survey workflow", () => {
  it("lets a technician move a draft through to admin review", () => {
    assert.equal(nextStatus("DRAFT", "start", "TECHNICIAN"), "IN_PROGRESS");
    assert.equal(
      nextStatus("IN_PROGRESS", "submit_for_review", "TECHNICIAN"),
      "AWAITING_ADMIN_REVIEW",
    );
  });

  it("stops technicians from approving, publishing or reopening", () => {
    assert.throws(() => nextStatus("AWAITING_ADMIN_REVIEW", "approve", "TECHNICIAN"), /admin/);
    assert.throws(() => nextStatus("APPROVED", "publish", "TECHNICIAN"), /admin/);
    assert.throws(() => nextStatus("SUBMITTED", "reopen", "TECHNICIAN"), /admin/);
    assert.deepEqual(availableActions("AWAITING_ADMIN_REVIEW", "TECHNICIAN"), []);
  });

  it("only publishes approved surveys and only reopens published ones", () => {
    assert.throws(() => nextStatus("IN_PROGRESS", "publish", "ADMIN"), /cannot/);
    assert.equal(nextStatus("APPROVED", "publish", "ADMIN"), "SUBMITTED");
    assert.throws(() => nextStatus("APPROVED", "reopen", "ADMIN"), /cannot/);
    assert.equal(nextStatus("SUBMITTED", "reopen", "SUPER_ADMIN"), "IN_PROGRESS");
  });

  it("locks published reports and in-review surveys for technicians", () => {
    assert.equal(canEditSurvey("SUBMITTED", "ADMIN"), false);
    assert.equal(canEditSurvey("AWAITING_ADMIN_REVIEW", "ADMIN"), true);
    assert.equal(canEditSurvey("AWAITING_ADMIN_REVIEW", "TECHNICIAN"), false);
    assert.equal(canEditSurvey("APPROVED", "TECHNICIAN"), false);
    assert.equal(canEditSurvey("CHANGES_REQUESTED", "TECHNICIAN"), true);
  });

  it("requires every checklist status and a technician signature before review", () => {
    const blockers = reviewBlockers({
      checklist: [
        { name: "Watering", status: "COMPLETED" },
        { name: "Pruning", status: null },
      ],
      signatures: [{ kind: "TECHNICIAN", pending: true }],
    });
    assert.equal(blockers.length, 2);
    assert.match(blockers[0], /Pruning/);
    assert.deepEqual(
      reviewBlockers({
        checklist: [{ name: "Watering", status: "NOT_APPLICABLE" }],
        signatures: [{ kind: "TECHNICIAN", pending: false }],
      }),
      [],
    );
  });
});
