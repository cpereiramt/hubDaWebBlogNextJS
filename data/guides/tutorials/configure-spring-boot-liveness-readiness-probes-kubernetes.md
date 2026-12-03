---
title: 'Configure Spring Boot Liveness and Readiness Probes in Kubernetes'
date: '2026-12-03'
lang: 'en'
category: 'tutorials'
tags: ['spring-boot', 'kubernetes', 'devops', 'actuator']
summary: 'Expose reliable Spring Boot Actuator health probes on the application port, configure Kubernetes startup, liveness and readiness checks, and diagnose unhealthy pods safely.'
draft: false
---

A Spring Boot application can be running while Kubernetes refuses to send traffic to it. The opposite is also possible: a container accepts a health request but cannot serve real application requests. Both situations become confusing when liveness and readiness are treated as interchangeable checks.

This tutorial configures **Spring Boot Actuator health probes** for Kubernetes and explains how to verify them without deliberately crashing a running workload. It uses Spring Boot 3.5 and a web application on port 8080. The Kubernetes configuration is written for a conventional Deployment. Adapt the image, namespace, resource settings and existing security rules to your environment.

The examples are based on the official Spring Boot and Kubernetes documentation linked below. They have **not** been executed against a live cluster for this article.

## Understand the three probes before changing your Deployment

Kubernetes uses different probes for different decisions:

| Probe | Question | What Kubernetes does after repeated failure |
| --- | --- | --- |
| **Liveness** | Is this container still alive enough to keep running? | Restarts the failing container |
| **Readiness** | Should this pod receive Service traffic now? | Marks the pod unready and removes it from eligible Service endpoints |
| **Startup** | Has the application finished its initial startup period? | Allows extra startup time; restarts the container when its failure budget is exhausted |

A pod that is **not ready** is not necessarily broken. During startup, Spring Boot can keep readiness unavailable until application initialization completes. This is often the behavior you want. Restarting the pod for every temporary downstream outage is not.

Do not connect liveness directly to PostgreSQL, Redis, another HTTP service or a shared message broker. If a shared dependency is unavailable, restarting every application instance can create a cascading outage. Readiness may include selected dependencies, but make that choice based on whether removing every instance from traffic would help or harm availability.

A startup probe is optional. It becomes useful when the application occasionally needs a long initialization period and a normal liveness probe would otherwise restart it before startup has finished.

## Prerequisites and applicable versions

You need:

- A **Spring Boot 3.5** web application using Java 17 or later, with an existing Maven build. Spring Boot versions have different management and security defaults; consult the matching reference manual when using another major version.
- Access to the application's configuration and its container image build process.
- A Kubernetes cluster and `kubectl` configured for the correct context and namespace. The examples assume you can inspect Deployments and Pods; applying a Deployment requires additional permissions.
- An image registry accessible to your cluster. The sample image name is a placeholder, not a published image.
- A maintenance or test environment for the first rollout. Read the current Deployment and keep its manifest or Git revision before changing production.

Check the target cluster first. In particular, confirm the namespace and context before using any command that changes resources:

```bash
kubectl config current-context
kubectl get namespaces
kubectl get deployment -n demo
```

Replace `demo` with your namespace throughout the tutorial. If the Deployment already exists, export a copy of its current specification before editing it:

```bash
kubectl get deployment notifications-api -n demo -o yaml > notifications-api-before-probes.yaml
```

This backup is useful for comparison. For a production restore, prefer your version-controlled manifest or deployment tool rather than blindly reapplying an exported object that contains server-generated fields.

## 1. Add Spring Boot Actuator to the application

Add this dependency to the `dependencies` section of your existing `pom.xml`. Let your Spring Boot parent or BOM manage its version.

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-actuator</artifactId>
</dependency>
```

Keep the existing `spring-boot-starter-web` dependency if this is a Spring MVC API. You do not need a new controller or an external health-check library to expose the built-in availability states.

For a standalone local development run, use your application's Maven wrapper:

```bash
./mvnw spring-boot:run
```

In Windows PowerShell, use `.\\mvnw.cmd spring-boot:run`. If a local port or active profile is different, adjust later requests accordingly. The application must start successfully before the health endpoints can respond.

## 2. Configure probes on the main application port

Add the following to `src/main/resources/application.yml`, merging it with your existing configuration rather than introducing a second `management` key:

```yaml
server:
  port: 8080

management:
  endpoints:
    web:
      exposure:
        include: health
  endpoint:
    health:
      probes:
        enabled: true
        add-additional-paths: true
