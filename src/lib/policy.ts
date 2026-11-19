export type SendPolicyInput = {
  suppressed: boolean;
  budgetRemainingUsd: number;
  estimatedCostUsd: number;
  approvedSender: boolean;
  approvedClaimCount: number;
  jurisdictionReady: boolean;
  emergencyStop: boolean;
};

export type PolicyDecision =
  | { outcome: "allow"; reasons: string[] }
  | { outcome: "deny"; reasons: string[] }
  | { outcome: "require_approval"; reasons: string[] };

export function evaluateSendPolicy(input: SendPolicyInput): PolicyDecision {
  const hardDenials: string[] = [];

  if (input.emergencyStop) hardDenials.push("Organization emergency stop is active.");
  if (input.suppressed) hardDenials.push("Recipient appears on a suppression list.");
  if (!input.jurisdictionReady) hardDenials.push("Recipient jurisdiction is not approved.");
  if (input.estimatedCostUsd > input.budgetRemainingUsd) {
    hardDenials.push("The action would exceed the remaining budget.");
  }

  if (hardDenials.length > 0) return { outcome: "deny", reasons: hardDenials };

  const approvals: string[] = [];
  if (!input.approvedSender) approvals.push("Sender identity has not been approved.");
  if (input.approvedClaimCount === 0) approvals.push("Message has no approved supporting claim.");

  if (approvals.length > 0) return { outcome: "require_approval", reasons: approvals };

  return { outcome: "allow", reasons: ["All send-time controls passed."] };
}
