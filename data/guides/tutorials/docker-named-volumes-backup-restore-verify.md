---
title: 'How to Back Up and Restore Docker Named Volumes Safely'
date: '2026-12-14'
lang: 'en'
category: 'tutorials'
tags: ['docker', 'volumes', 'backup', 'restore', 'devops']
summary: 'Back up a Docker named volume to a tar archive, restore it into a separate volume, verify the recovered files, and avoid data-loss mistakes.'
draft: false
---

A container is deleted during a deployment and its application files disappear. Or you recreate a Compose stack and discover that you cannot find the old data directory. In both cases, the question is not just whether Docker stores data persistently: it is **which storage object contains the data, how to copy it safely, and how to prove a restore actually worked**.

This tutorial demonstrates a reproducible file-level backup of a **named Docker volume** into a tar archive, restoration into a *different* named volume, and an integrity check. All examples use disposable text files so they cannot accidentally touch your PostgreSQL, Redis, or other production volumes. You will also learn when an archive is insufficient and why a working backup is not the same thing as a tested restore.

The procedure follows Docker's documented approach to [backing up and restoring volumes](https://docs.docker.com/engine/storage/volumes/). It is intended for a local Docker Engine or Docker Desktop with Linux containers and an available image registry. The commands use a POSIX-compatible shell such as Bash, including WSL or a Linux/macOS terminal. PowerShell paths require different quoting, so do not paste the shell-specific bind mounts unchanged into PowerShell.

## 1. Understand the data boundary

A container's writable layer is not a durable application-data strategy. A **named volume**, such as `hdw-backup-source`, is managed by Docker independently of the container that mounts it. Docker normally preserves the volume when its container is removed; it does not automatically provide an external backup. This distinction matters because the next deployment may refer to another volume name, because someone may remove the volume explicitly, or because the Docker host itself can fail.

