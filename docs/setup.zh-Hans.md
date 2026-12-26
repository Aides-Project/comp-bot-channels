# 配置专用机器人

[English](setup.md) · [使用指南](../README.zh-Hans.md)

每个来源使用独立机器人，每个机器人只接一个工作区。先用隔离测试工作区、合成内容和知情同意的测试参与者验证。收件前先公开隐私声明和运营者联系方式，提供查阅、举报和删除渠道。写清谁能看收件箱、每次回复的外部受众、保存期限和退出途径。部署前再次核对平台条款。

## Discord

1. 在[开发者门户](https://discord.com/developers/applications)创建专用应用及机器人。账号主体填机器人用户的稳定十进制 ID。令牌只输入 Aides 账号凭据栏。禁止使用个人账号令牌。
2. 用单分片 [Gateway](https://docs.discord.com/developers/events/gateway) 接收交互。新应用的 Interactions Endpoint URL 留空。如果已有其他服务使用该入口，请换用专用机器人。宿主无需特权意图、普通消息正文或频道历史。
3. 私聊命令启用 User Install 和 `applications.commands`。要发服务器通知，须由有权者另行启用 Guild Install、`applications.commands` 和 `bot`。在目标文字频道授予查看频道及发送消息权限，核对频道单独设定的权限。无需管理员权限。私聊仅接受命令，不支持帖子串及群私聊。服务器频道中有查看权限的成员均可能看到回复和通知。
4. 按[官方应用命令文档](https://docs.discord.com/developers/interactions/application-commands)核对[四条全局命令](discord-commands.json)。两种安装方式都已启用时，经授权的运营者先核对同名冲突，再把每个对象分别注册到专用应用的 `POST /applications/{application.id}/commands`。不要批量覆盖已有命令。仅启用用户安装时设 `integration_types: [1]`，保持发送关闭。到 Discord 核对四条命令及各自必填参数。Aides 不自动代办注册。
5. 扩展使用前核对[开发者政策](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy)和[应用验证要求](https://support-dev.discord.com/hc/en-us/articles/23926564536471-How-Do-I-Get-My-App-Verified)。由运营者提供条款、隐私和支持链接并按需办理验证。

宿主会在[交互时限](https://docs.discord.com/developers/interactions/receiving-and-responding)内尝试私密应答。延迟应答可能早于收件入库。只有带投递编号的已收状态才证明进入收件箱。过期交互可能无法送达应答，请先核对收件箱。

## Telegram

1. 用 [BotFather](https://core.telegram.org/bots) 创建专用机器人。公开运营者隐私政策、用途、保存期限、删除渠道和联系方式。核对[机器人开发者条款](https://telegram.org/tos/bot-developers)和[内容许可](https://telegram.org/tos/content-licensing)。本组件始终关闭本地和云端模型处理，通知授权不会改变此限制。
2. Aides 账号主体使用机器人的稳定十进制用户 ID，注意与机器人用户名、发送者和会话 ID 区分。令牌只输入账号凭据栏。请求路径可能含令牌，禁止记录或转发。每位参与者需主动在私聊中启动机器人。
3. 为机器人保留唯一一个[长轮询消费者](https://core.telegram.org/bots/api#getupdates)。已配置 webhook 或存在其他消费者会阻止接收。请换机器人，或由所有者处理冲突后重新授权。Aides 不自动删除 webhook 或丢弃积压。群消息、机器人、转发、编辑和普通文本都不能投递。

## 运营者核验

- 在选定领域先启用 `bot.receive`，申请绑定码时验证机器人身份。通过独立渠道核实外部发送者和会话 ID，不能仅凭显示名。新码会使旧申请失效。确认改绑后，同一机器人、会话及发送者的原路由会被替换，包括在其他领域的绑定，并清退原收件记录。
- 有需要时才另启用 `bot.send`。按[通知示例](../README.zh-Hans.md#examples)用无敏感内容的状态事件验证。第二次审批同一事件不能重复发送。核对回执，测试远端退订并确认不能再发通知或回复。重新连接后在两台工作区客户端核对状态。
- 妥善保护工作区存储及独立凭据目录。来信自平台发送时间起最多保留 24 小时。宿主加密账本另存发送者和会话 ID、投递状态、同意记录与订阅。详见[权限与删除](../README.zh-Hans.md#permissions)。收到删除请求时解绑该发送者，再核对收件箱，解释平台一侧副本的管理方法。
- 如机器人或令牌泄露，禁用来源，在平台撤销令牌，核对近期回执后用新凭据重新授权。重新检查全部绑定。重新授权或换账号后应重新确认订阅。
