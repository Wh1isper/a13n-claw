---
title: Schedules and heartbeat
description: Run recurring or one-time automation in Main Inbox or isolated Fresh Threads, plus idle heartbeat checks.
---

Claw supports three automation mechanisms: **Main Inbox schedules**, **Fresh Thread schedules**, and an optional **idle heartbeat**. Manage schedules from the Claw's **Schedules** tab, through the HTTP API, or directly from Main using the `claw_schedule*` tools.

## Main Inbox vs. Fresh Thread

| Target           | Execution context                                                         | Shared resources                                                                 | How results surface                                                     | Best for                                                                                                 |
| ---------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Main Inbox**   | Admits a prompt into Claw Inbox; Main handles it on its persistent Thread | Main's conversation history, Project Environment, Memory Space, optional Browser | Main acts directly or replies on platforms                              | Brief reminders, lightweight status checks tied to ongoing context                                       |
| **Fresh Thread** | Starts a new, independent Service Thread per firing                       | Current Project Environment, Memory Space, optional Browser                      | Calls `claw_report` to deliver summaries or questions into Main's Inbox | Heavy recurring jobs, daily audits, web scrapes, and reports that stay isolated from Main's chat history |

## Create and manage schedules

Each schedule defines:

- **Name & Prompt:** Descriptive title and the instructions delivered when the schedule fires.
- **Target:** `main` (Main Inbox) or `fresh` (isolated Thread per occurrence).
- **Rule:** Either a recurring 5-field **cron** expression with an IANA time zone (for example, `0 9 * * 1-5` in `Asia/Shanghai` or `UTC`) or a **one-time** timestamp.
- **Lateness allowance (`lateness_seconds`):** Window (`60`–`86400` seconds, default `300`) during which a delayed occurrence is still admitted after downtime.

From the **Schedules** tab in Console, you can edit prompts, timings, targets, and lateness windows, pause or resume rules, delete rules (stopping future occurrences while preserving past history), or select **Trigger now** to run an immediate test occurrence without shifting the regular cadence.

Open any schedule row to inspect its occurrence history—including scheduled time, admission status, lateness, and direct links to the exact native **Thread** and **Run**.

### Manage schedules from Main

1. Call `claw_schedules` to find the schedule ID. The list includes the next fire time and a short prompt preview. Filter by `enabled`, `target`, or `query` (a case-insensitive substring of the name or prompt). For another page, pass `next_cursor` with the same filters.
2. Call `claw_schedule_get(schedule_id)` for the exact prompt. If the prompt spans multiple pages, call again with `prompt_offset` set to `next_prompt_offset` until that value is `null`.
3. Call `claw_schedule_update` with the schedule ID and only the fields you want to change. For a small change in a long prompt, pass `prompt_edits` instead of `prompt`, for example `[{"old": "Send a weekly summary", "new": "Send a weekly summary with source links"}]`. Edits run in order. Use a unique `old` match or set `replace_all` explicitly.
4. Call `claw_schedule_occurrences(schedule_id)` to inspect recent run and delivery outcomes. Pass `next_cursor` to read older history, including after a schedule is deleted.

Use `claw_schedule` to create a schedule with `name`, `prompt`, and `rule` plus optional `target` and `lateness_seconds`. Create, update, and pause or resume all return a compact summary. Use `claw_schedule_get` when you need the exact prompt after a change.

### Resource binding behavior

- **Fresh Threads** resolve the Claw's current Project Environment and optional Browser at each firing, so rebinding Project resources applies automatically to later occurrences while earlier Runs retain their original captures.
- **Fresh Threads** share the Project Environment and Memory Space, and report back to Main via `claw_report`. Connector egress credentials belong to Main and shared Worker Sessions.
- **Idempotency:** When creating or triggering schedules through the HTTP API, send an `Idempotency-Key` header and reuse a key only for the exact same request payload.

## Idle heartbeat

The **heartbeat** wakes Main periodically while Main is idle (configured in seconds under **Settings → Inbox & Heartbeat**; set `0` to disable). Its timer runs independently from schedules.

When Main wakes on a heartbeat and finds no unread work or follow-ups due, it calls `finish_silently` to end the Run cleanly while leaving an inspectable Run record in Console.
