---
title: Overview
description: Turn A13n Service agents into always-on assistants with a durable Inbox, connectors, schedules, and managed workers.
---

**a13n Claw** is an App for [A13n Service](https://github.com/converge-ai-labs/agent-foundation) that gives each assistant a durable Inbox, platform connectors, cron scheduling, and a shared persistent Project.

Every Claw runs on native A13n Service primitives: PostgreSQL stores the Claw Inbox and delivery history, Service workers execute Main and child Runs with checkpoint recovery, and A13n Console exposes every Claw alongside its native Threads, Runs, Traces, and Usage.

![a13n Claw architecture inside A13n Service](/images/a13n-claw-architecture.svg)

## How Claw works

1. **Events enter the durable Inbox.** Messages from Feishu/Lark, GitHub mentions, Main-mode schedules, worker reports, and HTTP API requests are deduplicated and stored in PostgreSQL.
2. **One persistent Main Thread coordinates work.** When new unread items arrive—or when the optional idle heartbeat fires—Main wakes, inspects unread previews with `claw_unread`, and opens the items it chooses with `claw_open`.
3. **Long tasks run in parallel.** Main delegates longer assignments to native asynchronous Worker Threads (named Workspace Agents or dynamic Worker models) and creates Fresh Scheduled Threads for isolated recurring jobs.
4. **Everything shares one Project.** Main and its workers share a persistent sandbox Environment (with official `gh` and `lark-cli` binaries), a dedicated Memory Space, and Controlled HTTPS Egress for platform credentials. Main can also bind an optional Browser.

## Where to go next

| Guide                                       | What you will learn                                                                    |
| ------------------------------------------- | -------------------------------------------------------------------------------------- |
| [Getting started](./getting-started.md)     | Launch Claw with Docker Compose or enable it on an existing A13n Service deployment    |
| [Console](./console.md)                     | Navigate the Claw directory, Overview, Deliveries, Connectors, Schedules, and Settings |
| [Main and workers](./one-thread.md)         | Understand the Inbox loop, Worker Threads, named vs. dynamic workers, and Shell review |
| [Feishu and Lark](./lark.md)                | Configure a Feishu/Lark bot long connection, allowlists, retries, and `lark-cli`       |
| [GitHub](./github.md)                       | Connect webhooks, Notifications polling, or external events, plus `gh` Project egress  |
| [Schedules and heartbeat](./schedules.md)   | Choose between Main Inbox schedules, Fresh Threads, and idle heartbeats                |
| [Configuration and API](./configuration.md) | Configure service accounts, credential encryption, egress, CLIs, and HTTP automation   |
| [Operations](./operations.md)               | Handle upgrades, backups, diagnostics, and security boundaries in production           |