A **bind mount** maps a host path into a container. A **named volume** is managed through commands such as `docker volume ls`, `docker volume inspect`, and `docker volume rm`. Docker explains both choices in its [storage overview](https://docs.docker.com/engine/storage/) and its [volume reference](https://docs.docker.com/reference/cli/docker/volume/). An archive written to a separate host directory gives you a copy outside the source volume, but you should still protect that backup from host loss by storing additional copies in an approved destination.

Do not confuse `docker export` with volume backup: Docker documents that `docker export` omits the contents of volumes mounted on container paths. It exports the container filesystem instead. See the [container export reference](https://docs.docker.com/reference/cli/docker/container/export/).

### Requirements and supported environment

- Docker Engine or Docker Desktop operating in Linux-container mode, with permission to run `docker` commands.
- A terminal running Bash or a similar POSIX shell, the `mkdir` utility, and disk space for a small archive.
- Network access to pull the official `alpine:3.20` image if it is not cached. A known image tag is used for this example, **not** a claim about the newest Alpine release.
- A disposable working directory. Do not reuse the names below if they already exist on your system.

Check your setup:

```bash
docker version
docker volume ls
docker image inspect alpine:3.20
```

An `image inspect` error only means that the image might not be available locally. Docker can pull it on the first `run`, if network access and registry policy allow it. A daemon connection error means you must start Docker or fix your local permissions first. This guide does not require Docker Compose, a database, a cloud account, or elevated access to a real production volume.

## 2. Create a source volume with an identifiable file

Run this from a newly created directory, for example `docker-volume-recovery-demo`. First inspect whether the example names are already taken:

```bash
docker volume inspect hdw-backup-source
docker volume inspect hdw-backup-restored
```

For a clean demo, both commands should report that the volumes do not exist. **If either exists, stop and choose fresh names** rather than deleting anything. Then create the source:

```bash
docker volume create hdw-backup-source
```

Write a small test record into the named volume through a temporary container:

```bash
docker run --rm \
  --mount type=volume,src=hdw-backup-source,dst=/data \
  alpine:3.20 sh -c 'printf "invoice=742\nstatus=paid\n" > /data/record.txt'
```

The temporary container exits and is deleted because of `--rm`. The named volume is not deleted. Read the record using a *new* container, demonstrating persistence across container lifetimes:

```bash
docker run --rm \
  --mount type=volume,src=hdw-backup-source,dst=/data,readonly \
  alpine:3.20 cat /data/record.txt
```

The expected content is `invoice=742` followed by `status=paid` on the next line. This is an expected result, not a claim that the command was executed on your machine. If the file is missing, inspect the source volume name and the mount destination. The Docker [volume create](https://docs.docker.com/reference/cli/docker/volume/create/) reference explains named volume creation and reuse.

## 3. Stop writers before taking a file-level snapshot

For this demo, the writer has already exited, so the file is stable. For a real application, coordinate a maintenance window or an application-consistent snapshot. A tar process reading a live database directory can capture files from different moments. Even if the archive is readable, it may not be a recoverable database backup.

For PostgreSQL, favor an appropriate database-native backup and recovery strategy, such as a consistent `pg_dump` for logical backups or documented physical backup/PITR procedures. For other applications, follow their consistency and quiescing requirements. Merely pausing application requests is not necessarily equivalent to freezing every background writer.

This is a deliberately **cold file-copy** example. It does not claim consistency for mounted production databases. Before using the approach on important data, document what must stop, which processes write to the volume, and what restart procedure restores normal service.

## 4. Write the backup archive outside the volume

Create a host-side folder. The `$(pwd)` expression is evaluated by your POSIX shell and produces an absolute host path:

```bash
mkdir -p backups
```

Run a disposable container that mounts the source volume read-only and the local backup directory as an output mount:

```bash
docker run --rm \
  --mount type=volume,src=hdw-backup-source,dst=/data,readonly \
  --mount "type=bind,src=$(pwd)/backups,dst=/backup" \
  alpine:3.20 tar -C /data -cf /backup/volume-backup.tar .
```

The archive contains relative paths from the root of `/data`. The `-C /data` option is important: it avoids embedding an unexpected top-level absolute directory, which simplifies restoring into a new empty volume. The host directory must already exist; creating it beforehand also avoids some differences in mount behavior.

Inspect the archive without changing either volume:

```bash
ls -lh backups/volume-backup.tar

docker run --rm \
  --mount "type=bind,src=$(pwd)/backups,dst=/backup,readonly" \
  alpine:3.20 tar -tf /backup/volume-backup.tar
```

Expect a relative entry such as `./record.txt`. The file-size output depends on local metadata and is not a benchmark. **Listing an archive only checks that its table of contents is readable**, not that every file can be restored or that application data is consistent.

Avoid writing the archive *inside* the same volume you are archiving. Doing so can cause a recursive or continuously growing backup and does not protect against loss of that volume. The Docker documentation's [volume migration examples](https://docs.docker.com/engine/storage/volumes/) use a separate mount for the backup destination for this reason.

## 5. Restore to a different named volume

Do not extract into the original volume during a recovery rehearsal. Create a new one:

```bash
docker volume create hdw-backup-restored
```

Restore only the archive you created and inspected, not an untrusted tar downloaded from the internet:

```bash
docker run --rm \
  --mount type=volume,src=hdw-backup-restored,dst=/data \
  --mount "type=bind,src=$(pwd)/backups,dst=/backup,readonly" \
  alpine:3.20 tar -C /data -xf /backup/volume-backup.tar
```

This extracts the backup contents into the **restored** volume. Because that destination was newly created, the example avoids the subtle problem of stale files that exist only in an older target. Extracting over an existing volume does **not** reliably remove files absent from the archive. For production restoration, provision an empty destination, verify permissions and ownership, and switch the service to the restored volume only after validation.

Be cautious with archive extraction: tar files can contain traversal paths, absolute paths, links, or unusual permissions. Use only artifacts from a trusted process, inspect entries, and avoid extracting third-party archives into sensitive paths or privileged containers. This example stores ordinary text with a predictable relative path; it is not a generic safe archive sanitizer.

## 6. Verify the restore rather than trusting the exit code

A zero exit status from `tar` does not prove that an application can read its data. Compare the source and restored test file with a checksum generated inside isolated read-only mounts:

```bash
docker run --rm \
  --mount type=volume,src=hdw-backup-source,dst=/data,readonly \
  alpine:3.20 sha256sum /data/record.txt

docker run --rm \
  --mount type=volume,src=hdw-backup-restored,dst=/data,readonly \
  alpine:3.20 sha256sum /data/record.txt
```

Both commands should produce the same digest for `record.txt`. The digest's exact value is not needed for the check: equality matters, provided the source stayed unchanged between backup and verification. This checks **one test file**, not all metadata or full application behavior. With a real service, also examine file counts, ownership, permissions, expected schema/version, and an application startup or recovery test on an isolated instance.

Finally, confirm that the original and restored resources are distinct:

```bash
docker volume inspect hdw-backup-source
docker volume inspect hdw-backup-restored
```

The JSON responses should identify two different volume names. Docker's [volume inspect command](https://docs.docker.com/reference/cli/docker/volume/inspect/) reports driver, scope, and mount information. The internal mountpoint shown by Docker Desktop might not be directly accessible from your host shell; mounting through Docker is the portable approach here.

## 7. Troubleshoot common backup and restore failures

| Symptom | Likely cause | Safe next action |
| --- | --- | --- |
| `Cannot connect to the Docker daemon` | Docker service/Desktop is stopped or inaccessible | Start Docker and check permissions before retrying. |
| `invalid mount config for type "bind"` | Host path does not exist or quoting/path conversion is wrong | Confirm `pwd`, create `backups`, and use a POSIX shell for these commands. |
| Archive is unexpectedly empty | Wrong source volume or application wrote to another path | Inspect actual mounts and volume names before making a new backup. |
| `record.txt` is missing after restore | Wrong archive, extraction destination, or volume name | Inspect `tar -tf`, restore into a fresh empty volume, and recheck mounts. |
| Hashes differ | Source changed during backup, archive is stale, or restoration is incomplete | Quiesce writers and repeat backup and restore; never overwrite the working source as a first response. |
| Permission denied in restored application | User IDs, ownership, or file modes differ | Compare metadata; apply only the application's documented ownership changes. |
| Docker says volume is in use | A container still refers to it | Inspect container mounts; do not force cleanup of production resources. |

If the archive is damaged, retain it for diagnosis and retry from a still-valid source. If the source is gone, avoid making repeated destructive changes to the target host. Restore a known-good prior archive to a *new* volume and verify it before attaching applications.

### Compose-specific caveat

Compose can generate volume names with a project prefix. The declaration `db-data:` in `compose.yaml` does not guarantee the Engine volume is literally named `db-data`. Check `docker volume ls` and `docker volume inspect`, or set an explicit volume name intentionally. Do not confuse a Compose project rename with data deletion. For container startup ordering, see our separate [Docker Compose healthcheck and PostgreSQL readiness guide](/en/tutorials/docker-compose-healthchecks-postgresql-startup-order/).

## 8. Recovery decisions, rollback, and cleanup

A safe rollout uses a **separate restored volume** and tests its contents before any service switch. Keep the original read-only or disconnected until you have a documented rollback point. If the restored app fails, stop that isolated instance and reconnect it to the original intact volume; do not merge files from an unverified restoration into the source. Changing a production Compose service's volume mapping requires a planned configuration update and redeployment, neither of which this demo performs.

When you are finished, first check that the demonstration volumes are not used by anything else. Only then remove **these exact disposable names**:

```bash
docker volume rm hdw-backup-restored
docker volume rm hdw-backup-source
```

These commands intentionally remove the sample data. Run them **only** for the throwaway volumes created by this tutorial. Keep `backups/volume-backup.tar` if you want to practice recovery again; delete that local file manually only when you no longer need it. Avoid `docker volume prune`, `docker system prune --volumes`, and `docker compose down -v` as a general cleanup shortcut: they can remove other data you intended to preserve.

For ongoing operations, plan retention, encryption at rest, off-host copies, access controls, periodic restore drills, and monitoring of failed backups. A sample tar file demonstrates the mechanism; it is not itself a full backup policy. You can inspect the [Docker Desktop backup and restore documentation](https://docs.docker.com/desktop/settings-and-maintenance/backup-and-restore/) for host-level recovery context. For diagnosing PostgreSQL blocking after a database has been restored and started, our [PostgreSQL blocking sessions guide](/en/troubleshooting/find-blocking-sessions-postgresql/) covers a separate operational problem.

## Official references and verification scope

The commands and behaviors in this article were checked against Docker's public documentation: [volumes and backup/restore](https://docs.docker.com/engine/storage/volumes/), [volume CLI](https://docs.docker.com/reference/cli/docker/volume/), [volume create](https://docs.docker.com/reference/cli/docker/volume/create/), [volume inspect](https://docs.docker.com/reference/cli/docker/volume/inspect/), [container export limitations](https://docs.docker.com/reference/cli/docker/container/export/), and [Docker Desktop backup and restore](https://docs.docker.com/desktop/settings-and-maintenance/backup-and-restore/).

**Verification boundary:** This guide documents expected command behavior from official references. The Docker commands have **not** been executed against a running Docker Engine in this editorial environment. Always run the demo on disposable data before adapting it to any important workload. An application-consistent database backup requires separate verification, even if an archive operation and a SHA-256 comparison succeed.
