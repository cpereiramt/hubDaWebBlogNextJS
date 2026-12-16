---
title: 'Fix DNS Resolution on Windows 11 with PowerShell: A Step-by-Step Diagnosis'
date: '2026-12-16'
lang: 'en'
category: 'troubleshooting'
tags: ['windows-11', 'dns', 'powershell', 'networking', 'troubleshooting']
summary: 'Find out why Windows 11 cannot resolve a hostname, distinguish cache and hosts-file issues from unreachable DNS servers, and apply reversible fixes.'
draft: false
---

A website fails to load in Windows 11 and the browser reports a DNS error. Another application may still connect, or the same site may work from your phone. Changing the DNS server immediately is tempting, but that can make a corporate VPN, internal development domain, or split-DNS configuration stop working. A better approach is to identify **which stage of name resolution fails** before changing anything.

This guide diagnoses DNS **on the Windows host itself**. It is deliberately different from [fixing DNS inside WSL 2](/en/troubleshooting/fix-wsl2-dns-resolution-windows-11/): Linux distributions may have a separate resolver path even when Windows works. The steps below target supported Windows 11 releases with Windows PowerShell 5.1 or PowerShell 7 and the built-in Windows `DnsClient` module. Run initial checks in a normal PowerShell session; use administrator rights only where a particular fix requires them. Command syntax and interpretations were checked against Microsoft documentation, but the examples were **not executed on a Windows machine** for this article.

## 1. Classify the failure before changing DNS settings

First note the exact hostname and error, the active Wi-Fi or Ethernet connection, and whether a VPN, proxy, secure-DNS browser setting or corporate endpoint tool is involved. Do not use a private internal hostname in an online DNS lookup service. On a managed computer, follow your organization's network policy rather than bypassing its resolvers.

Start with a public hostname that you expect to resolve, such as `example.com`, then test the actual affected hostname separately. The reserved example domain is useful for a repeatable public check, although its IP address must not be assumed to stay fixed.

```powershell
Resolve-DnsName -Name example.com -Type A
Resolve-DnsName -Name example.com -Type AAAA
Test-NetConnection -ComputerName example.com -Port 443
```

The first two commands query IPv4 and IPv6 DNS records. A domain can legitimately lack one record type, so an AAAA lookup with no answer does not by itself mean DNS is broken. The last command attempts a TCP connection and includes name-resolution information. A successful DNS answer followed by a failed TCP check indicates that DNS may be fine and the network, firewall, service or proxy needs further attention.

If the lookup times out, determine whether *all* names fail or only one. If the lookup returns an unexpected address, check for cache, `hosts` overrides or the network's intended split-DNS answer. If name resolution succeeds but only one browser fails, look at browser DNS-over-HTTPS settings, extensions and proxy configuration before altering Windows DNS globally.

Keep a note of outputs and timestamps, but redact internal domain names, usernames, VPN details and public-facing screenshots before sharing them. DNS answers and error wording depend on network conditions; there is no fixed successful IP address to copy from this guide.

## 2. Identify the interface and the resolver actually configured

Windows can have multiple network interfaces: Wi-Fi, Ethernet, VPNs, virtual adapters, WSL and containers. Changing the first adapter in a list is unsafe because it may not carry the affected traffic.

```powershell
Get-NetIPConfiguration
Get-DnsClientServerAddress -AddressFamily IPv4
Get-DnsClientServerAddress -AddressFamily IPv6
Get-DnsClient | Select-Object InterfaceAlias, ConnectionSpecificSuffix
```

Look for the interface with the relevant gateway, IP address and connection state. `Get-DnsClientServerAddress` shows the DNS servers configured on each interface. Addresses can be supplied automatically by DHCP, manually, or through a VPN. A corporate resolver is not necessarily publicly reachable, and changing it to a public resolver may break internal applications.

For an additional view that is useful when interpreting older instructions, run:

```powershell
ipconfig /all
```

Record the adapter name and server list before making any change. An adapter with only an IPv6 DNS server is not necessarily misconfigured. Similarly, a VPN may intentionally insert a resolver only while connected. If several interfaces have different DNS servers, investigate which one is active for the affected name instead of assuming the first result wins in all circumstances.

Microsoft documents the general client troubleshooting sequence in [Troubleshoot DNS client name resolution issues](https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/troubleshoot-dns-client-resolution-issues). Its examples explicitly cover unreachable DNS servers, incorrect `hosts` entries and long suffix search lists.

## 3. Distinguish the DNS cache and hosts file from a DNS-server query

The normal Windows name-resolution path can involve a local cache and the system `hosts` file before sending a query to a server. Two answers to the same hostname can therefore differ depending on the options used. Compare the ordinary result with a direct DNS-only query:

```powershell
Resolve-DnsName -Name example.com
Resolve-DnsName -Name example.com -DnsOnly -NoHostsFile
Get-DnsClientCache | Where-Object Entry -Like '*example.com*'
```

