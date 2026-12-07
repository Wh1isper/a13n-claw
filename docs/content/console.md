---
title: Console
description: Manage multiple Claws per workspace, inspect deliveries, configure connectors and schedules, and follow native Runs.
---

A13n Console mounts Claw in the workspace sidebar under **Claw**. Every Claw page embeds directly into Console's navigation, permissions, and theme, and links straight to native Service Threads, Runs, and Usage.

## Claw directory

Open **Claw** in the workspace sidebar to compare every Claw in the workspace at a glance. Search by name or ID, check each Claw's Main status, unread Inbox count, connector and schedule totals, and the timestamp of the latest Main activity.

![Claw directory showing three Claws with status, unread counts, connectors, and schedules](/images/claw-directory.jpg)

Select any row to open its details, or select **Open Main Thread** to jump straight into the native conversation. Workspace administrators can select **New Claw** to create additional Claws in the same workspace.

## Overview

A Claw's **Overview** tab brings operational status into one view:

- **Actionable notices:** Highlights a failed latest Main Run, an unconfigured or unavailable Environment, or a broken Browser binding.
- **Main and Inbox summary:** Shows live Main status (`Running`, `Idle`, `Failed`, or `Not started`), unread Inbox count, and retained read history count with one-click filtered links to **Deliveries**.
- **Compact model usage:** Displays 7d / 30d / 90d token and cost totals grouped by model, with exact values on hover and a link to native **Usage**.
- **Recent deliveries and managed workers:** Lists the newest inbound items and active or recent Worker Threads, each linking directly to its native Service Thread and Run.

![Claw Overview showing Main status, Inbox counts, and recent deliveries](/images/claw-overview.jpg)

## Deliveries

Open **Deliveries** to inspect every inbound event received by the Claw. Search by delivery ID or message preview, or filter by origin (`lark`, `github`, `schedule`, `worker`, `api`), admission outcome, and Inbox state (`unread`, `read`, or `expired`).

Select any row to inspect the full payload, source metadata (channel, sender, event ID), and linked Main Thread or Run. Viewing a delivery record in Console leaves its Inbox state unchanged; Main marks an item `read` when it calls `claw_open`. Delivery metadata is retained for 7 days or up to 3,000 entries.

## Connectors

Open **Connectors** to manage Feishu/Lark and GitHub intake and credentials for the Claw.

![Claw Connectors tab listing Feishu and GitHub connectors](/images/claw-connectors.jpg)

From each connector's detail view, you can:

- **Verify credentials:** Save the connector, reopen it, and select **Check saved connection** to confirm API authentication without posting messages.
- **Monitor live intake:** Check **Last received** for the newest eligible event, and inspect **Listener** on Lark connectors for long-connection health or App ID conflicts.
- **Rotate or remove secrets:** Enter a new secret to rotate it, leave the secret field blank to preserve the saved value, or select **Remove credential** to clear it.
- **Authorize Project egress:** Enable **Use for Project egress** on one enabled connector per platform so `gh` or `lark-cli` inside the Project Environment authenticates through Controlled HTTPS Egress.

See [Feishu and Lark](./lark.md) and [GitHub](./github.md) for platform-specific setup.

## Schedules

Open **Schedules** to create, edit, pause, resume, delete, or trigger both **Main Inbox** and **Fresh Thread** schedules.

![Claw Schedules tab listing Main and Fresh Thread cron schedules](/images/claw-schedules.jpg)

Filter schedules by target (`Main`, `Fresh Threads`) or state (`Active`, `Paused`), and open any schedule to inspect its occurrence history and follow the exact native Thread and Run for each firing. See [Schedules and heartbeat](./schedules.md).

## Settings

Workspace administrators manage Claw configuration under **Settings**:

- **Inbox & Heartbeat:** Adjust the Claw name, idle heartbeat interval (`0` disables heartbeat), unread queue limit, and retained read history limit.
- **Workers & Delegation:** Select named Workspace Agents (with aliases and descriptions) and dynamic Worker models available to Main. Main's own model is always available to dynamic Workers.
- **Shell review:** Enable an automated command review model with a risk threshold (`low`, `medium`, `high`, `extra_high`) and optional policy instructions. Flagged commands and review errors are denied; Agent-level shell denials remain enforced.
- **Project resources & Platform CLIs:** Bind or replace the Project Environment and optional Browser, inspect the last probed `gh` and `lark-cli` versions, and queue **Update CLIs** for the next Main execution.
- **Agent revision & Archive:** Select **Sync revision** to pick up the Agent's current default revision for subsequent Runs, or **Archive Claw** to stop intake and automation while retaining existing native Threads, Runs, schedules, and Project resources.

### Changing the Project Environment

Before rebinding a Claw to a different Environment, finish or cancel active or waiting Main and shared Worker Runs and clear pending native Thread messages, then save the new binding. Rebinding updates dynamic and shared Worker branches for subsequent Runs; files and browser profiles stay with the original resources.
