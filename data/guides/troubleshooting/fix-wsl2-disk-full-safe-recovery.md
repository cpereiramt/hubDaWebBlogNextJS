---
title: 'Fix WSL2 Disk Full Errors Without Losing Your Linux Files'
date: '2026-12-25'
lang: 'en'
category: 'troubleshooting'
tags: ['windows', 'wsl2', 'linux', 'disk-space', 'troubleshooting']
summary: 'Diagnose WSL2 disk-full errors, clean up Linux files safely, distinguish virtual disk limits from Windows free space, and plan a verified recovery.'
draft: false
---

Your Ubuntu shell reports `No space left on device`, but File Explorer still shows free space on the Windows drive. Or you removed gigabytes of packages inside WSL2 and the Windows disk meter barely moved. Both symptoms are possible, and they have different fixes. WSL2 stores a Linux distribution in an expanding virtual hard disk (usually an `ext4.vhdx` file), so the guest filesystem, the virtual disk's capacity, and the host's available space are not interchangeable.

This guide starts with read-only evidence, offers reversible cleanup, explains when expanding the virtual disk is appropriate, and separates that from the riskier task of reclaiming its host-side allocation. It applies to WSL2 on supported Windows 10 and Windows 11 installations, with Ubuntu/Debian examples. Commands and feature availability vary by WSL version and distribution. Procedures here were checked against Microsoft documentation and reviewed for safety; they were **not executed on a Windows machine**.

## 1. Identify the affected distribution and record the baseline

Save work in Linux terminals, containers, database servers, and editors before you make any storage changes. If the environment contains valuable source code, database files, SSH keys, or local-only artifacts, make a separate verified backup. On a company-managed device, follow its backup and disk-management policy.

Open **PowerShell** and check the host drive and WSL version:

```powershell
wsl --version
wsl --status
wsl --list --verbose
Get-PSDrive -Name C
```

Use `wsl --list --verbose` to obtain the exact distribution name and confirm that its `VERSION` is `2`. `Get-PSDrive` shows PowerShell's available space for the drive; if your distribution is stored on another volume, check that drive instead. A WSL version command that is unavailable on an older installation is a reason to check your installation method, not a reason to blindly run new disk operations.

Start the affected distribution by its real name (replace `Ubuntu` if different):

```powershell
wsl --distribution Ubuntu
```

Inside the **Linux** terminal:

```bash
df -h /
df -ih /
findmnt -T / -o SOURCE,TARGET,FSTYPE,OPTIONS
lsblk -f
```

`df -h /` reports the root filesystem's used and available space. `df -ih /` reports inode usage. A filesystem may reject new files when inodes are exhausted even when its capacity still appears sufficient. `findmnt` identifies the filesystem backing `/`, while `lsblk` provides additional context. Do not assume a particular `/dev/sdX` name: device names are not portable between sessions or machines.

**Interpret the evidence before changing anything:**

| Observation | Likely direction |
| --- | --- |
| `/` is at or near 100% used | Find safe files or caches to remove in Linux, or consider filesystem capacity. |
| Inodes are exhausted | Look for large numbers of tiny files; increasing a VHD capacity alone may not fix the immediate problem. |
| Linux has free space, but the Windows drive is full | Investigate host-side allocation and other Windows files; guest cleanup alone may not immediately shrink the VHDX. |
| Linux reports a large apparent capacity but the Windows drive is small | The virtual disk's maximum size is not a reservation of that much physical space. |

Record the values you actually see. The numbers in someone else's tutorial are not a prediction of your own disk usage.

## 2. Find what is consuming space, without deleting anything

Start with broad filesystem usage and avoid crossing into mounted Windows volumes or unrelated filesystems:

```bash
sudo du -xhd1 / 2>/dev/null
sudo du -xhd1 /var 2>/dev/null
sudo du -xhd1 /home 2>/dev/null
```

The `-x` option confines traversal to one filesystem; `-h` formats the sizes and `-d1` limits the depth. Permission errors can still appear, so treat missing or incomplete output as incomplete evidence. If a directory looks unexpectedly large, inspect it specifically before cleaning it. Common candidates include build outputs, package caches, logs, language package stores, dependency directories, container layers, and database storage.

To explore your own home directory without deleting content:

```bash
du -h --max-depth=1 "$HOME" 2>/dev/null | sort -h
```

For a project workspace, inspect the project and its generated outputs. Do **not** automatically erase `node_modules`, Gradle caches, Docker volumes, database directories, or build artifacts on an unfamiliar project: dependencies may be re-downloadable, but local volumes, caches, or generated files sometimes contain state that cannot be recreated.

