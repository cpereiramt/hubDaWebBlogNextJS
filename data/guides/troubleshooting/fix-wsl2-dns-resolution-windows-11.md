---
title: 'How to Fix WSL 2 DNS Resolution Issues on Windows 11'
date: '2026-11-30'
lang: 'en'
category: 'troubleshooting'
tags: ['windows', 'wsl', 'linux', 'dns', 'networking']
summary: 'Diagnose WSL 2 name resolution failures, restore managed DNS, and troubleshoot VPN compatibility without disabling security controls.'
draft: false
---

A Windows browser can reach a website while Ubuntu in WSL 2 reports a temporary failure in name resolution. This is frustrating when Git, package installation, Maven or a development container depends on the same network. Resist the temptation to replace every resolver with a public DNS server. That can hide the underlying problem and break access to private repositories.

This guide separates DNS failures from routing, proxy and application failures. It targets Windows 11 22H2 or later with a current, supported WSL release and a Debian or Ubuntu guest. The diagnostic approach also applies to other Linux distributions, although the tools and resolver configuration may differ. The Windows and WSL procedures were reviewed against documentation, not executed on a Windows test machine.

## 1. Establish the scope before changing anything

Save work in all Linux distributions, including background jobs and containers. You need a normal Windows PowerShell session and a Linux terminal. Administrative access inside Linux is needed for configuration edits and protected backups. On an employer-managed computer, obtain approval before changing networking settings or updating software.

In PowerShell, run:

```powershell
wsl --version
wsl --status
wsl --list --verbose
```

The distribution you intend to troubleshoot must show version 2 in the final command. If the first command is not recognized, record the status and Windows build before checking whether an approved WSL update is available. Use the actual distribution name shown by the list command whenever selecting a guest.

Check the Windows resolver and HTTPS connection with the same public hostname:

```powershell
Resolve-DnsName example.com
Test-NetConnection example.com -Port 443
```

Look for a returned address and a successful TCP test. A failed TCP test alone does not prove a DNS problem. If Windows itself cannot resolve the name, resolve the host network problem first rather than editing Linux settings.

Inside the affected Linux distribution, run:

```bash
getent ahosts example.com
ip route
ls -l /etc/resolv.conf
cat /etc/resolv.conf
curl -I --connect-timeout 8 --max-time 15 https://example.com
```

These commands inspect the system without modifying it. The curl command requires curl to be installed; skip it if unavailable and do not attempt to install packages over a broken network just to perform this test.

The resolver file may contain a virtual address rather than the address of your physical router. That is not by itself evidence of a broken configuration. A successful getent result is more useful than guessing what the resolver address should be.

If you use a VPN, repeat the tests in the network state in which the failure occurs. Also test an approved internal hostname using the same commands with that hostname substituted. Do not send internal names to external DNS services.

## 2. Decide whether DNS is actually failing

A useful distinction is between name lookup and the ability to communicate with an address. Obtain a public IPv4 address for example.com from the successful Windows DNS check. In the Linux shell, substitute that address for ADDRESS in the following command:

```bash
curl -I --connect-timeout 8 --max-time 15 \
  --resolve example.com:443:ADDRESS https://example.com
```

This is a temporary curl override, not a persistent DNS change. It keeps the HTTPS hostname and certificate verification intact. On a directly connected network, a successful response here alongside failing getent lookups strongly suggests a resolver problem. A configured proxy can change how this experiment behaves, so do not interpret it as a definitive DNS test in a proxy-only environment.

Use these observations to choose the next step:

- Windows lookup fails: investigate Windows DNS or the approved VPN connection.
- Windows lookup works, Linux lookup fails, and direct HTTPS works: investigate Linux resolver configuration and WSL DNS integration.
- Linux lookup and direct HTTPS both fail: investigate network reachability, firewall policy or proxy requirements before editing DNS.
- Linux lookup works but one application fails: investigate that application's proxy, resolver cache, certificate trust or configuration.
- Public names work but private names fail: investigate corporate DNS policy, search suffixes and VPN integration. Public DNS is not an appropriate substitute for private DNS.

A successful ping is not required for DNS to work, and a failed ping does not establish loss of internet access. ICMP may be filtered independently of TCP or DNS.

## 3. Restart WSL without resetting the distribution

If the problem began after waking the laptop, changing Wi-Fi or connecting to a VPN, start with a restart. Finish package operations, stop containers gracefully and save editor sessions. From PowerShell:

```powershell
wsl --shutdown
wsl --list --running
```

This stops every running WSL distribution and its virtual machine. It is not the same as unregistering a distribution, which deletes its data. Reopen the Linux terminal, repeat getent and curl, and check whether the original application now works.

If a restart helps only until the next network transition, record that pattern. It gives you a reproducible trigger rather than a permanent fix.

## 4. Restore WSL-managed DNS configuration

An old workaround may have disabled automatic resolver generation. Check the distribution configuration:

```bash
if [ -f /etc/wsl.conf ]; then
  cat /etc/wsl.conf
fi
ls -l /etc/resolv.conf
```

If the distribution intentionally manages DNS through another service, consult that service's configuration before proceeding. The following procedure is for a guest that should use WSL-managed DNS and has an existing resolver file. If the file is missing, inspect the distribution's resolver service and configuration before proceeding.

Back up the existing configuration before editing. Use a new backup directory so repeated troubleshooting does not overwrite the original files:

```bash
backup=$(mktemp -d "$HOME/wsl-dns-backup.XXXXXX") || exit 1
if [ -f /etc/wsl.conf ]; then
  sudo cp -a /etc/wsl.conf "$backup/" || exit 1
fi
sudo cp -a /etc/resolv.conf "$backup/" || exit 1
printf '%s\n' "$backup"
```

