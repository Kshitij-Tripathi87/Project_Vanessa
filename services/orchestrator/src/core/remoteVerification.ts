/** Outcome wording for phone-facing results. Never infer effect verification from a tool returning success. */
export type RemoteVerificationReport = {
  status: "verified" | "partial" | "not_available" | "failed";
  summary: string;
};

export type RemoteVerificationPolicy = {
  /** Set only when a registered handler observes the intended postcondition or reads real state. */
  verifiedPostcondition?: true;
  /** Describes why an acknowledged action is not fully verified. Takes precedence over verifiedPostcondition. */
  noVerifyReason?: string;
};

export function describeRemoteVerification(
  policy: RemoteVerificationPolicy | undefined,
  succeeded: boolean,
): RemoteVerificationReport {
  if (!succeeded) {
    return { status: "failed", summary: "The task ended without a verified successful result." };
  }
  if (!policy) {
    return { status: "not_available", summary: "The PC cannot establish a verification policy for this capability." };
  }
  const reason = policy.noVerifyReason?.trim();
  if (reason) return { status: "partial", summary: reason.slice(0, 300) };
  if (policy.verifiedPostcondition === true) {
    return { status: "verified", summary: "The PC checked the recorded observation against its registered verification rule." };
  }
  return {
    status: "partial",
    summary: "The operation was accepted, but its intended effect has not been independently verified.",
  };
}

export function remoteCompletionSummary(capability: string, verification: RemoteVerificationReport): string {
  const safeCapability = capability.replace(/[^a-z0-9_]/gi, "").slice(0, 64) || "task";
  if (verification.status === "verified") {
    return `"${safeCapability}" completed with a verified observation.`;
  }
  return `"${safeCapability}" completed, but the intended effect is not independently verified.`;
}