If the file usage seems inconsistent with `du`, a deleted file may still be held open by a process. On a system where `lsof` is already installed, `sudo lsof +L1` can help find unlinked open files. If the tool is not available, you can inspect running services and plan a graceful restart instead of installing troubleshooting utilities into a full filesystem.

## 3. Clean only files you can explain and recreate

A conservative first step for Debian/Ubuntu is to review package cache usage and then clean downloaded package archives:

```bash
sudo du -sh /var/cache/apt/archives 2>/dev/null
sudo apt-get clean
```

`apt-get clean` clears downloaded package archives, **not** installed packages. It does not guarantee that you will recover a meaningful amount of storage. You might also review the system journal if systemd/journald is active:

```bash
journalctl --disk-usage
```

If the output is large and the journal is actually managed by journald on your distribution, you may deliberately apply a retention policy, for example:

```bash
sudo journalctl --vacuum-size=200M
```

The example target is a retention choice, not a universal recommendation. The vacuum operation applies to archived journal files; active logs and retention settings affect what is actually reclaimed. Check your organization's logging and incident-retention requirements first.

For project artifacts, inspect Git status and your build tooling. Remove a generated build directory only if you know the project's build produces it and there is no local-only work within it. Prefer a documented build-tool cleanup command to an indiscriminate `rm -rf`.

If Docker Desktop or another container engine is in use, inventory its disk usage **inside the correct Docker context**:

```bash
docker context show
docker system df
```

These commands require Docker access. They do not delete data. Stop here until you understand which daemon owns your images, stopped containers, build cache, and volumes. `docker system prune` is not a harmless general-purpose fix, and deleting volumes can permanently remove application data. The Docker Desktop WSL backend may use its own virtual disk, separate from your Ubuntu distribution.

Verify the immediate result in Linux:

```bash
df -h /
df -ih /
```

If these figures improve and your original command now works, you may not need to expand anything. If Windows free space remains unchanged, that is not proof the cleanup failed: the VHDX file can retain previously allocated host blocks.

## 4. When the Linux filesystem itself needs a larger capacity

Microsoft documents an expansion path with `wsl --manage` for supported recent WSL releases. Check the installed version and the help output before relying on the feature. Its documented resize command requires **WSL 2.5 or later**; do not infer availability only from the Windows edition. Updating WSL may be restricted on managed machines.

Before resizing, confirm that you have enough host free space for future writes and a reliable distribution backup. Close applications writing into the affected filesystem. From PowerShell, replace the distribution and desired new capacity with actual values:

```powershell
wsl --shutdown
wsl --manage Ubuntu --resize 1536GB
```

`1536GB` is merely an example: use a capacity appropriate to the distribution and **larger than its current virtual-disk capacity**. The command increases the virtual disk limit; it does not create additional physical storage on the Windows host. Resizing downwards is substantially more complex and is not a rollback strategy. If `--manage` or `--resize` is unknown, do not keep trying random flags; consult the official manual expansion instructions for your WSL version instead.

Restart the selected distribution and verify:

```powershell
wsl --distribution Ubuntu
```

```bash
df -h /
findmnt -T / -o SOURCE,TARGET,FSTYPE
```

An increased filesystem size, with your files still accessible, is evidence that the capacity change succeeded. If the virtual disk limit increased but the filesystem did not, consult Microsoft's filesystem expansion guidance and identify the device from your own `findmnt`/`lsblk` output. Never copy a device name such as `/dev/sdb` from a sample into `resize2fs` without identifying it. Running filesystem repair or resizing commands on the wrong device risks data loss.

## 5. Back up before host-side VHDX maintenance

WSL's Linux filesystem is stored in a VHDX, commonly under a distribution-specific Windows application data directory. Microsoft advises against editing, moving, or manipulating WSL-managed files inside `AppData` with Windows utilities. Use supported WSL commands to access your files, rather than deleting or moving the VHDX in File Explorer.

For a portable backup, first stop writes and then run the supported export command from **PowerShell**, using a destination on a volume with adequate capacity:

```powershell
wsl --shutdown
wsl --export Ubuntu D:\Backups\Ubuntu-backup.tar
```

Replace the name and destination with real values; `D:\Backups` must already exist. Exporting can take time and consume substantial disk space. A command returning successfully does not by itself prove recoverability: inspect the resulting archive and, for important data, validate a restore in a **separate test distribution**. Do not overwrite or unregister the original distribution to test a backup. Protect exported archives because they can contain credentials, source code, and private application data. Do not place them in public or shared storage without appropriate safeguards.

To examine the backup file on Windows without modifying your live distribution:

```powershell
Get-Item D:\Backups\Ubuntu-backup.tar | Select-Object FullName,Length
```

An archive file with a nonzero size is only an initial sanity check; it is not proof that all files are present or that a restore would work. For recovery procedures, consult Microsoft's `wsl --import` documentation and use a different distribution name and install location for any test.

## 6. Why deleting Linux files may not shrink Windows usage

A dynamically growing `ext4.vhdx` may allocate host blocks over time. Deleting files in ext4 can return space **inside** Linux without immediately reducing the VHDX file's physical allocation on NTFS. This is a different question from whether your root filesystem can accept new files, and it is a poor reason to delete more valuable Linux data.

First check whether host-side reclamation is even necessary. A Linux cleanup that restores normal builds and package operations may already solve the problem. If your Windows host drive remains critically low, review Microsoft guidance for the precise WSL release and the disk storage mode in use. Some installations support sparse VHD behavior, but sparse support, compaction procedures, and safety constraints depend on the WSL and Windows versions. Avoid treating an undocumented `diskpart compact vdisk` recipe copied from a forum as universally safe for an active distro.

For any host-side compaction procedure, ensure a backup has been verified, shut down WSL fully, and make sure Docker Desktop and other processes are not holding the target disk open. Do not detach or compact an active distribution VHDX, do not run filesystem-repair commands against guessed devices, and do not mix guest expansion and compaction into one unexplained change. If official guidance does not cover your exact storage mode, stop and seek a supported recovery procedure rather than force the operation.

## 7. Troubleshoot failures by symptom

**`No space left on device` persists after deleting files.** Recheck both blocks and inodes (`df -h /`, `df -ih /`), then investigate deleted-but-open files, filesystems mounted at the failing path, and whether the command actually writes to `/` rather than another mount.

**`wsl --manage` is not recognized.** Record `wsl --version`, look at the help text, and consult the documented version requirement. The command cannot be made available by changing the Linux guest's `/etc` files. Do not silently substitute a destructive command.

**`Access is denied`, `sharing violation`, or a VHD is in use.** Stop all WSL distributions and close applications that use them, including container backends where appropriate. Recheck whether your account has required permissions. Do not disable antivirus or endpoint protections to force access.

**Windows is full while Linux reports available space.** Check the actual volume hosting the VHD, Windows temp and other non-WSL usage, and whether the VHD retains allocated blocks after deletion. `df` cannot tell you the complete physical size of the VHDX on NTFS.

**The disk becomes read-only or fails to mount.** Stop writing, capture the exact error, and prioritize backup and supported recovery guidance. A read-only filesystem can also signal corruption; it is not always a capacity issue. Do not run `e2fsck` against an active mounted root filesystem or a guessed device.

**Docker images or databases are the largest consumers.** Identify their backend and persistent volumes before cleanup. A Docker Desktop-managed VHD, a native Linux Docker engine, and a database data directory can represent different storage and deletion boundaries.

## 8. Verify recovery and define rollback realistically

After any cleanup or resize, check guest space, inode availability, the original failing operation, and Windows free space. Recheck after a normal WSL restart. Keep a record of the distributions and commands affected so that a later incident can be diagnosed without repeating risky changes.

A cleanup cannot automatically restore deleted local-only data. Restoring those files requires a valid prior backup. Increasing VHD capacity is not normally reversible by simply running the command with a smaller value; reverting to the previous capacity generally requires a supported migration/restore workflow, additional disk space, and careful validation. Do not unregister your distribution as a quick rollback: `wsl --unregister` deletes its data.

If your main goal is to reclaim Windows disk space, define success as an increase in **actual host free space**, not merely a decrease in `du`. If your goal is to fix an application failing with `ENOSPC`, define success as verified writable free space on the filesystem the application uses. Distinguishing these goals keeps the intervention smaller and safer.

## Official documentation and related guides

- [Microsoft Learn — How to manage WSL disk space](https://learn.microsoft.com/en-us/windows/wsl/disk-space)
- [Microsoft Learn — Basic commands for WSL](https://learn.microsoft.com/en-us/windows/wsl/basic-commands)
- [Microsoft Learn — Advanced settings configuration in WSL](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)
- [Microsoft Learn — WSL troubleshooting](https://learn.microsoft.com/en-us/windows/wsl/troubleshooting)

For a separate networking problem, see [Fix WSL 2 DNS resolution issues on Windows 11](/en/troubleshooting/fix-wsl2-dns-resolution-windows-11/), or browse the [troubleshooting collection](/en/troubleshooting/). This storage guide intentionally does not recommend changing DNS or resetting the Linux distribution.
