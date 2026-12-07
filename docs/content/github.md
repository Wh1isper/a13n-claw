---
title: GitHub intake
description: Route GitHub webhooks, Notifications polling, or external events to Claw, and authorize gh CLI replies.
---

Claw supports three GitHub intake modes so you can run behind a firewall, receive real-time webhooks, or forward verified events from GitHub Actions.

## Choose an intake mode

| Mode                      | Inbound network required  | Credential required             | Best for                                           |
| ------------------------- | ------------------------- | ------------------------------- | -------------------------------------------------- |
| **Notifications polling** | Outbound HTTPS only       | Classic GitHub PAT              | Self-hosted servers behind NAT or private networks |
| **GitHub webhook**        | Public HTTPS endpoint     | Webhook secret (+ optional PAT) | Low-latency delivery on public deployments         |
| **External events**       | Authenticated Service API | Workspace service account       | GitHub Actions workflows or custom event routers   |

## Notifications polling

Use **Notifications polling** when your A13n Service deployment sits behind a firewall or private network:

1. Open your Claw's **Connectors** tab, select **New connector**, and choose **GitHub → Notifications polling**.
2. Save a classic GitHub personal access token with `notifications` and `repo` scopes.
3. Set **Allowed senders** (GitHub logins, matched case-insensitively; `*` permits any sender except the authenticated bot account).
4. Leave **Repositories** empty to scan every repository visible to the token, or list specific `owner/repository` names.
5. Configure **Initial lookback** (default `3600`s), **Poll interval** (default `60`s; lengthened automatically when GitHub sends a higher `X-Poll-Interval` header), and **Mark accepted notifications read**.
6. Save, reopen, and select **Check saved connection** to verify token access.

Claw scans issue and pull request notifications, admits comments that explicitly `@mention` the authenticated bot login, and admits newly created issues or pull requests whose notification reason is a mention within `max_source_notification_delay_seconds`. Each accepted event receives an eyes (`👀`) reaction as delivery feedback with automatic retry on transient errors. When the Inbox reaches its unread limit, the polling checkpoint holds its position and resumes once space opens.

Custom GitHub Enterprise API URLs must use HTTPS; pagination and subject links stay restricted to the configured origin without following redirects.

## GitHub webhooks

Use **GitHub webhook** for immediate push delivery:

1. In **Connectors → New connector**, choose **GitHub → GitHub webhook**.
2. Enter the **Bot login**, **Allowed senders** (`*` permits any sender except the bot), a **Webhook secret**, and optional **Repositories** (`owner/repository` list, or empty for all).
3. Optionally save a GitHub token to enable best-effort eyes reactions on accepted comments.
4. Save the connector and copy its generated **Webhook URL**.
5. In GitHub repository or organization settings, add a webhook pointing to that URL with `application/json` content type and the same secret, subscribing to:
   - Issue comments
   - Pull request review comments
   - Issues
   - Pull requests
   - Pull request reviews

Claw accepts supported events that explicitly `@mention` the bot login, matches repository and sender names case-insensitively, and deduplicates GitHub redeliveries by source event.

## External events

Use **External events** when GitHub Actions or an internal broker already validates events:

1. In **Connectors → New connector**, choose **GitHub → External events**, select the authorized workspace service account (`principal_id`), and configure repository (`channels`) and sender allowlists.
2. Submit verified events to:

```bash
curl -X POST "https://service.example/api/v1/apps/a13n.claw/claws/${CLAW_ID}/connectors/${CONNECTOR_ID}/input" \
  -H "Authorization: Bearer ${SERVICE_API_KEY}" \
  -H "X-Workspace-ID: ${WORKSPACE_ID}" \
  -H "Content-Type: application/json" \
  -d '{
    "event_id": "gh-comment-98412",
    "channel": "acme/platform",
    "sender": "alexchen",
    "content": "@acme-release-bot Please check migration parity on PR #421."
  }'
```

Include optional issue and comment identifiers in the payload to preserve exact reply targets for Main.

## Credentials and CLI replies (`gh`)

The GitHub token saved on a connector is independent from the Service API credential used by external event submitters.

To let Main run `gh` and GitHub HTTPS API calls inside the Project Environment without exposing the raw token to the sandbox:

1. Enable **Use for Project egress** on one enabled GitHub connector and confirm the bound Project Environment.
2. Service Controlled HTTPS Egress injects `GH_TOKEN` into approved GitHub API host headers using a non-secret placeholder inside the sandbox.
3. For standard Git HTTPS Basic authentication (`git push` / `git pull`), configure SSH keys or credential helpers inside your Environment template, since Git encodes placeholders before proxy header substitution.

See [Connector credentials](./configuration.md#connector-credentials) for encryption, rotation, and revocation rules.
