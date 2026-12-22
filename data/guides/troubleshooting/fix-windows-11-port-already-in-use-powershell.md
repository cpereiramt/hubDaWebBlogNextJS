---
title: 'Fix Port Already in Use on Windows 11 with PowerShell'
date: '2026-12-22'
lang: 'en'
category: 'troubleshooting'
tags: ['windows-11', 'powershell', 'networking', 'ports', 'developer-tools']
summary: 'Find the process listening on a TCP port in Windows 11, distinguish actual port conflicts from misleading connection states, and resolve the issue safely with PowerShell.'
draft: false
---

You start a local API on port 8080 and receive an error such as *address already in use*, *EADDRINUSE*, or *failed to bind*. Restarting your editor does not help. Before changing firewall rules or killing random processes, determine **whether a program is actually listening on that local TCP port**, who owns it, and whether it belongs to another development server, Windows service, container runtime, or application you should leave running.

This guide targets **Windows 11**, using the built-in **Windows PowerShell 5.1** or **PowerShell 7** with Windows' NetTCPIP module. The examples inspect port **8080**; replace it with the port from your error. The commands are grounded in Microsoft documentation, but they have **not been executed on a Windows host during this article's preparation**. Example output and interpretation are illustrative, not captured test logs.

## 1. Understand the error before investigating

A TCP server binds to a combination of local address and local port. An application listening on `127.0.0.1:8080` is not the same endpoint as one listening on a different port. However, an existing wildcard listener on `0.0.0.0:8080` or an IPv6 wildcard listener may conflict with the address family and binding options requested by your application. The operating system, socket options and IPv4/IPv6 configuration determine which combinations can coexist. Do not assume that seeing the same port number always proves two applications are colliding.

Also distinguish a **listening TCP socket** from an established client connection. A row whose *remote* port is 8080 might simply be a browser talking to a server; it does not mean the browser owns the local server port. `TIME_WAIT` is a TCP connection state, not evidence of an active server listener. And this is a **TCP** diagnostic: a UDP service requires separate inspection.

Common scenarios include two Spring Boot instances using `server.port=8080`, Node.js development servers with the same configured port, Docker publishing a host port, a background service, or a process that did not shut down when the terminal closed. Choose a fix based on ownership rather than guessing.

### Prerequisites and safety boundary

Open PowerShell from the Start menu. You can run the **read-only** diagnosis in an ordinary session, although some process details may require administrator privileges. Do not elevate automatically just to stop an unknown service. The optional termination command below is deliberately gated behind a confirmation and should only be used for a disposable process that you own. Avoid stopping security software, system processes, company-managed services, or someone else's work.

First check your shell:

```powershell
$PSVersionTable.PSVersion
Get-Command Get-NetTCPConnection
```

The first command reports the PowerShell version; the second tells you whether the NetTCPIP command is available. Windows PowerShell 5.1 is sufficient for the commands below, and PowerShell 7 on Windows can also use the module. If the command is missing, use the built-in `netstat.exe` fallback in section 5 rather than installing a random package.

## 2. Locate the actual listener on a particular port

`Get-NetTCPConnection` exposes the local address, local port, connection state and owning process ID (PID). Its `-State Listen` filter is essential when your question is *which process has opened a server socket?*

```powershell
$port = 8080
Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, State, OwningProcess |
    Sort-Object LocalAddress
```

**Expected interpretation:** one or more rows with `State` equal to `Listen` show currently reported TCP listeners for that local port. `OwningProcess` is a PID, not a process name. No rows means that this query did not find a listening TCP socket on that port at that moment. It does **not** prove that a later bind must succeed; the listener may have exited or started between checks, the error may be UDP-related, or Windows may be reserving the port.

Read `LocalAddress` carefully:

| Local address | Typical meaning | Why it matters |
| --- | --- | --- |
| `127.0.0.1` | IPv4 loopback listener | Usually reachable only from the same machine. |
| `0.0.0.0` | IPv4 wildcard listener | Requests to bind another IPv4 address on that port may conflict. |
| `::1` | IPv6 loopback listener | Separate address family; not identical to IPv4 loopback. |
| `::` | IPv6 wildcard listener | Dual-stack settings may affect IPv4 binds too. |

