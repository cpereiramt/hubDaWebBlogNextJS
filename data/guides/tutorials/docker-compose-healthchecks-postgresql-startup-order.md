---
title: 'Docker Compose Healthchecks: Wait for PostgreSQL Before Starting Your App'
date: '2026-12-08'
lang: 'en'
category: 'tutorials'
tags: ['docker', 'docker-compose', 'postgresql', 'healthchecks', 'devops']
summary: 'Fix Docker Compose database startup races with a PostgreSQL healthcheck, service_healthy dependencies, a real SQL verification, and safe recovery steps.'
draft: false
---

Your application container starts, immediately tries to open a database connection, and fails. A few seconds later, PostgreSQL is fully available. Restarting the application makes the problem disappear, but it returns whenever you create the stack from scratch. That pattern often points to a **startup race**, not a database that is permanently unreachable.

Docker Compose can start a database container before an application container without ensuring the database is ready to accept connections. A container marked *running* is not necessarily *ready*. This guide introduces a healthcheck, makes a dependent service wait for it, and then performs an actual SQL query to distinguish server availability from successful application authentication.

The example is deliberately small: a PostgreSQL 16 container and a one-shot SQL client using the same official PostgreSQL image. You can run it on Linux, macOS, or Windows with Docker Desktop. After understanding the checks, you can apply the pattern to a Java/Spring Boot service or another database client.

## 1. Requirements and the behavior to expect

You need a working Docker Engine with the **Docker Compose V2 plugin**, access to the Docker Hub image registry, and a local directory that is not shared with untrusted users. The example uses the explicit image tag `postgres:16-alpine` to keep server and client on the same PostgreSQL major version. Tags can move to newer patch releases, so pin an image digest when reproducibility is required; this article does not claim a particular digest or patch level.

Check which Compose implementation you are invoking:

```bash
docker version
docker compose version
```

The commands in the guide use `docker compose` (a space), rather than the legacy `docker-compose` binary. Use a recent supported Compose V2 release with long-form `depends_on` conditions. Confirm that Docker Desktop or the engine is running before continuing.

The experiment uses a throwaway database and a named volume. **Do not point this demo at an existing production volume.** Set up a new directory, for example `compose-postgres-ready`, and put the files below inside it. Keep the directory out of a public repository if it contains local secrets.

## 2. Understand what depends_on does—and does not do

A short-form declaration such as `depends_on: [db]` establishes a dependency and startup order. Compose starts `db` first, but by default the next service can start as soon as the database container is running. PostgreSQL may still be initializing its data directory, replaying recovery state, or setting up a new cluster. Its socket might not yet accept a normal connection.

Long-form `depends_on` supports different conditions:

- `service_started` requests startup ordering, not readiness.
- `service_healthy` waits for the dependency's configured healthcheck to report healthy.
- `service_completed_successfully` is useful when a one-shot dependency must finish successfully, such as a migration job.

This is a **startup gate**, not a permanent supervision relationship. It does not guarantee that the database will stay healthy after the client starts. Your application still needs sensible connection timeouts, bounded retries, and reconnection behavior. Nor does database health imply that a particular account can authenticate or that migrations have completed.

Docker documents the distinction in [Control startup and shutdown order in Compose](https://docs.docker.com/compose/how-tos/startup-order/).

## 3. Create a reproducible local Compose example

Create `compose.yaml` with these two services. The SQL client has no published ports; it runs inside the Compose network and connects to the database using the service name `db`.

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: demo_user
      POSTGRES_DB: demo_db
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U \"$${POSTGRES_USER}\" -d \"$${POSTGRES_DB}\" -q"]
      interval: 5s
      timeout: 3s
      retries: 10
      start_period: 20s
    volumes:
      - demo_pg_data:/var/lib/postgresql/data

  client:
    image: postgres:16-alpine
    depends_on:
      db:
        condition: service_healthy
    environment:
      PGUSER: demo_user
      PGDATABASE: demo_db
      PGHOST: db
    secrets:
      - db_password
    entrypoint: ["/bin/sh", "-ec"]
    command:
      - >-
        export PGPASSWORD="$$(cat /run/secrets/db_password)";
        exec psql -v ON_ERROR_STOP=1 -c 'SELECT current_database(), current_user;'

secrets:
  db_password:
    file: ./db_password.txt

volumes:
  demo_pg_data:
```

The example intentionally uses a **secrets file** rather than embedding the password in Compose YAML. Create `db_password.txt` yourself containing a newly generated, local-only password on one line. Do not copy a password from a real system. For example, on a Unix-like shell, you can generate a random hexadecimal value with Python 3:

```bash
python3 -c 'import secrets; print(secrets.token_hex(24))' > db_password.txt
chmod 600 db_password.txt
```

On Windows, use a local password generator and save a single line to `db_password.txt` as UTF-8 without unintended extra characters; ensure that access to the file is restricted to your account. The `chmod` command applies to Unix-like filesystems, not all Windows mounts. Add the filename to your local `.gitignore` if the directory is version-controlled. Compose secrets are mounted into the Linux containers under `/run/secrets/`; they are not a substitute for access controls on the host or a production secret manager.

The `POSTGRES_PASSWORD_FILE` variable is a convention supported by the official PostgreSQL image during initial database setup. The `psql` client does **not** automatically read a `PGPASSWORD_FILE` setting: the example client explicitly reads the mounted file into `PGPASSWORD` just before running `psql`. This keeps the YAML free of the password, although the value is still present in that client's process environment while the command runs. A `.pgpass` file or an approved application secret integration can avoid that environment variable for production workloads.

Also notice the double dollar signs in the YAML. Compose performs interpolation before containers start. `$${POSTGRES_USER}` passes a literal dollar sign through to the shell *inside* the database container, where the environment variable is available. Using only `${POSTGRES_USER}` could interpolate a variable from your **host** instead and produce an unintended healthcheck. The same escaping rule applies to `$$(cat ...)` in the client command.

## 4. Validate the configuration before running it

In the same directory as `compose.yaml`, run:

```bash
docker compose config --quiet
```

This checks whether Compose can parse and normalize the file. If it fails, fix the reported YAML, missing file, or interpolation problem before starting any containers. `config --quiet` does not establish that the images can be pulled, that the database can initialize, or that a query will succeed.

For a human-readable configuration, you can run `docker compose config` without `--quiet`, but inspect the output before sharing it: resolved configurations may expose environment variables or sensitive paths. Avoid putting credentials directly into the YAML or into command-line arguments shown in process listings.

Start only PostgreSQL so its health transitions are easier to inspect:

```bash
docker compose up -d db
docker compose ps
```

Initially, you might see `health: starting`; later it should become `healthy` if PostgreSQL accepts connections. **These are expected states, not a transcript of a run performed for this article.** On first use, image downloads and database initialization can take longer than later starts. If it becomes `unhealthy`, proceed to the troubleshooting section rather than repeatedly restarting the stack.

## 5. Run an actual SQL query after the health gate

Now start the one-shot client:

```bash
docker compose run --rm client
```

Compose resolves the `client` dependency, waits for `db` to be healthy, then runs `psql` inside the client container. If the password file is correct and the database was initialized using the values in the YAML, a successful run should display one row identifying `demo_db` and `demo_user` and exit with status zero. Your formatting and timing may differ.

This query checks more than `pg_isready`: it performs authentication and executes SQL across the Compose network. The `-v ON_ERROR_STOP=1` option makes `psql` return a failing status when an SQL command errors. If the command fails, a healthy database container is **not** proof that your credentials, database name, network connection, or permissions are correct.

Why use `run --rm` here? The client is a disposable diagnostic job, not a long-lived web application. `--rm` cleans up its one-off container after it exits, while leaving the database service and named database volume in place. For a real web application, the corresponding dependency belongs on the application service itself, and you would generally start the application with `docker compose up -d` after configuring it.

For additional visibility, use:

```bash
docker compose ps
docker compose logs --tail=80 db
```

Logs are diagnostic data, not a health verdict. Remove credentials, internal hostnames, and customer data before sharing them. PostgreSQL initialization messages should not be mistaken for proof that your application's tables already exist.

## 6. Read the healthcheck correctly

A Compose healthcheck runs **inside the service container**, so `127.0.0.1` in the `db` healthcheck means PostgreSQL's own container. That is appropriate here. By contrast, the client must use the service DNS name `db` to reach the database over the Compose network. Using `localhost` from the client would address the client container itself, not PostgreSQL.

`pg_isready` answers whether the server is accepting connections. It does not establish that the supplied account has a valid password or that the target database permissions are sufficient. PostgreSQL explicitly documents that correct credentials are not required for the status check. That is why the example also runs a genuine `psql` query in the client.

The healthcheck fields control sampling rather than application functionality:

| Key | Purpose in this example |
| --- | --- |
| `interval: 5s` | Schedule probes at a regular interval. |
| `timeout: 3s` | Mark a probe as failed if it runs too long. |
| `retries: 10` | Set the consecutive failure threshold for an unhealthy state after the start period. |
| `start_period: 20s` | Allow an initialization grace period before probe failures count toward the threshold. |

Do not interpret `start_period` as an unconditional 20-second delay. A successful healthcheck can mark the container healthy before that period ends. Choose these values based on your application and its operational requirements; the numbers are **illustrative**, not measured tuning recommendations.

For the precise probe contract, see the [Compose service healthcheck reference](https://docs.docker.com/reference/compose-file/services/) and [PostgreSQL 16 pg_isready documentation](https://www.postgresql.org/docs/16/app-pg-isready.html).

## 7. Apply the same pattern to a Spring Boot service

Suppose you already have a Spring Boot container image that starts an application configured for PostgreSQL. Add a `depends_on` relationship to that service rather than relying on a `sleep 30` startup script:

```yaml
services:
  app:
    image: your-existing-spring-boot-image:your-tag
    depends_on:
      db:
        condition: service_healthy
