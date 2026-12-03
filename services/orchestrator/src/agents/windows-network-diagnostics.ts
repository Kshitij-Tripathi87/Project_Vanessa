import { runPowerShell } from "./powershell.js";

export interface NetworkSnapshot {
  adapters: Array<{ name: string; status: string; ipv4: string[]; gateway: string[]; dns: string[] }>;
}

type SnapshotRunner = (script: string, values: Record<string, string>, timeout: number) =>
  Promise<{ stdout: string; stderr: string }>;

// This fixed program only reads local adapter configuration. It makes no DNS,
// ping, HTTP, or adapter-control request and accepts no user-supplied script.
export const NETWORK_DIAGNOSTICS_SCRIPT = `
$ErrorActionPreference = 'Stop'
$items = @(Get-NetAdapter -ErrorAction Stop | Select-Object -First 8)
$result = @($items | ForEach-Object {
  $adapter = $_
  $config = Get-NetIPConfiguration -InterfaceIndex $adapter.ifIndex -ErrorAction Stop
  [pscustomobject]@{
    name = [string]$adapter.Name
    status = [string]$adapter.Status
    ipv4 = @($config.IPv4Address | ForEach-Object { [string]$_.IPAddress })
    gateway = @($config.IPv4DefaultGateway | ForEach-Object { [string]$_.NextHop })
    dns = @($config.DNSServer.ServerAddresses | Select-Object -First 4 | ForEach-Object { [string]$_ })
  }
})
[pscustomobject]@{ adapters = $result } | ConvertTo-Json -Depth 5 -Compress
`;

export async function readNetworkSnapshot(
  run: SnapshotRunner = runPowerShell,
): Promise<NetworkSnapshot> {
  const { stdout } = await run(NETWORK_DIAGNOSTICS_SCRIPT, {}, 5000);
  const parsed: unknown = JSON.parse(stdout.trim());
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as any).adapters)) {
    throw new Error("Windows did not return an adapter snapshot.");
  }
  const adapters = (parsed as any).adapters;
  if (adapters.length > 8 || !adapters.every((entry: any) =>
    entry && typeof entry.name === "string" && typeof entry.status === "string" &&
    ["ipv4", "gateway", "dns"].every((key) => Array.isArray(entry[key]) &&
      entry[key].length <= 16 && entry[key].every((value: unknown) => typeof value === "string")))) {
    throw new Error("Windows returned an invalid adapter snapshot.");
  }
  return { adapters };
}