A listening endpoint alone cannot identify the application. For that, resolve its PID before considering any action.

## 3. Identify which program owns the socket

Save the read-only listener objects and translate their owning PIDs into process information:

```powershell
$port = 8080
$listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen `
    -ErrorAction SilentlyContinue)

$listeners | ForEach-Object {
    $pidNumber = $_.OwningProcess
    $proc = Get-Process -Id $pidNumber -ErrorAction SilentlyContinue
    [pscustomobject]@{
        LocalAddress = $_.LocalAddress
        LocalPort    = $_.LocalPort
        PID          = $pidNumber
        ProcessName  = if ($proc) { $proc.ProcessName } else { '(unavailable)' }
    }
} | Format-Table -AutoSize
```

The example uses `$pidNumber` rather than `$PID`: PowerShell's automatic `$PID` variable represents the current shell process and should not be reassigned. A process may exit between the network query and `Get-Process`, so `(unavailable)` does not automatically indicate an access-control problem.

For a process you are permitted to inspect, use CIM to retrieve its executable path and command line. This can help distinguish two `java.exe` instances or identify a Node.js project, but it may expose tokens or credentials that a poorly configured application included in command-line arguments. **Do not paste raw command lines into public tickets or logs.**

```powershell
$processId = 12345  # Replace with the PID observed above
Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $processId" |
    Select-Object ProcessId, Name, ExecutablePath, CommandLine
```

The numeric PID above is illustrative; there is no assertion that process 12345 exists. `Get-CimInstance` returns nothing if the process disappeared. Windows permissions can also limit what you can see. Correlate the command line, executable location and service ownership with your own running applications before touching anything.

### Trace a service instead of killing its host

Some services run inside a common host process, so a PID may not tell the whole story. Windows can associate services with a process. You can inspect those mappings without changing them:

```powershell
$processId = 12345  # Replace with the observed PID
Get-CimInstance -ClassName Win32_Service -Filter "ProcessId = $processId" |
    Select-Object Name, DisplayName, State, StartMode