```

The `enabled` setting makes liveness and readiness health groups available during local development as well as in Kubernetes. Spring Boot can detect Kubernetes and enable the groups automatically, but an explicit value removes ambiguity when validating configuration outside the cluster.

With these settings, the default Actuator paths are:

- `/actuator/health/liveness`
- `/actuator/health/readiness`

The `add-additional-paths` setting also exposes **`/livez`** and **`/readyz`** on the main web server port. Those short paths are useful as Kubernetes HTTP probes.

Why use the main port? If you configure `management.server.port` separately, a healthy management listener might respond while the application's main listener is unable to accept connections. The additional paths exercise the main web infrastructure. They are not a substitute for end-to-end business transaction monitoring.

Only expose the health endpoint here. Avoid `management.endpoints.web.exposure.include: '*'` as a shortcut; other Actuator endpoints can expose sensitive operational information. If the application defines custom Spring Security filter chains, verify that the Kubernetes node can reach the intended health paths without opening unrelated application routes. Keep the health response as minimal as practical.

## 3. Verify the HTTP endpoints locally

Start your application with the updated settings, then issue these requests from a different terminal:

```bash
curl -i http://localhost:8080/livez
curl -i http://localhost:8080/readyz
curl -i http://localhost:8080/actuator/health/liveness
curl -i http://localhost:8080/actuator/health/readiness
```

For a healthy, fully started application, the endpoints should normally return HTTP 200 with a health status such as `UP`. The exact response body depends on health-details and security configuration. A 503 response can represent an unavailable health group; a 401 or 403 usually signals an access-control issue, not a failed health check.

If you receive a 404, check that Actuator is on the runtime classpath, the application is actually using the updated configuration and there is no custom context path or endpoint mapping. If you receive a connection error, verify the process and port before changing Kubernetes.

Do **not** simulate liveness failure by killing a production process merely to observe restarts. You can inspect probe configuration and events safely without creating a deliberate outage.

## 4. Add Kubernetes probes to the container

The following is a complete example Deployment for a disposable environment. Replace `registry.example.com/team/notifications-api:1.0.0` with an image you built and published, and adjust namespace and names to your existing manifests. If you already use Helm or Kustomize, add just the probe definitions to the managed template instead of applying a parallel Deployment.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: notifications-api
  namespace: demo
spec:
  replicas: 2
  selector:
    matchLabels:
      app: notifications-api
  template:
    metadata:
      labels:
        app: notifications-api
    spec:
      containers:
        - name: api
          image: registry.example.com/team/notifications-api:1.0.0
          ports:
            - name: http
              containerPort: 8080
          startupProbe:
            httpGet:
              path: /livez
              port: http
            periodSeconds: 10
            failureThreshold: 30
            timeoutSeconds: 2
          livenessProbe:
            httpGet:
              path: /livez
              port: http
            periodSeconds: 10
            failureThreshold: 3
            timeoutSeconds: 2
          readinessProbe:
            httpGet:
              path: /readyz
              port: http
            periodSeconds: 5
            failureThreshold: 3
            timeoutSeconds: 2
```

With `periodSeconds: 10` and `failureThreshold: 30`, the startup configuration provides approximately 300 seconds of failure budget. This is an **example**, not a universally correct timeout. Measure the slowest expected initialization and set the budget accordingly. The Kubernetes documentation describes the budget as the product of those two values; exact scheduling and timeout behavior also depend on kubelet execution.

The startup probe uses `/livez` so it does not unnecessarily wait on all readiness conditions. Once the startup probe has succeeded, Kubernetes begins applying the regular liveness and readiness checks. Before that success, those checks are held back.

The liveness example tolerates several consecutive failures rather than restarting immediately for one slow HTTP request. The readiness check runs more frequently and removes the pod from Service traffic after repeated failures. Tune those thresholds with measured startup and response times; overly aggressive settings can amplify transient CPU pauses, garbage collection or load spikes.

If you already have a Deployment, edit its existing container instead of replacing labels, replica count, resource requests, image pull settings or security context with this illustrative YAML.

## 5. Validate the manifest before rollout

Save the YAML as `notifications-api.yaml` in your deployment repository. Check the file and the cluster's current state first:

```bash
kubectl diff -f notifications-api.yaml
kubectl apply --dry-run=server -f notifications-api.yaml
```

These commands can require access to the cluster and an appropriate admission configuration. A server-side dry run validates the request without persisting the Deployment, but admission hooks and policies may still evaluate it. If your permissions do not allow server-side validation, use your team's existing manifest validation workflow.

When the changes are approved for your test environment:

```bash
kubectl apply -f notifications-api.yaml
kubectl rollout status deployment/notifications-api -n demo
kubectl get pods -n demo -l app=notifications-api
```

Wait for the rollout status rather than assuming that successful `apply` means the application is serving traffic. A newly created Deployment without the required image will fail to pull its image, and a Deployment with unready pods may not provide usable traffic. An HTTP health check does not validate registry access or Kubernetes permissions.

Inspect exactly what Kubernetes stored on the Deployment:

```bash
kubectl get deployment notifications-api -n demo -o yaml
kubectl describe deployment notifications-api -n demo
```

To see how the Service routes traffic, inspect the corresponding Service and EndpointSlices in your environment. The example Deployment intentionally does not create a Service, Ingress or public load balancer.

## 6. Diagnose a pod that never becomes ready

Start with observation instead of restarts:

```bash
kubectl get pods -n demo -l app=notifications-api -o wide
kubectl describe pod -n demo <pod-name>
kubectl logs -n demo <pod-name> -c api --tail=100
```

Replace `<pod-name>` with a real pod name returned by the first command. The angle-bracket placeholder is documentation, not text to paste literally.

Look for messages such as `Readiness probe failed`, `Liveness probe failed`, HTTP failure codes, timeouts or connection refusals. Their meaning depends on the probe path and application state:

| Symptom | Investigate first |
| --- | --- |
| HTTP 404 from `/livez` | Missing Actuator dependency, disabled additional paths, wrong context path or configuration profile |
| HTTP 401/403 | Custom Spring Security rules or proxy authentication blocking kubelet |
| Connection refused | Application is not listening on port 8080, incorrect container port or startup not complete |
| Readiness remains 503 | Spring Boot availability state, startup tasks and any custom readiness indicators |
| Liveness repeatedly fails | Main HTTP listener health, timeout too short, CPU starvation or event-loop/thread exhaustion |
| Pod restarts during slow startup | Startup failure budget and actual application initialization time |
| Service has no ready endpoints | Pod readiness, Service selectors and matching EndpointSlices |

Kubernetes probes connect to the pod over the network; they do not automatically pass through your Ingress or external load balancer. If the application depends on a path prefix added by the Ingress, do not automatically copy that public prefix into `httpGet.path`.

For a focused manual HTTP check, use port-forwarding from an authorized workstation:

```bash
kubectl port-forward -n demo deployment/notifications-api 18080:8080
```

In a second terminal:

```bash
curl -i http://localhost:18080/livez
curl -i http://localhost:18080/readyz
```

The command does not establish that every replica is healthy; port-forwarding normally selects a particular pod. Compare the result with the actual pod events and Deployment readiness.

## 7. Roll back if the rollout is unhealthy

If you updated an existing Deployment and it has a previous rollout revision, inspect history before using undo:

```bash
kubectl rollout history deployment/notifications-api -n demo
kubectl rollout undo deployment/notifications-api -n demo
kubectl rollout status deployment/notifications-api -n demo
```

`rollout undo` requires a usable previous revision. For a newly created Deployment or one managed by GitOps, revert the manifest change in the source repository and let the normal delivery controller restore the desired version. Confirm the resulting image and probe configuration after rollback. Do not treat an undo command as proof that traffic has recovered.

Revert the related `application.yml` probe settings only if they caused an application problem. Leaving additional health paths enabled can be acceptable when they follow your security policy; otherwise remove them in the same controlled application release.

## Common design mistakes and safer alternatives

**Using the general `/actuator/health` endpoint for liveness.** The general health endpoint can aggregate indicators that are unrelated to process liveliness. If a database check makes the global health endpoint fail, every pod might restart during a shared database incident. Use the dedicated liveness group.

**Pointing readiness at a dependency shared by every replica.** This can take every replica out of traffic simultaneously. A dependency-specific readiness indicator is appropriate only when routing to this instance truly cannot succeed and the recovery trade-off has been evaluated. Circuit breakers, retries with bounds and degraded-mode responses may be safer for some workloads.

**Sending probes to a separate management port.** This can hide failures on the application's real serving port. Prefer the additional `/livez` and `/readyz` paths when practical, or explicitly justify your management-port design.

**Treating readiness failure as a request for a restart.** Readiness deliberately makes a pod ineligible for Service traffic. Liveness, not readiness, requests restarts after repeated failures.

**Skipping a startup probe on a slow initializer.** A liveness check can fail while an application is still starting. A startup probe grants a separately configured initialization window without making liveness permanently lenient.

**Assuming 200 means the user journey works.** A health endpoint reports a configured availability state. It does not prove that authentication, business rules, queues, databases and downstream APIs all work end to end. Use synthetic transactions and monitoring separately when your reliability requirements call for them.

For another Spring Boot operational example, see [Deploy a Spring Boot microservice to AWS EC2 (Portuguese)](/blog/deploy-microservico-spring-boot-na-aws-ec2/). For application configuration failures that stop startup, see [Validate Spring Boot configuration properties](/en/tutorials/validate-configuration-properties-spring-boot/).

## Official references

- [Spring Boot 3.5 — Actuator endpoints and Kubernetes probes](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)
- [Kubernetes — Configure liveness, readiness and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Kubernetes — Deployment rollout and rollback](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)
