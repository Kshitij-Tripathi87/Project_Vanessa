import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { agentRegistry } from "../agents/registry.js";
import { WindowsAgent } from "../agents/windows.agent.js";
import { orchestrator } from "../core/orchestrator.js";
import { modelRouter } from "../core/router.js";

test("read-only network request travels through planning, policy, execution and verification", async () => {
  const originalPlanner = modelRouter.callLLM;
  const originalExecute = agentRegistry.windows.execute;
  let reads = 0;
  modelRouter.callLLM = async () => { throw new Error("A simple local-network read must not call a model."); };
  const agent = new WindowsAgent(undefined, undefined, undefined, undefined, async () => {
    reads++;
    return { adapters: [{ name: "Wi-Fi", status: "Up", ipv4: ["192.0.2.2"], gateway: [], dns: [] }] };
  });
  agentRegistry.windows.execute = agent.execute.bind(agent);
  try {
    const result = await orchestrator.executeCommand({
      command: "Show my local network configuration", requestId: randomUUID(), source: "desktop",
    });
    assert.equal(reads, 1);
    assert.equal(result.status, "success");
    const task = result.plan!.tasks[0];
    assert.equal(task.action, "network.diagnose");
    assert.equal(task.executionStatus, "verified");
    assert.equal(task.verification?.verified, true);
    assert.equal(task.evidence?.[0].source, "windows-network.local-snapshot");
    assert.match(task.spokenSummary || "", /does not establish internet connectivity/);
  } finally {
    modelRouter.callLLM = originalPlanner;
    agentRegistry.windows.execute = originalExecute;
  }
});