The first command follows normal resolution behavior. The second asks for DNS resolution while excluding the `hosts` file. `-DnsOnly` focuses the query on DNS rather than other name-resolution mechanisms; it does **not** guarantee that every possible OS or application cache is bypassed. Inspect the cache rather than interpreting any single result as proof of the server's current records.

Inspect `hosts` as a text file without changing it:

```powershell
Get-Content "$env:windir\System32\drivers\etc\hosts"
```

The default file contains comments and may have no active mappings. An uncommented entry assigning an IP address to the failing name can intentionally override DNS. Such entries are sometimes required by local development environments, test clusters or enterprise software. Do not delete them indiscriminately. If an entry looks stale, identify its owner and back up the file before making a targeted edit with the appropriate approval.

A cache entry might be outdated after a server migration, but a stale application connection can also survive a DNS-cache flush. For a targeted diagnostic, you can clear the Windows DNS client cache in an elevated PowerShell terminal:

```powershell
Clear-DnsClientCache
Resolve-DnsName -Name example.com -Type A
```

`Clear-DnsClientCache` clears the client's entire cache, not just one hostname. This may temporarily increase DNS requests and remove useful cached answers; it does not fix an unreachable resolver or a wrong authoritative record. It is reversible by allowing normal queries to repopulate the cache, not by restoring a backup. The equivalent familiar command is `ipconfig /flushdns`, but you only need one cache-clearing method.

The command's documented behavior is described in [Clear-DnsClientCache](https://learn.microsoft.com/en-us/powershell/module/dnsclient/clear-dnsclientcache?view=windowsserver2022-ps). Avoid repeating it in a loop; repeated failures after the flush mean the next diagnostic step matters more.

## 4. Test the configured DNS server without replacing it

If a lookup times out, compare the default resolution path with a DNS-only query directed at **one of the DNS server addresses you recorded**. Substitute the real address from your configuration rather than copying an arbitrary public DNS address:

```powershell
$server = '192.0.2.53'  # Documentation-only placeholder: replace with YOUR configured DNS server
Resolve-DnsName -Name example.com -Type A -Server $server -DnsOnly -NoHostsFile
```

`192.0.2.53` is from an address range reserved for documentation and is not a working resolver. The command will not provide a meaningful answer until you replace it with an approved actual server. A direct query that succeeds while the default lookup fails suggests a resolver-selection, cache, policy or local name-resolution issue; it does not definitively identify which component failed.

If the direct query times out, compare another *already configured* server if one exists. Check whether the current VPN profile is active and whether network policy permits DNS traffic to that server. Microsoft notes that firewall restrictions, unreachable DNS servers and suffix-search behavior can cause different symptoms. A timed-out DNS query does not automatically imply that the entire internet connection is down.

Use this quick decision table to interpret the evidence:

| Observation | Likely next investigation |
| --- | --- |
| DNS query answers; HTTPS TCP check fails | Firewall, proxy, service availability or routing, not primarily DNS |
| Normal lookup differs from DNS-only lookup | Client cache, `hosts`, alternative resolution mechanisms or policy |
| Direct query to an approved configured resolver times out | VPN state, resolver reachability, firewall policy or upstream server |
| Only short internal names fail | Connection-specific DNS suffixes and corporate search-list configuration |
| Only one browser fails | Browser secure DNS, proxy, extension or browser cache |
| Windows resolves names but WSL 2 does not | Use the separate WSL 2 DNS guide linked above |

## 5. Investigate suffix searches and corporate DNS carefully

An internal service might work as `service.example.internal` but not as `service`. In that case the resolver may be healthy: the short name needs a configured DNS suffix or a search-list rule. Compare the fully qualified name with the short name and inspect the connection-specific suffix shown by `Get-DnsClient` or `ipconfig /all`.

Do not append suffixes to an external hostname at random. A long search list can introduce delays, and corporate DNS namespaces can be subject to Group Policy, VPN policy or a name resolution policy table (NRPT). If your organization distributes these settings, fix the configuration at its source rather than applying a local override that will be replaced at the next sign-in.

Microsoft's [client troubleshooting documentation](https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/troubleshoot-dns-client-resolution-issues) describes the search-list behavior and how it affects resolution time. If the issue started immediately after joining a VPN, compare an approved hostname before and after the VPN change when permitted by policy. Avoid disabling security tooling as a generic DNS repair.

## 6. Apply a targeted fix with a clear rollback

The safest repair depends on the diagnosed cause. If a `hosts` entry was the problem, restore the intended mapping after backing up the file. If the cache was stale, one cache flush followed by a new query may be enough. If an approved DNS server is temporarily unreachable, troubleshoot the connection or contact the network administrator rather than replacing corporate DNS with an unrelated public provider.

For a **personal, unmanaged computer**, incorrect manually configured server addresses can be restored to the network's automatically supplied DNS settings. Record the original setting first and choose the correct interface from the earlier inventory. The following command resets DNS server configuration on the named interface to its automatic/default behavior; it changes configuration and may interrupt current connections:

```powershell
# Administrator PowerShell; confirm the interface alias before running.
Get-DnsClientServerAddress -InterfaceAlias 'Wi-Fi'
Set-DnsClientServerAddress -InterfaceAlias 'Wi-Fi' -ResetServerAddresses
Get-DnsClientServerAddress -InterfaceAlias 'Wi-Fi'
```

Run this **only** if `'Wi-Fi'` is the correct adapter and automatic DNS is actually the intended policy. The reset does not recreate a custom static DNS list. If you originally used manually assigned servers, restore the recorded addresses using the Windows network settings or your administrator's documented configuration instead. On a corporate device, do not run the reset without authorization. If DHCP supplies an unsuitable resolver, the right repair is to correct the router or DHCP configuration, not to repeatedly reset the local interface.

After the targeted repair, validate both the public hostname and the affected hostname. Check the application that originally failed, not just PowerShell:

```powershell
Resolve-DnsName -Name example.com -Type A
Test-NetConnection -ComputerName example.com -Port 443
```

If the name now resolves but the application still fails, restart only the affected application after saving work. Applications and browsers can maintain their own connections or DNS caches. Rebooting Windows should be a last diagnostic step, not a substitute for identifying the root cause.

## 7. Verification, escalation and common mistakes

Record three things: the initial symptom, the exact change performed, and the subsequent lookup or application result. A successful DNS answer is a useful signal, but not proof that HTTPS or the business application is healthy. Test the original service through its normal connection path. If you changed a DNS configuration value, verify it persists after the approved VPN or DHCP policy refresh, when relevant.

Avoid these common mistakes:

- **Changing DNS before identifying the adapter.** VPN and virtual interfaces can add competing server lists.
- **Assuming a TCP failure proves DNS failure.** A hostname may resolve correctly even when a service port is blocked.
- **Treating a DNS-only query as a definitive cache bypass.** Use several observations together and be explicit about the flags.
- **Deleting `hosts` mappings blindly.** Local developer tooling and managed environments may require them.
- **Using a public resolver to test an internal name.** That can expose names and will often fail for private namespaces.
- **Resetting a static DNS configuration without a record of its old values.** `-ResetServerAddresses` is not a general undo button.
- **Claiming the internet is repaired because one test domain resolves.** Test the affected domain, record type and application.

If the issue remains, provide your network support team with the failing hostname (redacted when appropriate), which resolver was queried, the interface, whether a VPN was active, the type of error (timeout versus wrong answer), and whether normal and DNS-only queries differed. Do not include credentials, VPN tokens, private configuration exports or a full unredacted `ipconfig /all` in public tickets.

## Alternatives and related guides

For a graphical workflow, Windows 11 network settings can display DNS configuration for the current adapter, but PowerShell is more reproducible for collecting a minimal diagnostic record. `nslookup` can also test a resolver directly, although it does not follow the entire Windows client lookup path in the same way as applications. Use it as a second perspective rather than a replacement for `Resolve-DnsName`.

If the host works and only Linux-based tooling fails, use [How to Fix WSL 2 DNS Resolution Issues on Windows 11](/en/troubleshooting/fix-wsl2-dns-resolution-windows-11/). If a Java service inside containers has startup failures rather than DNS failures, see [Docker Compose Healthchecks: Wait for PostgreSQL Before Starting Your App](/en/tutorials/docker-compose-healthchecks-postgresql-startup-order/). These articles solve different problems; neither is a universal Windows DNS fix.

## Official references and validation scope

- [Microsoft Learn — Troubleshoot DNS client name resolution issues](https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/troubleshoot-dns-client-resolution-issues): cache, hosts, unreachable resolvers, firewall rules and suffix search cases.
- [Microsoft Learn — Resolve-DnsName](https://learn.microsoft.com/en-us/powershell/module/dnsclient/resolve-dnsname?view=windowsserver2022-ps): `-Type`, `-Server`, `-DnsOnly`, `-NoHostsFile` and other query options.
- [Microsoft Learn — Clear-DnsClientCache](https://learn.microsoft.com/en-us/powershell/module/dnsclient/clear-dnsclientcache?view=windowsserver2022-ps): cache-clear scope.
- [Microsoft Learn — DnsClient cmdlets](https://learn.microsoft.com/en-us/powershell/module/dnsclient/?view=windowsserver2022-ps): client server-address and cache inspection cmdlets.
- [Microsoft Learn — Troubleshooting DNS clients](https://learn.microsoft.com/en-us/windows-server/networking/dns/troubleshoot/troubleshoot-dns-client): useful explanation of `nslookup`, DNS client behavior and suffix problems.

The PowerShell commands were reviewed against the linked Microsoft documentation, but no Windows 11 machine, corporate VPN, name server or application was available for runtime testing. The example outcomes are diagnostic interpretations, **not captured logs or executed test results**. Apply changes to a test machine or approved environment before deploying them broadly.
