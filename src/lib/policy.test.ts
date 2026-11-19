import assert from "node:assert/strict";
import test from "node:test";
import { evaluateSendPolicy } from "./policy.ts";

const safeInput = {
  suppressed: false,
  budgetRemainingUsd: 20,
  estimatedCostUsd: 0.04,
  approvedSender: true,
  approvedClaimCount: 1,
  jurisdictionReady: true,
  emergencyStop: false,
};

test("allows an eligible action", () => {
  assert.equal(evaluateSendPolicy(safeInput).outcome, "allow");
});

test("denies a suppressed recipient", () => {
  const result = evaluateSendPolicy({ ...safeInput, suppressed: true });
  assert.equal(result.outcome, "deny");
  assert.match(result.reasons[0], /suppression/);
});

test("denies a budget overrun", () => {
  const result = evaluateSendPolicy({
    ...safeInput,
    budgetRemainingUsd: 0.01,
  });
  assert.equal(result.outcome, "deny");
});

test("requires review for an unapproved sender", () => {
  const result = evaluateSendPolicy({ ...safeInput, approvedSender: false });
  assert.equal(result.outcome, "require_approval");
});