```

This is an **excerpt**, not a complete production Compose file. Replace the image with one you actually build and operate, and include the application's required environment configuration, networks, resources, and secrets. The database example above defines `db`, so the excerpt's dependency name matches.

For Spring Boot, prefer a database hostname of `db` on the Compose network rather than `localhost`, and configure datasource credentials through your approved secret mechanism. A readiness endpoint can report whether the application itself can serve traffic, but it does not replace database connection recovery or migration planning. If a migration must succeed before the application starts, consider a separate one-shot migration service with `condition: service_completed_successfully`, using a migration process that is safe to retry.

Healthchecks for the application also need a command supported by its **actual image**. A minimal Java image might not contain `curl`, `wget`, or even a shell. Do not paste an HTTP healthcheck using a missing executable and then assume the service is broken. If you expose Spring Boot Actuator readiness endpoints, decide whether those endpoints should be visible only inside the network and verify their security configuration. For complementary Spring Boot deployment guidance, see [Configure Spring Boot liveness and readiness probes on Kubernetes](/en/tutorials/configure-spring-boot-liveness-readiness-probes-kubernetes/).

## 8. Troubleshoot failures without hiding the cause

| Symptom | Investigation and response |
| --- | --- |
| `docker compose config --quiet` fails | Check YAML indentation, the `secrets` file path, and whether you used `$$` where container-side variables are intended. |
| `db` stays `starting` or becomes `unhealthy` | Inspect `docker compose logs db`; check initialization permissions, available disk space, and a mismatched existing data directory. |
| `db` is healthy but `psql` authentication fails | Check the secret contents, username, database and initialization history. Credentials supplied on first initialization are not automatically reapplied to an existing data directory. |
| Client reports connection refused | Check whether `db` is healthy, whether both services share the Compose network, and whether the client connects to `db` rather than `localhost`. |
| Client query fails with an SQL error | Check the actual database name, account privileges, and migration state. `pg_isready` does not validate SQL semantics. |
| App worked initially but later lost the database | Implement reconnection and retry handling. `service_healthy` does not continuously restart the app when a dependency becomes unhealthy. |

If the database already exists in a named volume, changing `POSTGRES_USER`, `POSTGRES_DB`, or the password secret will generally **not reinitialize** that existing cluster. Preserve data and plan a deliberate credential or schema migration instead. Never delete the volume as a quick fix for a production authentication failure.

For a separate PostgreSQL diagnosis, see [Find blocking sessions in PostgreSQL](/en/troubleshooting/find-blocking-sessions-postgresql/). Blocking transactions are a different failure mode from a container startup race; this link is useful when connection attempts succeed but queries appear to hang.

## 9. Alternatives, rollback, and safe cleanup

An application can use bounded retry logic even without a Compose healthcheck. That is essential for database restarts **after** startup. However, retries alone do not provide the same explicit startup signal in a local multi-container workflow. An arbitrary delay such as `sleep 30` is neither a readiness test nor an adaptive solution: it can be too short on a busy machine and unnecessarily long on a fast one.

To reverse only the tutorial's configuration changes in a larger project, remove the new `healthcheck` and `depends_on` conditions from the corresponding services, restore the previous Compose YAML, and recreate containers through your normal deployment process. Understand that doing so restores the previous startup-race risk. Reverting YAML does not automatically undo database schema changes; handle those with a tested migration rollback procedure.

For **this isolated throwaway example only**, stop and remove the example containers and network when finished:

```bash
docker compose down
```

That command normally leaves the named `demo_pg_data` volume intact. If—and only if—you are certain that the example directory has no data worth keeping, you may also explicitly remove its volumes:

```bash
docker compose down --volumes
```

The second command is destructive to the named database volume in this Compose project. **Do not run it in a production Compose project or one whose volumes you have not inspected.** Remove `db_password.txt` using your normal secure file-management process when it is no longer needed. Do not publish that file or include its contents in bug reports.

The practical takeaway is to use the right test for each layer: `service_healthy` for dependency startup readiness, a real SQL operation for authentication and usable database access, and application-side retry/readiness mechanisms for failures that occur after startup.

## Official references and verification status

- [Docker: Control startup and shutdown order in Compose](https://docs.docker.com/compose/how-tos/startup-order/)
- [Docker: Define services in Compose](https://docs.docker.com/reference/compose-file/services/)
- [Docker: Manage secrets securely in Compose](https://docs.docker.com/compose/how-tos/use-secrets)
- [Docker: Set environment variables within your container's environment](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables)
- [PostgreSQL 16: pg_isready](https://www.postgresql.org/docs/16/app-pg-isready.html)

These official documents were consulted for this guide. The Compose configuration, password creation, and example `psql` run describe **expected behavior**, not a reported execution. They must be verified in an environment with Docker and access to the selected image. No load tests, timing measurements, hosted deployment, or real database credentials were used in preparing this article.
