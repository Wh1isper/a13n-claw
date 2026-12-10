---
title: Feishu and Lark
description: Connect a Feishu or Lark bot over long connection, configure allowlists, handle failure retries, and authorize lark-cli replies.
---

Claw connects to Feishu (`https://open.feishu.cn`) and Lark (`https://open.larksuite.com`) using the platform's WebSocket long connection—no public webhook URL is required. Platform replies run inside the Project Environment through `lark-cli`.

## 1. Configure the Feishu / Lark app

In the Feishu or Lark Open Platform developer console:

1. Create a custom enterprise app and enable **Bot** capability.
2. Under **Permissions & Scopes**, grant the message receive, group read, and bot send scopes your assistant needs.
3. Under **Events & Callbacks**, select **Receive events through persistent connection (Long connection)** and subscribe to:
   - `im.message.receive_v1` (required for direct and group messages)
   - `im.chat.member.bot.added_v1` (optional)
   - `im.chat.member.user.added_v1` (optional)
   - `drive.notice.comment_add_v1` (optional, for Drive document comments)
4. To enable the **Retry** button on failure cards, open **Events & Callbacks → Callback Configuration**, select **Receive callbacks through persistent connection (Long connection)**, and subscribe to `card.action.trigger`.
5. Publish an app version so permissions, event subscriptions, and callback subscriptions take effect.
6. Copy the **App ID**, **App Secret**, and the bot's **`open_id`**.

## 2. Add the connector in Claw

1. Open your Claw in Console and go to **Connectors → New connector**.
2. Choose **Lark / Feishu** and fill in:
   - **App ID** and **App Secret**
   - **Bot open ID** (`ou_...`, used to recognize `@mentions` and ignore the bot's own messages)
   - **Region / Domain**: Feishu (`https://open.feishu.cn`) or Lark (`https://open.larksuite.com`)
   - **Allowed senders**: list of permitted user `open_id` values, or `*` to allow all identifiable senders the app receives from (always excluding the bot itself). For an internal-only enterprise app, `*` follows your Feishu/Lark app availability scope; for externally shared apps, list explicit `open_id` values to restrict access.
   - **Direct messages**: enable or disable 1:1 chats with allowlisted senders
   - **Allowed groups**: list of group `chat_id` values (`oc_...`), or `*` to allow any group the bot has joined. Group messages require an `@mention` by default.
   - **Unmentioned groups** (optional): enter allowed group IDs, or `*` to receive messages without an `@mention` in every allowed group. The sender and group allowlists still apply.
3. Save the connector, reopen it, and select **Check saved connection** to confirm credentials authenticate cleanly.
4. Add the bot to each allowed group in Feishu or Lark.

## 3. Monitor connection health and intake

- **Listener status:** Displays the live WebSocket connection state (`connected`, reconnecting, or an App ID conflict if two enabled connectors share the same App ID).
- **Last received:** Records the timestamp of the latest eligible inbound event.
- **Attachments and thread context:** Claw normalizes text, rich post content, image/file attachment keys, reply targets (`reply_to` / `root_id`), topic IDs, and a snapshot of recent group context so Main can respond accurately in-thread.
- **Drive comments:** `drive.notice.comment_add_v1` events use a synthetic conversation identifier (`drive/<file_token>`) and are screened by allowed senders independently of group allowlists.

## 4. Failure-card retries

When a Main Run triggered by a Feishu/Lark message fails, Claw can post a failure card to the conversation. An allowed sender can trigger one retry directly from that card while the failed Run remains the latest Main Run.

## 5. Enable CLI-backed replies (`lark-cli`)

Claw installs the official `lark-cli` binary into supported Linux Project Environments automatically. To let Main reply without placing your App Secret inside the sandbox:

1. Select **Use for Project egress** on one enabled Feishu/Lark connector and confirm the bound Project Environment.
2. Claw exchanges the encrypted App Secret in Control for a short-lived tenant access token and injects `LARKSUITE_CLI_TENANT_ACCESS_TOKEN` through Service Controlled HTTPS Egress on approved Feishu/Lark API hosts.
3. For tools or skills that need user-scoped or pre-seeded `lark-cli` profiles inside the sandbox, configure them separately in your Environment template.

See [Connector credentials](./configuration.md#connector-credentials) for encryption, rotation, and revocation details.
