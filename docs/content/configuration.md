---
title: Configuration and API
description: Configure Project resources, service accounts, credential encryption, Controlled HTTPS Egress, CLI updates, and HTTP API automation.
---

Every setting available in Console is backed by authenticated A13n Service HTTP endpoints under `/api/v1/apps/a13n.claw/`.

## Project resources and service account

Each Claw runs under a dedicated workspace service account with the `builder` role (`read`, `run`, and `write` within the workspace). Claw Control, Main, Worker Threads, and Fresh Schedules all execute with this account's authority, while interactive operators keep their own Console permissions.

A Claw Project brings together three native Service resources:

- **Environment:** A persistent sandbox instance (selected directly or reserved from a template). Claw accepts Inbox deliveries even before an Environment is ready, and wakes Main once the Environment can execute.
- **Memory Space:** Created automatically when the Claw is saved and shared across Main, Worker Threads, and Fresh Scheduled Threads.
- **Browser (optional):** Selected from existing instances or reserved from a Browser provider for Main.

Start, stop, and lifecycle recovery for Environments and Browsers are native Service operations. Rebinding a Project resource applies to subsequent Runs; files and browser profiles stay with the original instance. Before changing the bound Environment, finish or cancel active or waiting Main and shared Worker Runs.

## Connector credentials

Configure Service credential encryption on both Control and Worker processes before saving any connector secrets:

- **Single host:** Set `A13N_ENCRYPTION__KEY_FILE` to a persistent volume path (for example, `/app/var/encryption.key`). Service generates the key automatically on first start.
- **Multi-host / HA:** Provide the exact same encryption key ring to every Control and Worker replica, and back up the key separately from PostgreSQL.

Claw stores connector secrets exclusively in Service's encrypted credential storage. If migrating from an older deployment that mounted secret files via `CLAW_SECRET_DIR`, save and verify credentials in Console before upgrading, then remove the file mounts.

### Controlled HTTPS Egress

To give Main and shared Worker Sessions authenticated access to `gh` or `lark-cli` without placing raw secrets inside the sandbox:

1. Select **Use for Project egress** (`egress_primary: true`) on one enabled connector per platform and pass the bound `egress_environment_id` (in the API).
2. Service initializes Controlled HTTPS Egress with a non-secret placeholder inside the sandbox and injects the real credential only on approved platform API headers at the egress proxy. Existing explicit egress destination policies remain in force.
3. For **Lark / Feishu**, Control exchanges the encrypted App Secret for a short-lived tenant token (`LARKSUITE_CLI_TENANT_ACCESS_TOKEN`).
4. For **GitHub**, the proxy injects `GH_TOKEN` into `gh` and GitHub HTTPS API calls. Standard Git HTTPS Basic authentication (`git push`) is separate from header substitution.
5. Replacing a credential for the same connector and host rotates the underlying Service credential in place. Clearing a credential, changing its host, or rebinding the Project Environment triggers revocation and requires reauthorization. To end provider access immediately, also revoke the token at GitHub or Feishu/Lark.

## Platform CLIs (`gh` and `lark-cli`)

Claw installs missing `gh` and `lark-cli` binaries automatically on supported Linux Project Environments (requiring `timeout`, `curl`, `tar`, `sha256sum`, and outbound HTTPS access to GitHub Releases).

Inspect the last probed CLI versions under **Settings → Project → Platform CLIs**. Selecting **Update CLIs** (or calling `POST /claws/{claw_id}/project/cli-update`) queues an upgrade for the next Main execution. When heartbeat is disabled and Main is idle, submit an Inbox item to start a Run that applies the queued update.

## Headless operation

All Claw endpoints use your A13n Service base URL, standard Service authentication (`Authorization: Bearer <token>` or Console session + CSRF), and the `X-Workspace-ID` header under `/api/v1/apps/a13n.claw/`.

### Endpoint summary

| Method & Path                                                         | Purpose                                                                                 |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /claws?q=&cursor=&limit=`                                        | List workspace Claws with compact activity summaries and optional name/ID search        |
| `POST /claws`                                                         | Create a Claw and its native Memory Space                                               |
| `GET /claws/{claw_id}`                                                | Fetch Claw overview, notices, and live Main state                                       |
| `PUT /claws/{claw_id}/settings`                                       | Update name, heartbeat, Inbox limits, workers, and Shell review                         |
| `PATCH /claws/{claw_id}/project`                                      | Bind or replace Environment and optional Browser                                        |
| `POST /claws/{claw_id}/agent-revision/sync`                           | Pin Claw to the Agent's current default revision                                        |
| `POST /claws/{claw_id}/project/cli-update`                            | Queue `gh` / `lark-cli` upgrade for the next Main Run                                   |
| `DELETE /claws/{claw_id}`                                             | Archive a Claw (stops intake and automation, retains history)                           |
| `POST /claws/{claw_id}/input`                                         | Submit `{ "content": "..." }` to the Inbox (send `Idempotency-Key`)                     |
| `GET /claws/{claw_id}/deliveries?inbox_state=`                        | List deliveries (`unread`, `read`, or `expired`)                                        |
| `GET /claws/{claw_id}/deliveries/{delivery_id}`                       | Inspect delivery payload, source metadata, and Thread/Run links                         |
| `GET /claws/{claw_id}/workers`                                        | List managed Worker Threads                                                             |
| `GET /claws/{claw_id}/usage`                                          | Fetch compact model usage summary                                                       |
| `GET / POST /claws/{claw_id}/connectors`                              | List or create Feishu/Lark and GitHub connectors                                        |
| `GET / PUT / DELETE /claws/{claw_id}/connectors/{connector_id}`       | Inspect, update, or delete a connector (omit `credential` to preserve; `null` to clear) |
| `POST /claws/{claw_id}/connectors/{connector_id}/check`               | Verify saved credentials and return secret-free diagnostics                             |
| `POST /claws/{claw_id}/connectors/{connector_id}/input`               | Submit verified external GitHub events                                                  |
| `GET / POST /claws/{claw_id}/schedules`                               | List or create Main and Fresh schedules                                                 |
| `GET / PUT / PATCH / DELETE /claws/{claw_id}/schedules/{schedule_id}` | Inspect, edit, pause/resume (`{"enabled": bool}`), or delete a schedule                 |
| `POST /claws/{claw_id}/schedules/{schedule_id}/trigger`               | Trigger an immediate occurrence (requires `Idempotency-Key`)                            |
| `GET /claws/{claw_id}/schedules/{schedule_id}/occurrences`            | List recorded schedule occurrences with Thread and Run links                            |

### Example: Submit input to a Claw Inbox

```bash
curl -X POST "https://service.example/api/v1/apps/a13n.claw/claws/${CLAW_ID}/input" \
  -H "Authorization: Bearer ${SERVICE_API_KEY}" \
  -H "X-Workspace-ID: ${WORKSPACE_ID}" \
  -H "Idempotency-Key: release-check-2026-12-07" \
  -H "Content-Type: application/json" \
  -d '{"content": "Verify release notes for v0.12.1 before tagging."}'
```

Consult your running A13n Service OpenAPI specification for complete request and response schemas, and see the [Configuration reference](./configuration-reference.md) for field constraints.
