---
title: Configuration reference
description: Complete field reference for Claw settings, Project resources, connectors, and schedules.
---

Every field below maps directly to the validated Pydantic schemas enforced by Claw's API and Console forms.

## Claw settings and Project resources

| Field                     | Type / Range                                              | Default  | Purpose                                                                                       |
| ------------------------- | --------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| `name`                    | `string` (1–128 chars)                                    | —        | Display name in the Claw directory                                                            |
| `agent_id`                | Service Agent ID                                          | —        | Agent pinned at creation for Main (update later with **Sync revision**)                       |
| `service_account_id`      | Workspace service account ID (`builder` role)             | —        | Automation identity shared by Control, Main, Workers, and Fresh Schedules                     |
| `environment_id`          | Service Environment ID (mutually exclusive with template) | `null`   | Bind an existing persistent Environment                                                       |
| `environment_template_id` | Environment template ID                                   | `null`   | Reserve a new persistent Environment from a template                                          |
| `browser_id`              | Service Browser ID (mutually exclusive with provider)     | `null`   | Optional existing Browser bound to Main                                                       |
| `browser_provider_id`     | Browser provider ID                                       | `null`   | Reserve an optional Browser for Main from a provider                                          |
| `heartbeat_seconds`       | `int` (`0`–`86400`)                                       | `300`    | Idle wait before waking Main; `0` disables heartbeat                                          |
| `unread_limit`            | `int` (`1`–`10000`)                                       | `500`    | Maximum unread items held in the Claw Inbox                                                   |
| `read_limit`              | `int` (`1`–`10000`)                                       | `3000`   | Maximum retained read items (also bounded by retention age)                                   |
| `worker_models`           | list (max 20) of `{ model, description }`                 | `[]`     | Additional Workspace models available to dynamic Worker Threads                               |
| `worker_agents`           | list (max 20) of `{ agent_id, alias, description? }`      | `[]`     | Named Workspace Agents Main can delegate to                                                   |
| `shell_review`            | `{ enabled, model, risk_threshold, instruction? }`        | disabled | Command review gate (`low`, `medium`, `high`, or `extra_high`; requires `model` when enabled) |

Claw also creates and records one native `memory_space_id` per Claw automatically.

## Feishu / Lark connector (`kind: "lark"`)

| Field                | Type / Values                                                                                                                   | Default                    | Purpose                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------- |
| `app_id`             | `string`                                                                                                                        | —                          | Feishu or Lark application ID                                                         |
| `bot_open_id`        | `string`                                                                                                                        | —                          | Bot `open_id` used to detect `@mentions` and ignore self-events                       |
| `domain`             | `"https://open.feishu.cn"` \| `"https://open.larksuite.com"`                                                                    | `"https://open.feishu.cn"` | Regional Open Platform API origin                                                     |
| `senders`            | `list[string]` (1–500)                                                                                                          | —                          | Permitted user `open_id` values, or `*` for all senders except the bot                |
| `direct_messages`    | `bool`                                                                                                                          | `true`                     | Accept 1:1 messages from allowed senders                                              |
| `groups`             | `list[string]` (0–500)                                                                                                          | `[]`                       | Group `chat_id` values where `@mentions` are accepted, or `*` for any group           |
| `unmentioned_groups` | `list[string]` (0–500)                                                                                                          | `[]`                       | Allowed group `chat_id` values exempt from `@mention`, or `*` for every allowed group |
| `event_types`        | subset of `im.message.receive_v1`, `im.chat.member.bot.added_v1`, `im.chat.member.user.added_v1`, `drive.notice.comment_add_v1` | all four                   | Subscribed Feishu/Lark event types handled by the connector                           |

Connector top-level fields: `name`, `kind`, `enabled` (`true`), `egress_primary` (`false`), write-only `credential` (App Secret), and `egress_environment_id` (required when `egress_primary` is `true`).

## GitHub connector (`kind: "github"`)

| Field                                   | Type / Range                                                                                                       | Default                    | Purpose                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `mode`                                  | `"external"` \| `"polling"` \| `"webhook"`                                                                         | `"external"`               | Intake transport mode                                                                                            |
| `bot_login`                             | `string` (required for `webhook`)                                                                                  | `null`                     | GitHub login used to match `@mentions` and ignore the bot's own events                                           |
| `principal_id`                          | Service account ID (required for `external`)                                                                       | `null`                     | Authorized caller for external event submissions                                                                 |
| `senders`                               | `list[string]` (1–500)                                                                                             | —                          | Allowed GitHub logins (case-insensitive; `*` allows all except the bot)                                          |
| `channels`                              | `list[string]` (0–500; required for `external` or if `require_mention` is `false`)                                 | `[]`                       | Exact, case-insensitive `owner/repository` names. When optional, an empty list leaves repositories unrestricted. |
| `api_url`                               | HTTPS origin or API base path                                                                                      | `"https://api.github.com"` | GitHub or GitHub Enterprise REST API base URL                                                                    |
| `poll_interval_seconds`                 | `int` (`15`–`86400`)                                                                                               | `60`                       | Minimum Notifications polling interval                                                                           |
| `initial_lookback_seconds`              | `int` (`0`–`2592000`)                                                                                              | `3600`                     | Initial lookback window on first poll                                                                            |
| `max_source_notification_delay_seconds` | `int` (`0`–`2592000`)                                                                                              | `86400`                    | Maximum age for newly created mention-reason issues/PRs                                                          |
| `mark_read`                             | `bool`                                                                                                             | `false`                    | Mark accepted GitHub notification threads read                                                                   |
| `require_mention`                       | `bool`                                                                                                             | `true`                     | Require a bot `@mention` in webhook intake. Set to `false` only in webhook mode with a repository allowlist.     |
| `webhook_events`                        | Nonempty subset of `issues`, `pull_request`, `issue_comment`, `pull_request_review`, `pull_request_review_comment` | All five                   | Webhook event families accepted by the connector. Subscribe to the same types in GitHub.                         |

Connector top-level write-only secrets: `credential` (GitHub PAT for polling, reactions, or Project egress) and `webhook_secret` (required for `webhook` mode).

## Schedules

| Field              | Type / Range                                                                          | Default  | Purpose                                                    |
| ------------------ | ------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------- |
| `name`             | `string` (1–128 chars)                                                                | —        | Schedule label in Console                                  |
| `prompt`           | `string` (1–32000 chars)                                                              | —        | Prompt delivered on each firing                            |
| `target`           | `"main"` \| `"fresh"`                                                                 | `"main"` | Route to Main Inbox or a fresh Service Thread              |
| `rule`             | `{"type": "cron", "expression": "...", "timezone": "..."}` or `{"type": "once", ...}` | —        | Recurring cron expression + IANA timezone or one-time rule |
| `lateness_seconds` | `int` (`60`–`86400`)                                                                  | `300`    | Maximum delay window for admitting a late firing           |