```

If a service owns the socket, investigate its configuration and service manager first. Do not terminate a shared service host; stopping it could disrupt unrelated services. A port appearing under a Docker or container host process also calls for container-specific inspection rather than assuming the PID is a stray development server.

## 4. Resolve the conflict without collateral damage

The safest fix is often to **stop the duplicate application normally**. Return to the terminal that launched it and use the application's shutdown mechanism, frequently `Ctrl+C` for an interactive development server. If an IDE started it, use its Stop/Terminate control. Wait for the process to exit and repeat the read-only listener query.

If both servers are intentional, change the **new application's listening port** rather than forcibly stopping the old one. For example, Spring Boot supports a configurable server port:

```properties
# application.properties for the new Spring Boot instance
server.port=8081
```

Or override it for a single launch using the application's supported command-line configuration, such as `--server.port=8081` when launching a Spring Boot executable JAR. Check that port 8081 is suitable before binding. For containerized applications, distinguish the **published host port** from the **container port**; a change in one may require updating local clients and health checks.

### Last resort: stop a known disposable process

Only after confirming the PID belongs to your own development server and saving any work, preview termination:

```powershell
$processId = 12345  # The PID verified immediately before this step
Get-Process -Id $processId -ErrorAction Stop
Stop-Process -Id $processId -WhatIf
```

`-WhatIf` shows the intended action without executing it. If inspection still shows the correct, disposable process, perform termination with an explicit confirmation prompt:

```powershell
Stop-Process -Id $processId -Confirm
```

**Do not blindly run** a pipeline that sends every process found on a port into `Stop-Process`. A PID can be reused after an application exits; obtain the latest PID and recheck its identity immediately before stopping it. If the confirmation identifies a different process, cancel. Forceful termination may discard data or interrupt dependent services. The preferred recovery is a clean application shutdown, not a mass kill.

## 5. Use netstat.exe when the PowerShell command is unavailable

The Windows-provided `netstat.exe` offers an alternative. Use it directly instead of relying on ambiguous aliases or Unix versions of the utility:

```powershell
netstat.exe -ano -p tcp
```

The options request all connections and listeners, numeric addresses and PIDs, limited to TCP. Find rows whose **Local Address** ends with the desired port and whose **State** is `LISTENING`. The text representation may differ from `Get-NetTCPConnection`, so do not equate the numeric suffix of a *Foreign Address* with the server's local port.

For a convenient text filter on port 8080:

```powershell
netstat.exe -ano -p tcp | Select-String 'LISTENING' | Select-String ':8080\s'
```

This is a quick display filter, **not** a structured parser: it may miss localized or differently formatted output, or show unwanted address matches. Validate each candidate against the full `netstat.exe` output. Map the PID using `Get-Process -Id <actual-number>` after replacing the placeholder, or inspect the Details tab in Windows Task Manager. Do not copy the angle-bracket placeholder verbatim into PowerShell; it only indicates where the real PID belongs.

If `netstat.exe` and `Get-NetTCPConnection` disagree, repeat them immediately. Processes can open and close sockets rapidly, and a snapshot taken seconds apart may legitimately differ.

## 6. No listener found, but the application still cannot bind

An empty result warrants **more diagnosis**, not instant firewall edits or disabling protections. Check the exact error message, protocol, address and time. One process might be configured for UDP while you inspected TCP. A development server might attempt IPv6 while you filtered only IPv4 semantics. The application may also be attempting to bind to an address not assigned to the machine, producing a different error.

Windows maintains excluded port ranges that are not equivalent to ordinary listening processes. You can inspect **active TCP** IPv4 and IPv6 exclusions read-only:

```powershell
netsh interface ipv4 show excludedportrange protocol=tcp
netsh interface ipv6 show excludedportrange protocol=tcp
```

For separately stored persistent exclusions, add `store=persistent` to a supported `netsh interface ipv4 show excludedportrange` command. An exclusion containing your proposed port is a reason to investigate the reservation's owner and Windows networking configuration. It is **not permission to delete the reservation**. Hyper-V, virtualization and system networking features may rely on exclusions. Choose an unreserved development port or follow your organization's support process rather than applying unverified `netsh delete` commands.

Likewise, `TIME_WAIT` and many outbound connections do not, by themselves, identify a persistent listening server. The [Microsoft TCP/IP port exhaustion troubleshooting guide](https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/tcp-ip-port-exhaustion-troubleshooting) discusses distinct problems involving large numbers of outbound connections and port usage. Investigating ephemeral-port exhaustion is a separate workflow from fixing a known 8080 listener conflict.

### Check UDP separately if your service uses UDP

`Get-NetTCPConnection` is deliberately TCP-specific. For UDP endpoints, use the corresponding Windows networking cmdlet:

```powershell
Get-NetUDPEndpoint -LocalPort 8080 -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, OwningProcess
```

UDP endpoints do not have TCP's `Listen` state. Do not mix the two protocols' diagnostic interpretations or assume they share an identical binding policy. In a mixed-protocol application, inspect both, then confirm the application configuration.

## 7. Verify the fix and avoid false positives

After stopping the intended instance or changing your application's port, inspect the **old** and **new** ports separately:

```powershell
$oldPort = 8080
$newPort = 8081

Get-NetTCPConnection -LocalPort $oldPort -State Listen -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, OwningProcess

