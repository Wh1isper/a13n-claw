---
title: Console
description: Inspect Claw activity and follow the associated Service execution.
---

## Find a Claw

Open **Claw** in the workspace sidebar. Search the directory by name or ID, or use the table to compare Main status, unread items, connector and schedule counts, and the time of the latest Main activity. Open a row for its details, or use **Open Main Thread** to go directly to the native conversation.

## Overview

Select a Claw in the directory. **Overview** shows actionable Main and Project notices, Inbox counts, compact usage by model, recent deliveries, and managed workers. Hover over a compact total for its exact value. Open native **Usage** for broader inspection, or follow the exact Thread or Run to inspect execution. To submit a message, use a connector or the headless input API.

## Project setup

Workspace administrators select **New Claw** in the directory. After creation, **Settings** on that Claw configures the Inbox, heartbeat, and Project Environment and optional Browser. A stopped instance should be started in native Console; replace a missing or permanently failed instance in Project settings. An unconfigured Claw accepts messages but cannot start Main.

Choose named Worker Agents and dynamic Worker models in **Settings**. The Main Agent's model is also available to dynamic Workers. Enable **Shell review** to choose a review model, risk threshold, and optional instruction; flagged commands and review errors are denied. Source Agent permissions that already deny shell execution remain in force.

Before changing the Environment, finish or cancel active or waiting Main and shared Worker Runs and clear pending native Thread messages, then retry the change. Service updates every dynamic or shared Worker branch, including a Worker whose Environment was independently rebound; dedicated and none-policy branches stay unchanged. Files and browser profiles stay with the original resources. **Sync revision** picks up the Agent's current default revision for subsequent Claw admissions. Existing Run captures are unchanged; later fresh occurrences use current Project selections. **Archive Claw** stops intake and automation without deleting its native Threads, Runs, schedules, or Project resources.

## Deliveries

In **Deliveries**, search the delivery ID or preview, or filter by origin, admission result, and Inbox state: unread, read, or expired. Open a record to inspect its message, source metadata, and Main Thread or Run. Opening a delivery record does not mark the Inbox item read; Main marks it read when it opens the item. Delivery metadata rolls over after seven days or 3,000 entries. Inbox message retention follows its own limits.

## Connectors

Select **New connector** in the Claw’s **Connectors** tab to add GitHub or Lark. On Lark or Feishu, enable bot capability, enable the long connection, subscribe to `im.message.receive_v1`, grant bot send permissions, and publish the app version. Enter the App ID, App secret, bot open ID, and region in Claw. Add the bot to the groups where it should respond.

- **Allowed sender open IDs:** List specific open IDs, or enter `*` to allow anyone in your organization to use an internal-only app within its Lark or Feishu availability settings. Claw ignores the bot itself. For an externally shared app, use explicit open IDs if access must be limited to your organization: `*` accepts any identifiable sender the platform delivers.
- **Allowed group IDs:** List specific chat IDs, or enter `*` to allow group events and messages that @mention the bot in any group it has joined.
- **Groups that do not require mentioning the bot:** List specific allowed chat IDs. This field does not support `*`.

Save the connector, reopen it, and select **Check saved connection** to verify authentication. For Lark, **Listener** reports the observed long-connection state or a conflict with another connector using the same App ID; **Last received** records the last eligible event. Test intake with an allowlisted message and inspect its delivery and Main Run. The credential check does not send anything. To rotate the credential, enter a replacement; a blank field preserves the saved value. Use **Remove credential** to clear it or **Delete connector** to stop its intake. Select **Use for Project egress** to authorize this connector's credential for CLI-backed Project Sessions. A failed Main Run associated with a Lark message can produce a failure card; an allowed sender can use it to submit one retry while that Run remains the latest failed Main Run. For GitHub, see [GitHub intake](./github.md).

## Schedules

Open **Schedules** on the Claw to manage Main and Fresh Thread schedules. Both targets can be edited, triggered immediately, paused, resumed, or deleted. Filter by target and state; occurrence history links to the exact Thread and Run. See [Schedules and heartbeat](./schedules.md).
