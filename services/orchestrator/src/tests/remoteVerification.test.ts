import assert from "node:assert/strict";
import { test } from "node:test";
import { describeRemoteVerification, remoteCompletionSummary } from "../core/remoteVerification.js";

test("unregistered tools never claim verification", () => {
  assert.equal(describeRemoteVerification(undefined, true).status, "not_available");
});

test("new tools default to partial until they declare an observed postcondition", () => {
  const result = describeRemoteVerification({}, true);
  assert.equal(result.status, "partial");
  assert.match(result.summary, /not been independently verified/);
});

test("explicitly observed postcondition qualifies as verified", () => {
  assert.equal(describeRemoteVerification({ verifiedPostcondition: true }, true).status, "verified");
});

test("noVerifyReason overrides a contradictory observed declaration", () => {
  const result = describeRemoteVerification({
    verifiedPostcondition: true,
    noVerifyReason: "Windows accepted the launch only.",
  }, true);
  assert.deepEqual(result, { status: "partial", summary: "Windows accepted the launch only." });
});

test("a failed task never becomes verified even with observed metadata", () => {
  assert.equal(describeRemoteVerification({ verifiedPostcondition: true }, false).status, "failed");
});

test("partial summary explains lack of verification; verified summary names observation", () => {
  const partial = remoteCompletionSummary("open_url", describeRemoteVerification({}, true));
  const verified = remoteCompletionSummary("set_volume", describeRemoteVerification({ verifiedPostcondition: true }, true));
  assert.match(partial, /not independently verified/);
  assert.match(verified, /verified observation/);
});

test("verification descriptions fit Protocol v2 and capability names are sanitized", () => {
  const result = describeRemoteVerification({ noVerifyReason: "x".repeat(500) }, true);
  assert.equal(result.summary.length, 300);
  const summary = remoteCompletionSummary('a"\ncall', result);
  assert.equal(summary.includes("\n"), false);
  assert.equal(summary.includes('a"\n'), false);
});