Get-NetTCPConnection -LocalPort $newPort -State Listen -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, OwningProcess
```

When your application is expected to listen on the new port, look for its PID in the **new** port's output after starting it. If you only stopped the old process, the old listener should no longer appear; the process may take a moment to exit. A cleared port does not establish that your application works, and an open port does not establish that the correct HTTP route responds.

For an HTTP API that is designed to respond to the given path, an optional local check is:

```powershell
Test-NetConnection -ComputerName 127.0.0.1 -Port 8081
```

`TcpTestSucceeded` indicates that a TCP connection could be established at that address and port. It does **not** verify HTTP status codes, application readiness or authentication. Use the application's documented health endpoint or an HTTP client for those higher-level checks. Ensure that a successful connection belongs to your intended process, not an unrelated listener that acquired the same port.

### Troubleshooting matrix

| Observation | Likely explanation | Next safe check |
| --- | --- | --- |
| `Get-NetTCPConnection` shows PID for 8080 | TCP listener currently owns a local endpoint | Identify executable, command line or service. |
| No TCP listener, yet bind fails | Race, reserved range, wrong address family, or different protocol | Reproduce error and inspect exclusions/UDP. |
| PID changes between queries | Process exited/restarted or PID reuse | Repeat identification before any stop action. |
| `Get-Process` cannot show the name | Permissions or process already ended | Try fresh read-only lookup; request admin help if necessary. |
| Port 8081 listens but browser fails | Wrong address, endpoint, protocol or application readiness | Verify configured bind address and health route. |
| Old service returns after stopping it | Service supervisor, IDE or container restarts it | Change configuration or stop through its manager. |

## 8. Roll back changes and choose a longer-term solution

If you temporarily changed a Spring Boot application's port from 8080 to 8081, revert the `server.port` change in the configuration file and restart the intended application **only after confirming** that 8080 is available. If you edited a Docker Compose port mapping, restore the former mapping and recreate only the relevant development service through your normal Compose workflow. Avoid running broad teardown commands that delete volumes, databases or unrelated containers.

Stopping a process with `Stop-Process` is not automatically reversible: restart it using its normal launcher, IDE, or service manager if it was intentionally stopped. A failed startup after restoration may indicate that the original conflict still exists. Repeat the read-only diagnosis rather than forcing ownership of the socket.

For repeatable local development, assign distinct ports per service, document them in a development-only configuration, and use environment-specific overrides rather than changing production defaults. If you routinely run multiple Spring Boot services, check application readiness and liveness using [our Spring Boot Kubernetes probes guide](/en/tutorials/configure-spring-boot-liveness-readiness-probes-kubernetes/). For a different Windows environment problem, the [PowerShell and VS Code PATH troubleshooting guide](/en/troubleshooting/fix-windows-11-path-not-updating-powershell-vscode/) explains why command lookup can fail even when no port is occupied.

## Official references and verification scope

The following Microsoft documentation was consulted for command parameters and their semantics. The commands were reviewed against these references; **none of the Windows examples in this article were run on Windows**. Outputs are described as expectations, not empirical logs.

- [Get-NetTCPConnection — NetTCPIP module](https://learn.microsoft.com/en-us/powershell/module/nettcpip/get-nettcpconnection?view=windowsserver2025-ps): local port, connection state and process ID filtering.
- [Get-Process — PowerShell](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/get-process?view=powershell-7.5): PID-based process inspection and visibility limitations.
- [Stop-Process — PowerShell](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/stop-process?view=powershell-7.5): `-Id`, `-WhatIf`, `-Confirm` and process termination considerations.
- [Get-CimInstance — PowerShell](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance?view=powershell-7.5): retrieving CIM/WMI process and service details.
- [netstat — Windows commands](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netstat): `-a`, `-n`, `-o`, `-p` and local endpoint interpretation.
- [Microsoft TCP/IP port exhaustion troubleshooting](https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/tcp-ip-port-exhaustion-troubleshooting): why large numbers of outbound connections and TIME_WAIT require separate analysis.
- [Get-NetUDPEndpoint — NetTCPIP module](https://learn.microsoft.com/en-us/powershell/module/nettcpip/get-netudpendpoint?view=windowsserver2025-ps): the UDP-specific endpoint query.
- [netsh interface — Windows commands](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netsh-interface): the excluded-port-range display and its active/persistent stores.
- [Test-NetConnection — NetTCPIP module](https://learn.microsoft.com/en-us/powershell/module/nettcpip/test-netconnection?view=windowsserver2025-ps): verifying basic TCP connectivity.
