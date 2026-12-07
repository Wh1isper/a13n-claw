# Container deployment

The `ghcr.io/wh1isper/a13n-claw` image extends the matching `ghcr.io/converge-ai-labs/a13n-service` base image, installs the published `a13n-claw` wheel and its verified runtime dependencies, and inherits Service's entrypoint, health check, port `8000`, and non-root `app` user.

## Quickstart

Run `a13n-claw` as a drop-in replacement for the Service image in any A13n Service Docker Compose or Kubernetes deployment:

```bash
curl -fL https://raw.githubusercontent.com/converge-ai-labs/agent-foundation/main/deploy/docker/compose/a13n-service.yaml -o a13n-claw.yaml
A13N_SERVICE_IMAGE=ghcr.io/wh1isper/a13n-claw:latest docker compose -f a13n-claw.yaml up -d --wait --pull always
```

- **First-time setup:** The image sets `A13N_PLUGINS__BOOTSTRAP_ENABLED_APPS='["a13n.claw"]'`, enabling Claw automatically when Service creates its first organization.
- **Existing organizations:** Enable **Claw** under **Organization settings → Apps** after upgrading the image. Service applies Claw's AppDatabase migrations during startup.

## Credentials and state

- Configure `A13N_ENCRYPTION__KEY_FILE` (or a shared key ring across Control and Worker replicas) before saving connector credentials in Console. Back up the encryption key separately from PostgreSQL.
- Save Feishu/Lark and GitHub credentials through Console or the Claw API so they stay encrypted in Service storage and out of container images.
- Project working files live in the bound Service Environment, while Inbox state, deliveries, schedules, and connector metadata live in Service's PostgreSQL database.

See [Operations](../../docs/content/operations.md) for upgrades, backups, and diagnostics.

## Local image verification

Build the wheel, Console bundle, and container image locally and run the non-root smoke test:

```bash
make build
make image-check
```

`make image-check` builds against the digest-pinned Service patch recorded in `deploy/docker/service-image.lock`. Main-branch `:dev` builds track the latest stable Service patch within the `pyproject.toml` minor range.
