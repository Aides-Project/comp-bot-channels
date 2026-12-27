# Bot Channels for Aides

[简体中文](README.zh-Hans.md) · [Set up a dedicated bot](docs/setup.md)

## Overview

Receive Discord slash commands or Telegram private submissions in an Area. Review a reply or a short status notification before it leaves the workspace. Start with either source. Each has separate credentials, contacts and permissions.

## Features

- Open **Discord inbox** or **Telegram inbox** on the host desktop or a paired client. Review pending bindings, inspect incoming text, delete messages and manage subscriptions. The host alone receives platform events.
- Enable the local status read and add **Discord status** or **Telegram status** in this Area. Open its heading to reach that inbox. Pending messages count retained submissions, excluding binding requests. The timestamp shows the receiver’s last update in local time. A dash means no update is available. Gap warnings may persist after reconnection. Only uncertain sends still visible to your account count. Zero cannot prove delivery.
- Use the Skill for guidance in Chat. Keep recipient choices and approvals in the native inbox. The guide works before connecting a bot. Keep binding codes, IDs and receipts in the inbox. The Skill has no access to messages or delivery operations.

## Getting started

The inbox preview shows setup instructions. In **Edit widgets**, preview Discord and Telegram separately at small (1×1), medium (2×1, the default) or large (2×2) size. These examples use fictional counts and connection states without reading either inbox. Open the installed inbox on a compatible client to bind a chat and review messages.

1. Follow the [operator guide](docs/setup.md). In Settings → Accounts, connect the dedicated bot using its stable numeric user ID and bot credential. Keep credentials out of Chat. Choose `bot.receive` for inbox access. Add `bot.send` separately to manage subscriptions and send.
2. Enable Bot Channels in the intended Area. Select that source and account, keep **Read inbox** available and allow only the other actions you need. The resource is fixed to `discord` or `telegram`. Leave the unused source off.
3. Request a one-time code in that source’s inbox. Within five minutes submit the matching command below in the intended conversation. Include the optional notification argument only with informed consent to replies and notices. Keep the code private.
4. Choose **Read inbox**. Check the Area, platform, bot, sender, chat, consent and any server ID against the intended destination before approving. A code alone cannot bind a chat. A new binding replaces the prior route for this sender and conversation on the bot, clearing its previous messages and subscriptions.
5. After confirmation, submit a new message. Read the inbox again. A receipt contains only status and an ID. Replies require live consent and a selected unexpired message. Write your own single line of plain text, up to 1,000 UTF-8 bytes without mentions, and check the audience before approval.

## Examples

Replace CODE with the ten-character code and UUID with your receipt ID.

| Action | Discord | Telegram |
| --- | --- | --- |
| Receive only | `/bind code:CODE` | `/bind CODE` |
| Also consent to approved sends | `/bind code:CODE notify:true` in a server text channel | `/bind CODE notify` |
| Submit text | `/deliver text:Ready for review` | `/deliver Ready for review` |
| Look up your own live receipt | `/receipt id:UUID` | `/receipt UUID` |
| Withdraw sending consent | `/unsubscribe` | `/unsubscribe` |

**“Tell my subscribed channel the project is complete.”** Choose **Read inbox**, then **Read subscriptions and receipts**. Under **Notifications**, filter **Eligible destinations** by project completion. If none qualify, verify consent and access. To subscribe, select a consenting destination, choose project completed, task completed or task failed, select the English or Simplified Chinese status template, then approve a duration of one hour, one day or seven days. This allows only the status field. It does not send anything automatically.

Check that the event actually happened. Choose the matching subscription and enter the stable business event ID using 1–96 ASCII letters, digits, hyphens or underscores. Use an opaque ID without personal details. Choose **Review notification**. Check the account, destination, audience and exact text such as “Project completed.” Only the approved status goes to the channel. Approve once and refresh receipts. **Sent** means the platform accepted it. Read status is unavailable.

## Requirements

Use Aides 0.8.6 or later with presentation 4, host service v1, ecosystemServices v2 and serviceGroups v1 on both ends. Both dedicated adapters must be supported by the build. Use an approved catalog in production. Provider approval remains pending.

Keep the workspace host online. Discord needs registered commands and Gateway access. Outbound messages require a server-installed bot with channel permissions. **Everyone with access to that text channel can see the message.** A Discord direct chat accepts commands only. Telegram requires a user-started private chat and an exclusive long-poll consumer. No component purchase is required. Check provider limits, terms and any operator costs separately.

## Permissions

External text is untrusted data. It cannot run tools, issue approvals, read the workspace or become a paired identity. Inbox contents stay out of Chat, model requests, training, general search and embeddings. The dedicated host ledger is encrypted separately from its key. A paired client may display authorized results. The inbox shows up to 50 recent messages at once. Delete reviewed items to reveal older ones.

Messages expire within 24 hours of platform submission. Delivery records and deduplication markers last up to 24 hours. Subscriptions last up to seven days. Bindings persist until removed or invalidated. Delete individual inbox entries or unbind the sender for local removal. **Mute** removes current subscriptions and stops outgoing messages. Unmuting requires new subscriptions. The sender can withdraw consent with `/unsubscribe`. Rebinding is required to grant it again. Disable the affected Area source or remove the account to stop reception. Revoke the credential separately at the provider. Manage remote copies at the provider or contact the bot operator.

If offline, check host connectivity and look for a gap warning. After a conflict or pause, have the operator resolve competing consumers or invalid credentials, reauthorize and bind again. If the target changes, refresh and review again. For **unknown**, check receipts and the destination before taking action. Never resend automatically or create a new ID to bypass duplicate protection. After a definitive rate limit, wait until the indicated time, then request fresh approval for the same event.

## Development

Use Node.js 24.12 or later. Set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in the [pinned tools checkout](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020). Use the CLI and SDK from that same revision. Verify host and client support separately. Before installation, check that `inspect` lists service v1, ecosystemServices v2 and serviceGroups v1 under hostRequirements.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect component
node "$AIDES_COMPONENT_CLI" validate component
node "$AIDES_COMPONENT_CLI" locales component
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/bot-channels-1.0.0.zip dist/bot-channels-1.0.0.zip.sha256
~~~

Set AIDES_DEBUG_SERVER to the absolute path of the matching debug AidesServer and run `node test/isolated.mjs dist/bot-channels-1.0.0.zip`. The test uses two temporary client identities on one loopback host. It registers synthetic receive-only connections without opening a platform session, approves inbox reads across clients, checks both widgets, then disconnects and uninstalls. Use the installed inboxes and widgets to review English and zh-Hans. Cover empty, denied and offline states, duplicate events, changed destinations, reauthorization and removal. Check the dedicated host panel separately from static previews. Keep the working installation if an upgrade fails.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Use synthetic identities and loopback transports. Record permission and behavior changes in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). Provider terms and rights in submitted content apply separately.
