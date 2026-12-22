---
title: Operations
description: Run a13n Claw reliably in production—security boundaries, diagnostics, backups, and A13n Service upgrades.
---

Claw runs inside A13n Service processes and stores its state in Service's PostgreSQL database (`AppDatabase`), inheriting Service's role topology (`all`, `control`, `worker`), health endpoints (`/healthz`, `/readyz`), and checkpoint recovery.

## Access boundaries and secrets

- **Service account scope:** Assign each Claw a dedicated workspace service account with the `builder` role. Main, Workers, and Fresh Schedules run with that account's permissions, so grant only the native Service connections the Claw needs under **Connection access**.
- **Encrypted credentials:** Store Feishu/Lark and GitHub secrets in Claw connectors with Service credential encryption enabled (`A13N_ENCRYPTION__KEY_FILE` or a shared key ring across Control and Worker hosts). Keep tool accounts for third-party CLIs scoped to the Project Environment.
- **Shared Project state:** Main and its workers share files in the bound Environment and records in the Claw's Memory Space. Review existing grants and workspace files before binding a pre-existing Environment to a new Claw.

## Diagnostics and observability

Use [Console](./console.md) to trace any issue from arrival to execution:

1. **Connector health:** Check **Connectors** for Lark listener state (or App ID conflicts), GitHub polling timestamps, and **Check saved connection** diagnostics.
2. **Delivery and Inbox state:** Check **Deliveries** to verify whether an event was accepted, deduplicated, or rejected, and whether its Inbox item is `unread`, `read`, or `expired`.
3. **Execution and traces:** Follow the delivery, worker, or schedule occurrence link directly to the native **Thread**, **Run**, and **Trace** view.
4. **Platform reply verification:** Arrival, Inbox read, Run completion, and outbound platform messages are distinct steps. When an outbound CLI reply encounters a network error, inspect the Feishu/Lark chat or GitHub issue before retrying to avoid duplicate messages.

## Backup and restore

