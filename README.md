# dsh-teamlead · 团队待办

DeepSeek Harness 的团队负责人薄胶水插件：组合复用市场插件，只补齐缺失的能力。

## 提供的 agent 工具

| 工具 | 作用 |
| --- | --- |
| `teamlead_task` | 管理「他人任务池」——别人欠你的活：负责人、截止日、状态、来源、追溯次数。支持 list / add / update / complete / chase / delete。 |
| `teamlead_import_minutes` | 从已装的 `dsh-meeting-memo` 读取某天纪要，抽出「### TODO」小节里的待办，供 Agent 分流归档。 |
| `teamlead_digest` | 生成他人任务池的工作日追溯摘要（逾期 / 今日到期 / 未设截止，按负责人汇总）。只读。 |
| `teamlead_notify` | 立即发送一封追溯摘要邮件（用插件配置的 SMTP），可用于手动触发或测试。 |

## 典型用法

1. 用户说「把今天的会议纪要待办整理一下」→ Agent 调 `teamlead_import_minutes` 拿待办。
2. Agent 判断哪些是自己的、哪些是别人的：
   - 自己的 → `personal_todo`（`dsh-quadrant-todo`，四象限）。
   - 别人的 → `teamlead_task add`（负责人、截止日）。
3. 每天工作日出提醒时，Agent 调 `teamlead_task list`（overdue=true）生成「谁欠我活」摘要；或直接看 `teamlead_digest`。

## 侧栏面板

侧栏新增「团队待办」入口：列出他人任务（负责人 / 截止 / 状态 / 追溯次数），可快速新增、追溯、完成、删除；与 Agent 工具读写同一份数据。

## 工作日追溯提醒（自动）

每个中国工作日早上自动发一封摘要邮件（「别人欠我的活」）。默认**关闭**，需在 `cordis.patch.yml` 的插件 `config` 里开启并填好 SMTP：

```yaml
- insert:
    - id: dsh-teamlead
      name: dsh-teamlead
      config:
        reminder:
          enabled: true
          time: '09:00'
          smtp:
            host: smtp.qq.com
            port: 465
            secure: true
            user: 你的QQ邮箱
            password: 你的QQ邮箱授权码（不是登录密码）
            from: 你的QQ邮箱
            to: 收件邮箱
```

- 中国工作日跟随调休：优先读 `dsh-quadrant-todo` 已维护的 `holidays.json`；读不到则退回周一至周五。
- 同一天只发一次（状态存在 `reminder.json`）。
- 授权码留空时不发送。

## 组合

- 语音转纪要 / 生成纪要：`dsh-meeting-memo`
- 四象限待办：`dsh-quadrant-todo`
- 笔记：`dsh-jianji`
- 邮件提醒：`dsh-email-notify`（事件驱动）；本插件自带 SMTP 发送用于追溯提醒
- 飞书导出：`dsh-plugin-lark-cli` + `dsh-lark-cli-skills`

## 数据

- 他人任务池：`%DSH_PROFILE_DIR%/data/teamlead/tasks.json`（普通 JSON，可备份/编辑）。
- 纪要读取路径沿用 `dsh-meeting-memo` 默认的 `$DSH_HOME/meeting-memo`；若你在会议纪要插件里改过 home，请同步设置环境变量 `MEETING_MINUTES_HOME`。
