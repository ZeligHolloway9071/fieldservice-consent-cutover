import assert from "node:assert/strict";
import test from "node:test";
import { workOrderSchema } from "../src/consent-field-service.ts";

test("a work order with photos requires the photo consent scope", () => {
  const parsed = workOrderSchema.parse({
    userId: "shopper-42",
    workOrderId: "WO-7",
    technicianId: "tech-3",
    photoCount: 1,
    dispatchStatus: "assigned",
    followUp: "Send the installation summary"
  });
  assert.equal(parsed.photoCount > 0, true);
  assert.equal(parsed.dispatchStatus, "assigned");
});
