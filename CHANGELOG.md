# Changelog

## Unreleased

### Added

- Preview the Discord and Telegram status widgets in three sizes using sample counts and connection states, even offline.

### Upgrade

- Use Aides 0.8.6 or later on the host and clients. Existing bindings and permissions stay unchanged.

## 1.0.0

### Added

- Receive Discord slash commands and Telegram private submissions in separately authorized Area inboxes with serviceGroups v1.
- Subscribe to short project or task updates, review individual replies and notifications, and check receipts from the workspace desktop or a paired client.
- Use English or Simplified Chinese, get setup guidance in Chat and track local counts and connection warnings in source-specific widgets.

### Security

- Bind each sender with a short-lived code and workspace approval. Grant receiving and sending separately. Revoke subscriptions, mute destinations, delete messages or remove a binding.
- Restrict external text to the encrypted inbox and native display. Suppress duplicate sends and preserve uncertain results for review.
