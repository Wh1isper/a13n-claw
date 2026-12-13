---
title: Main and workers
description: Understand Claw's persistent Main Thread, durable Inbox loop, asynchronous Worker Threads, and Shell review.
---

Each Claw coordinates work through one persistent **Main Thread** while offloading long-running or specialized tasks to native asynchronous **Worker Threads** and isolated **Fresh Scheduled Threads**.

## The Inbox loop

When an event arrives from Feishu/Lark, GitHub, a Main schedule, a worker report, or the HTTP API:

1. Claw persists the delivery and Inbox item in PostgreSQL.
2. If Main is idle, Claw wakes the Main Thread (once a Project Environment is bound).
3. Main calls `claw_unread` to inspect brief previews of pending items. If `has_more` is true, it can handle some items and list again.
4. Main calls `claw_open(item_id)` for each item it chooses to handle. The first open marks it `read` and triggers any platform read feedback. For long messages, Main reopens the same item at `offset=next_offset` until `next_offset` is `null`.
5. Main handles Inbox and schedule management, quick lookups, small edits, and straightforward replies directly. It delegates multi-step, long-running, or parallelizable work to native asynchronous Workers.

Pages can end early to fit the tool result budget; continue from the returned offset. Bearer credentials are masked in place, so offsets still refer to the original text. An oversized `source` prioritizes reply-routing fields and attachment references, and carries `claw_source_truncated: true` when some metadata was omitted.

Because opening an item and replying to a user are distinct actions, Main can batch related updates, wait for worker reports, and send a single concise platform reply.

## Built-in Claw tools

Only Main gets the Inbox and schedule tools. It uses them directly without delegating management or opening Console. Fresh Scheduled Threads use `claw_report` to pass results back to Main.

| Scope        | Tool                        | Purpose                                                                     |
| ------------ | --------------------------- | --------------------------------------------------------------------------- |
| Main         | `claw_unread`               | List unread Inbox previews without marking items read                       |
| Main         | `claw_open`                 | Open a retained Inbox item by ID and mark an unread item read               |
| Main         | `claw_schedule`             | Create a `main` or `fresh` schedule (cron or one-time)                      |
| Main         | `claw_schedules`            | Find compact schedule summaries with filters and cursor pagination          |
| Main         | `claw_schedule_get`         | Read schedule details and the exact prompt, continuing by offset as needed  |
| Main         | `claw_schedule_occurrences` | Inspect recent occurrences and their outcomes                               |
| Main         | `claw_schedule_enabled`     | Pause or resume a schedule                                                  |
| Main         | `claw_schedule_update`      | Change only the specified fields or replace exact text inside a long prompt |
| Main         | `claw_schedule_delete`      | Stop future occurrences while retaining recorded history                    |
| Main         | `claw_schedule_trigger`     | Trigger a schedule immediately without shifting its next scheduled time     |
| Main         | `finish_silently`           | End a quiet heartbeat Run cleanly when no follow-up or user reply is needed |
| Fresh Thread | `claw_report`               | Send a progress update, final result, or question back into Main's Inbox    |

## Delegating to Worker Threads

Main delegates longer or parallelizable tasks to Service's native asynchronous child Threads. Workers share the Claw's Project Environment and Memory Space, and their messages and results return to Main's native Service Thread Inbox.

Configure two kinds of workers under **Settings**:

- **Named Worker Agents:** Bind existing Workspace Agents under explicit aliases (for example, `reviewer`, `researcher`, `debugger`). Named workers keep their own instructions, model, and configured subagents.
- **Dynamic Worker models:** Allow Main to spawn ad-hoc workers pinned to specific Workspace models (for example, a fast model for triage or a stronger reasoning model for code fixes). Main's own model is always permitted for dynamic workers.

Main owns external user replies; workers focus on execution inside the shared Project and report results back to Main. If Main binds an optional Browser, that Browser belongs to Main and stays unbound on child Worker Threads.

## Guardrails and autonomous execution

- **Non-interactive execution:** Main and Worker Threads automatically deny interactive approval or human-input prompts so background automation completes or reports back through platform channels without stalling indefinitely.
- **Shell review:** Enable **Shell review** in **Settings** to screen shell commands with a designated review model, a risk threshold (`low`, `medium`, `high`, or `extra_high`), and optional custom review instructions. Commands flagged above threshold—or any review evaluation error—are denied before execution.
- **Pinned Agent revisions:** Claw pins the Agent revision at creation time. Update an Agent safely in Console and select **Sync revision** in Claw settings (or call the sync API) when you are ready for later Claw Runs to adopt the new default revision.