1. **Database:** Back up PostgreSQL (including Service tables and Claw's `app__a13n_claw_*` tables) together with the Service encryption key stored outside the database.
2. **Project state:** Preserve Environment volumes, Git repositories, and Browser profiles according to your Environment and Browser provider procedures.
3. **Post-restore verification:** Confirm Environment and Browser references resolve cleanly in **Settings**, run **Check saved connection** on each connector, and confirm no duplicate deployment shares the same Feishu/Lark App ID before re-enabling connectors.

## Upgrading A13n Service and Claw

Claw and A13n Service share a minor compatibility line (for example, Claw `1.1.x` runs on Service `>=1.1.0,<1.2.0`).

- Upgrade the container image (or wheel pair) to matching minor versions. Service applies Claw's AppDatabase migrations automatically on `all` or `control` startup.
- **Upgrading from Claw and Service 1.0.x to 1.1.0:** Back up PostgreSQL and the Service encryption key, pause admission, and drain active work before upgrading Control and Workers together. Service and Claw keep their existing database schemas. Envd stays on `1.0.0`; existing Docker Environments keep their images and require no replacement for this upgrade.
- **Upgrading from Service 0.25.0 to 1.0.1:** Back up PostgreSQL and the Service encryption key, pause admission, drain active work, and upgrade Control and Workers together. Service and Claw retain their existing database schemas. Start with Service `1.0.1`, which fixes Environment creation and Schedule submission failures.
  - **Envd:** Update independently managed daemons to `1.0.0` after draining work. New Docker Environments use the `1.0.0` sandbox image when the recipe leaves the image unset. Existing instances retain their resolved image. To move an existing Project to an updated image, preserve its files, update templates that pin the older image, recreate the affected instance, and [rebind the idle Project](./console.md#settings). Check controlled egress and connector credential injection on the replacement.
- **Upgrading from Service 0.24.0 to 0.25.0:** Back up PostgreSQL and the Service encryption key, pause admission, drain active work, and upgrade Control and Workers together. Service and Claw retain their existing database schemas.
  - **Independently managed HTTP Envd:** Upgrade the daemon to `0.12.1` after draining work. That daemon reports the Device and generation when a Session is missing or expired, giving Service the evidence it needs to recover. Updating the Python client does not update the daemon. Check the outcome of interrupted commands before retrying them.
  - **Existing Docker Environments:** New instances use the `0.12.1` sandbox image when the recipe leaves the image unset. Existing instances retain their resolved image. Back up or move Project files, update templates that pin an older image, and recreate the affected instances. [Rebind the Claw Project](./console.md#settings) when Main and shared Worker Threads are idle and pending native messages are cleared. Check controlled egress and re-enable connector credential injection as needed.
- **Upgrading from Service 0.23.1 to 0.24.0:** Back up PostgreSQL and the Service encryption key, pause Run admission, drain or resolve active and waiting Runs, and upgrade Control and Workers together. The Service migration head remains `8f99cb02db7a`, and Claw's AppDatabase schema is unchanged.
  - **Envd:** Service 0.24 uses EIP 1.0 with Envd Client 0.12. Upgrade independently managed daemons to Envd 0.12.0 before reconnecting them. For reverse WebSocket Environments, raise any custom `A13N_CLIENT_ENVIRONMENTS__MESSAGE_BYTES` value below 4096 to at least 4096 bytes before starting Service.
  - **Existing Docker Environments:** Instances retain their resolved image. Back up the Project files, update templates that pin older images, and replace instances that still use Envd 0.11.0 with instances based on 0.12.0. [Rebind the Claw Project](./console.md#settings) after Main and shared Worker Threads are idle and their pending native messages are cleared. Rebinding changes the Environment for future Runs; restore or move the files separately. Re-enable connector credential injection as needed and verify the replacement supports controlled egress.
- **Upgrading from Service 0.21.1 to 0.23.1:** Pause new Run admission, drain queued and active Runs, and resolve waiting Runs and pending approvals before stopping all old replicas. Automatic platform tool discovery now groups tools by toolset, so approvals targeting the former automatic `platform` group cannot resume after the upgrade. Back up PostgreSQL and upgrade Control and Workers together. Service migration `8f99cb02db7a` adds periodic workspace, Agent, and service account budgets; Claw's AppDatabase schema is unchanged. If your Agent instructions name MCP or Service connection tools explicitly, check those names before publishing a new Agent revision: [tool prefixes](https://github.com/converge-ai-labs/agent-foundation/blob/release/a13n-service-v0.23.1/docs/a13n-service/mcp.md#tool-names-and-prefixes) affect the names the model sees.
- **Upgrading from Service 0.19 to 0.21.1:** Pause new Run admission, drain queued and active Runs, and resolve waiting Runs before stopping all old replicas. Accepted Runs record the enabled App versions and require those versions to execute. Upgrade Control and Workers together. The Service migration (`c9c74204b25b`) builds three PostgreSQL history indexes concurrently; Claw's AppDatabase schema is unchanged. For custom deployments, set `A13N_SERVER__CONTROL_URL` to the internal Control endpoint for platform tools. The upstream Compose and Kubernetes defaults allow 420 seconds for graceful shutdown.
- **Upgrading across Service 0.16:** Use a maintenance window for the ordered Browser binding migration (`e098f5597208`). Close admission, drain active Runs, and stop all old `all`, `control`, and `worker` replicas before running the target version's migration. The migration changes the Thread–Browser primary key; pre-0.16 replicas assume one Browser row per Thread. Start only target-version replicas after migration.
- **Upgrading across Service 0.13:** Close admission, drain active Runs, and stop all old Service replicas before running the target version's migration. Start the new replicas after the migration. Review [Service's model pricing cutover](https://github.com/converge-ai-labs/agent-foundation/blob/release/a13n-service-v0.13.1/docs/a13n-service/upgrade-notes.md#model-pricing-cutover) for the new pricing defaults.
- **Upgrading across Service 0.12:** Service 0.12 removed the built-in Runloop provider. Before upgrading a Runloop-backed Claw, export any needed workspace files from the old Environment, provision a replacement Environment on a supported provider (such as Docker), and update the Claw's Project binding and Environment templates.