Run this block in a disposable shell because a failed backup exits that shell. Record the printed directory; if you open another shell, set the backup variable to that exact directory before continuing. The resolver backup preserves a symbolic link if present; if its target is separately managed, preserve that target through the relevant service as well. Do not proceed if the backup fails.

Open the configuration using an available editor, for example:

```bash
sudoedit /etc/wsl.conf
```

Within the existing network section, set the following value. Add the section if it does not already exist, and do not replace unrelated settings:

```ini
[network]
generateResolvConf=true
```

If a previous manual workaround left a regular static resolver file, automatic generation may need a clean starting point. Only after confirming the backup, confirming the file is a regular file rather than a symbolic link, and confirming no other service owns it, move it out of the way:

```bash
sudo mv /etc/resolv.conf "$backup/resolv.conf.manual"
```

Do not run this move on a system-managed symbolic link. If the file is marked immutable by an earlier workaround, stop and investigate that change rather than blindly clearing attributes.

Shut down WSL from PowerShell and reopen the distribution. Inspect the new resolver file and repeat the lookups. If the file was not regenerated, restore the saved file before investigating further. A missing resolver configuration is not a successful outcome.

## 5. Check DNS tunneling on supported Windows versions

Modern WSL can resolve DNS through its integration with Windows instead of relying on ordinary DNS packets between the guest and host. This is particularly relevant when VPN or endpoint-security software affects the virtual network path. The Windows-side configuration applies across WSL 2 guests, unlike the distribution-local file edited earlier.

In PowerShell, inspect the global configuration and preserve it if it exists:

```powershell
$config = Join-Path $env:USERPROFILE '.wslconfig'
if (Test-Path $config) {
    Get-Content $config
    $backup = "$config.backup-$(Get-Date -Format yyyyMMdd-HHmmss)"
    Copy-Item $config $backup -ErrorAction Stop
    Write-Output $backup
}
notepad $config
```

If Notepad asks whether to create the file, confirm only if you intend to create a new configuration. Save it under the exact name .wslconfig, without a .txt extension.

Merge the following option into the existing WSL 2 section:

```ini
[wsl2]
dnsTunneling=true
```

Keep unrelated memory, processor and networking settings. DNS tunneling is already the default on supported modern Windows 11 configurations, so explicitly setting it is most useful when an older override disabled it. It also requires automatic resolver generation in the guest. If it is already active, repeating the setting is unlikely to fix unrelated problems.

Restart WSL after saving. Test public and approved private names in the same VPN state as before. Do not change the networking mode at the same time; otherwise you will not know which setting affected the result.

## 6. Consider mirrored networking as a separate experiment

If the default NAT networking path remains incompatible with an approved VPN, mirrored networking is another option on Windows 11 22H2 and later with compatible WSL releases. It changes more than DNS, including how the guest interacts with host interfaces, so treat it as a separate experiment.

Back up the current global file again and change only the networking mode in the existing section:

```ini
[wsl2]
networkingMode=mirrored
dnsTunneling=true
```

Keep the DNS setting you verified previously. Restart WSL and repeat the baseline tests. Also verify any development services and container networking you depend on. If organizational policy does not permit this mode, do not enable it.

Never disable Windows Firewall or endpoint protection to make this experiment pass. A working outbound DNS lookup does not require allowing every inbound connection to the virtual machine. If the new mode introduces regressions, restore the previous configuration and restart.

## 7. Verify the application and preserve the fix

After a successful lookup, run the original command that failed. For example, a Git repository operation can be checked without cloning a new repository by using an approved remote and the read-only ls-remote operation. For package management, follow your distribution's normal update procedure only when you are ready to modify package metadata.

Check again after reconnecting the VPN or changing networks, provided you can do so without disrupting work or violating policy. A single successful lookup does not demonstrate that an intermittent problem is resolved.

If only a container fails while the WSL guest succeeds, troubleshoot the container runtime's DNS separately. If only a Java application fails, check its process-specific resolver caching, proxy settings and error details. Do not modify system-wide networking to address a single application's configuration without evidence.

## 8. Roll back or escalate

If you edited the global file, restore the saved copy to its original path. If the file did not previously exist, remove only the configuration you created, after confirming no other changes have been added. Restart WSL.

For the distribution-local changes, restore the original wsl.conf from the backup if it existed. If you created it, remove only that new file after checking for unrelated changes. Restore the original resolver arrangement if you moved a static file, preserving its type and ownership; if another service manages it, use that service's recovery procedure. Automatic resolver generation may overwrite a manually restored resolver on restart, so restore the original generation setting as part of the same rollback.

If the issue persists, record the Windows build, WSL version, distribution version, networking mode, VPN state and the outcomes of the diagnostic steps. Remove private hostnames, IP addresses, credentials and corporate policy details before sharing logs externally. Search the WSL issue tracker for your combination of versions and symptoms before filing a new report.

The goal is to recover the intended resolver behavior, not merely to make one public website reachable. Avoid permanent public DNS overrides, disabling security controls or reinstalling the distribution as first-line fixes.

## Official references

- [Microsoft Learn: Troubleshooting Windows Subsystem for Linux](https://learn.microsoft.com/en-us/windows/wsl/troubleshooting)
- [Microsoft Learn: WSL networking](https://learn.microsoft.com/en-us/windows/wsl/networking)
- [Microsoft Learn: Advanced WSL configuration](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)

Explore more [troubleshooting guides](/en/troubleshooting/) on Hub da Web.
