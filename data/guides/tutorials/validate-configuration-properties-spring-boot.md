---
title: 'How to Validate Configuration Properties in Spring Boot'
date: '2026-12-02'
lang: 'en'
category: 'tutorials'
tags: ['java', 'spring-boot', 'configuration', 'jakarta-validation']
summary: 'Make Spring Boot fail at startup when required configuration is missing or invalid. Validate nested properties and test the failure with an environment override.'
draft: false
---

A worker configured with zero attempts can start successfully and quietly do no work. If the application uses a typed configuration bean, zero already binds to an integer. You need a constraint to tell Spring Boot that the value is unacceptable. Add that constraint to the configuration class so an invalid deployment fails before the worker starts.

This guide uses Spring Boot 3.5 and Java 17 or later. Start with an existing Spring Boot application or generate a Maven project with Java and Spring Boot 3.5. The example binds settings for a hypothetical notification worker. It makes no network requests. Run it locally with a disposable configuration file.

## 1. Add the validation starter

Add this dependency to the Maven project's existing dependencies. Keep the version managed by your Spring Boot parent or BOM.

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```

The starter brings in a validation implementation. A project can compile with the Jakarta annotations available as an API dependency while still lacking the implementation that evaluates them. If your project already has the starter, keep the existing entry.

Use the `jakarta.validation` imports shown below for Spring Boot 3.5. Older Spring Boot 2 examples commonly use `javax.validation`.

## 2. Define the configuration rules

Save this as `src/main/java/com/example/worker/WorkerProperties.java`. If your application uses a different package, change both Java files to match it.

```java
package com.example.worker;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "worker")
@Validated
public record WorkerProperties(
        @NotBlank String queue,
        @NotNull @Valid Retry retry
) {
    public record Retry(
            @NotNull @Min(1) @Max(10) Integer attempts
    ) {}
}
```

Spring Boot uses the record constructor to bind the settings. The queue name must contain a non-whitespace character. The retry object must exist and its attempt count must be between one and ten, inclusive. Those limits are application rules for this example.

The two annotations on `retry` cover different cases. `@NotNull` requires the nested object. `@Valid` tells the validator to check its contents when the object exists. A completely absent retry section can therefore fail on `retry` itself, while a supplied section containing zero can fail on `retry.attempts`. The boxed `Integer` and its own `@NotNull` distinguish a missing attempt count from a supplied zero when the nested object exists. Range constraints alone do not require a value.

## 3. Register the properties and start with valid settings

For a small application, explicitly register the record on your main application class. If you already have a main class, add the annotation to it and keep your existing entry point.

```java
package com.example.worker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(WorkerProperties.class)
public class WorkerApplication {
    public static void main(String[] args) {
        SpringApplication.run(WorkerApplication.class, args);
    }
}
```

For a project that already uses `@ConfigurationPropertiesScan`, place the record in a scanned package and use the existing registration. Keep constructor-bound properties out of regular component registration.

Add these values to `src/main/resources/application.yml`. If you already have a `worker` block, edit it in place.

```yaml
worker:
  queue: notifications-local
  retry:
    attempts: 3
```

From the project root, start the application with the Maven wrapper:

```bash
./mvnw spring-boot:run
```

If your project has no wrapper, use `mvn spring-boot:run` with Maven installed. On Windows PowerShell, use `.\mvnw.cmd spring-boot:run`. Look for the normal application startup message. A minimal non-web application can then exit normally. Stop a long-running app before the next run.

## 4. Reproduce an invalid environment override

Keep the YAML valid and override the attempt count for one process. On Bash or a compatible shell, use:

```bash
WORKER_RETRY_ATTEMPTS=0 ./mvnw spring-boot:run
```

Spring Boot maps `WORKER_RETRY_ATTEMPTS` to `worker.retry.attempts`. Environment variables normally take precedence over values in the application YAML. Zero converts to an integer, so the expected failure is the minimum-value constraint during configuration binding. Look for the property path and cause in the startup failure. Exact wording depends on the version and locale.

On PowerShell, use a disposable terminal session and remove the variable after the command:

```powershell
$env:WORKER_RETRY_ATTEMPTS = '0'
try {
    .\mvnw.cmd spring-boot:run
} finally {
    Remove-Item Env:WORKER_RETRY_ATTEMPTS -ErrorAction SilentlyContinue
}
```

Run the normal command again to verify recovery. If it still fails, check the active profile, command-line arguments and inherited environment. In a deployment, restore the previous known-good configuration through the same source that supplied the bad value. Editing the bundled YAML will have no effect while a higher-priority override persists.

## Diagnose the failure by its cause

| Symptom | What to check |
| --- | --- |
| A numeric value such as `0` binds and the app starts | Confirm that the record is registered, has `@Validated`, and the validation starter is on the runtime classpath. If only nested checks are skipped, verify `@Valid` on the parent component. |
| A value such as `abc` fails to bind to `Integer` | Correct the source value. Conversion fails before a range constraint can evaluate it. |
| The nested object is missing | Restore the `worker.retry` settings in the effective configuration. Check whether the file containing them belongs to the active profile. |
| The test uses a different value than expected | Check property spelling and precedence. For environment variable names, replace dots with underscores, remove hyphens, and uppercase the result. |
| An unknown setting is ignored | The annotation allows unknown fields by default. Consider `ignoreUnknownFields = false` if the prefix belongs exclusively to this bean, and test every supported profile before enabling it. |

To check for missing settings locally, remove the entire retry block from a temporary copy of the YAML and run again with any overrides cleared. Restore it after the check. Also try a whitespace-only queue value enclosed in quotes. These tests exercise missing configuration and invalid text separately from the zero-attempt test. If an application defers bean creation through lazy initialization, verify the behavior with that application's actual startup settings before relying on an early failure.

Keep constraints close to the configuration bean when the rules apply to every deployment. For a rule that depends on multiple settings, such as a maximum delay that must exceed the initial delay, use a class-level constraint or a dedicated validator and give it a clear failure message. For operational checks that require a network connection, use your application's readiness or health mechanism so a configuration format check does not depend on the availability of an external service.

For a deployment example, see the [Spring Boot guide for AWS EC2 in Portuguese](/blog/deploy-microservico-spring-boot-na-aws-ec2/).

## Official references

- [Spring Boot 3.5 externalized configuration](https://docs.spring.io/spring-boot/3.5/reference/features/external-config.html)
- [Spring Boot 3.5 starters and build systems](https://docs.spring.io/spring-boot/3.5/reference/using/build-systems.html)
- [Spring Boot 3.5 ConfigurationProperties API](https://docs.spring.io/spring-boot/3.5/api/java/org/springframework/boot/context/properties/ConfigurationProperties.html)
