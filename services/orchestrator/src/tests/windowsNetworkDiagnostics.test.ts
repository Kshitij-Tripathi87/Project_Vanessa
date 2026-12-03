import assert from "node:assert/strict";
import { test } from "node:test";
import { WindowsAgent } from "../agents/windows.agent.js";
import { NETWORK_DIAGNOSTICS_SCRIPT, readNetworkSnapshot } from "../agents/windows-network-diagnostics.js";
import { getCatalogAction, catalogAccepts } from "../agents/agentCatalog.js";

test("network diagnostics is a reviewed low-risk action with no parameters", () => {
  const action = getCatalogAction("windows", "network.diagnose");
  assert.equal(action?.risk, "low");
  assert.equal(action?.selectable, true);
  assert.equal(catalogAccepts("windows", "network.diagnose", {}), true);
  assert.equal(catalogAccepts("windows", "network.diagnose", { host: "example.org" }), false);
  assert.doesNotMatch(NETWORK_DIAGNOSTICS_SCRIPT, /Invoke-WebRequest|Resolve-DnsName|Test-Connection|Restart-NetAdapter/i);
});

test("local adapter snapshot validates PowerShell output", async () => {
  const snapshot = await readNetworkSnapshot(async () => ({ stdout: JSON.stringify({ adapters: [
    { name: "Wi-Fi", status: "Up", ipv4: ["192.0.2.2"], gateway: ["192.0.2.1"], dns: ["192.0.2.53"] },
  ] }), stderr: "" }));
  assert.equal(snapshot.adapters[0].status, "Up");
  await assert.rejects(() => readNetworkSnapshot(async () => ({ stdout: '{"adapters":[{"name":"x","status":"Up","ipv4":"bad","gateway":[],"dns":[]}]}', stderr: "" })), /invalid adapter snapshot/);
});

test("agent reports an observed local snapshot without claiming internet access", async () => {
  const agent = new WindowsAgent(undefined, undefined, undefined, undefined,
    async () => ({ adapters: [{ name: "Wi-Fi", status: "Up", ipv4: [], gateway: [], dns: [] }] }));
  const result = await agent.execute("network.diagnose", {});
  assert.equal(result.success, true);
  assert.equal(result.verification?.passed, true);
  assert.equal(result.evidence?.[0].source, "windows-network.local-snapshot");
  assert.match(result.spokenSummary, /does not establish internet connectivity/);
});

test("agent fails closed when local inspection fails", async () => {
  const agent = new WindowsAgent(undefined, undefined, undefined, undefined,
    async () => { throw new Error("Get-NetAdapter unavailable"); });
  const result = await agent.execute("network.diagnose", {});
  assert.equal(result.success, false);
  assert.equal(result.verification?.passed, false);
  assert.equal(result.evidence?.length, 0);
});
