---
title: Getting started
description: Deploy a13n Claw on A13n Service, create your first Claw, and verify end-to-end message delivery.
---

Deploy `a13n-claw` as a drop-in container image for A13n Service or install the Python wheel alongside a compatible `a13n-service` release, then configure your first Claw in Console.

## Option 1: Quickstart with Docker Compose

Install Docker and Docker Compose, then launch A13n Service with the official Claw image:

```bash
mkdir a13n-claw && cd a13n-claw
curl -fL https://raw.githubusercontent.com/converge-ai-labs/agent-foundation/main/deploy/docker/compose/a13n-service.yaml -o a13n-claw.yaml
A13N_SERVICE_IMAGE=ghcr.io/wh1isper/a13n-claw:latest docker compose -f a13n-claw.yaml up -d --wait --pull always
```

Open `http://127.0.0.1:8080` and create your administrator account. The Claw image sets `A13N_PLUGINS__BOOTSTRAP_ENABLED_APPS='["a13n.claw"]'`, so **Claw** is enabled automatically for the first organization and its AppDatabase migrations apply on startup.

## Option 2: Add Claw to an existing A13n Service

Claw and A13n Service share a minor compatibility line (for example, `a13n-claw 0.17.x` pairs with `a13n-service >=0.17.0,<0.18.0`).

- **Container deployments:** Replace your `ghcr.io/converge-ai-labs/a13n-service` image with `ghcr.io/wh1isper/a13n-claw:<version>` matching your Service minor line, keeping the same PostgreSQL, Redis, object storage, and `A13N_ENCRYPTION__KEY_FILE` configuration.
- **Python installations:** Install the wheel into the same environment as `a13n-service`:

```bash
uv pip install "a13n-claw>=0.17.0,<0.18.0"
```

If you are also upgrading Service, follow the [upgrade procedure](./operations.md#upgrading-a13n-service-and-claw) before restarting. After restarting Service, sign in as an organization administrator and enable **Claw** under **Organization settings → Apps**.

## Prepare workspace prerequisites

Before creating a Claw in a workspace, ensure three native Service resources are ready:

1. **A configured Model and Agent:** Add at least one model under **Models**, then create a Service Agent under **Agents** that uses it.
2. **A dedicated `builder` service account:** Under **Workspace settings → Service accounts**, create a dedicated service account with the `builder` role. Claw Control, Main, Workers, and Fresh Schedules run under this account.
   - If your Agent uses native Service MCP/app connections, open that service account's **Connection access** tab and grant only the connections the Claw needs.
3. **An Environment (or Environment template):** Prepare a persistent Linux Environment (such as a Docker sandbox template) with working shell execution. Claw automatically installs the official `gh` and `lark-cli` binaries on supported Linux Environments.

## Create your first Claw

1. Open **Claw** in the workspace sidebar and select **New Claw**.
2. Enter a name and select your **Agent** and **`builder` service account**.
3. Bind a **Project Environment** now (pick an existing instance or reserve one from a template), or finish binding later under **Settings → Project resources**.
4. Optionally bind a **Browser** (existing instance or reserved from a Browser provider) for Main.
5. Save the Claw. Claw creates a dedicated native **Memory Space** automatically and opens the Claw's **Overview** page.

## Connect a platform and verify

1. Open the Claw's **Connectors** tab and add a [Feishu / Lark](./lark.md) or [GitHub](./github.md) connector.
2. Save the connector, reopen it, and select **Check saved connection** to verify authentication.
3. Send a test message from an allowlisted user or submit a test payload through the [headless input API](./configuration.md#headless-operation).
4. Open **Deliveries** to confirm the message was accepted and follow the linked native **Thread** or **Run** to watch Main process it.
