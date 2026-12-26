# Dedicated bot setup

[简体中文](setup.zh-Hans.md) · [User guide](../README.md)

Use one dedicated bot and one workspace consumer per service. Start with a private test workspace, synthetic content and consenting test participants. Publish a privacy notice and an operator contact for access, abuse reports and deletion requests before taking any messages. Explain exactly who sees the inbox, the external audience of replies, retention and how to withdraw. Review the provider terms again before deployment.

## Discord

1. Create a dedicated [Discord application](https://discord.com/developers/applications) with a bot. Use the stable decimal **bot user ID** for the account. Keep the bot token only in the Aides account credential field. Never use a personal user token.
2. Use the [Gateway](https://docs.discord.com/developers/events/gateway) with a single shard. Keep the Interactions Endpoint URL empty on this new application. If it is already serving another integration, stop and choose a different bot. The host uses no privileged intents, ordinary message content or channel history.
3. Enable User Install with `applications.commands` for private commands. For server notifications an authorized server operator must also enable Guild Install with `applications.commands` and `bot`. Grant **View Channel** and **Send Messages** in the target text channel. Check permission overrides. No administrator grant is needed. Direct messages accept commands only. Threads and group DMs are unsupported. Anyone with access to the selected server channel may read a reply or notification.
4. Review the [global command definitions](discord-commands.json) against the [application command reference](https://docs.discord.com/developers/interactions/application-commands). With both installation types enabled, register each object individually on the dedicated application at `POST /applications/{application.id}/commands`. Check for name conflicts first. Do not bulk replace existing commands. For user-only installation use `integration_types: [1]` and leave sending disabled. Verify the four names and required options in Discord. Aides does not register commands.
5. Review the [developer policy](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy) and [app verification](https://support-dev.discord.com/hc/en-us/articles/23926564536471-How-Do-I-Get-My-App-Verified) before expanding a deployment. Configure the operator’s own terms, privacy and support links. Aides does not handle verification.

The host attempts an ephemeral acknowledgement within the [interaction window](https://docs.discord.com/developers/interactions/receiving-and-responding). An acknowledgement can precede storage. Only a **received** status with a receipt ID confirms inbox delivery. Expired interactions can lose their acknowledgement. Read the inbox before deciding what happened.

## Telegram

1. Create a dedicated bot with [BotFather](https://core.telegram.org/bots). Publish the operator’s privacy policy, intended purpose, retention, deletion route and contact. Review [bot developer terms](https://telegram.org/tos/bot-developers) and [content licensing](https://telegram.org/tos/content-licensing). This integration keeps both local and cloud AI processing off, including after consent to notifications.
2. Use the bot’s stable decimal user ID in the Aides account, separate from the bot handle, sender and chat. Enter the token only in the account credential field. Never log or share API request paths, which can contain this credential. Each participant must start a private chat with this bot.
3. Reserve the bot for a single [long-poll consumer](https://core.telegram.org/bots/api#getupdates). An existing webhook or a second consumer blocks reception. Choose another bot or have its owner resolve the conflict and reauthorize. Aides never removes a webhook or discards the backlog to solve a conflict. Group messages, bots, forwards, edits and ordinary text cannot submit a message.

## Operator checks

- Start with `bot.receive` in the selected Area. Verify the bot identity when requesting a code. Check the external sender and conversation ID with the intended user independently of the display name. A new code invalidates the previous proposal. Rebinding replaces that sender’s prior route to the same conversation on this bot, including across Areas, and clears the old inbox entries.
- Only add `bot.send` if required. Follow the [binding and notification example](../README.md#examples). Use a harmless status event. Check that a second approval for the same event cannot post twice. Verify the receipt, then test remote withdrawal and confirm that neither a notification nor a reply is available. Check both workspace clients after reconnecting.
- Keep workspace storage and its separate credential directory protected. Incoming text expires at most 24 hours after the platform timestamp. The encrypted host ledger also holds sender and chat IDs, delivery state, consent and subscriptions. See [permissions and deletion](../README.md#permissions). When a participant requests removal, unbind that sender, check the inbox again and explain how to manage any provider-side copy.
- If the bot or token is compromised, disable the source, revoke the token at the provider, review recent receipts and reauthorize with a new credential. Recheck all bindings. Do not keep old subscriptions alive across reconnection or a change of account.
