# dsh-teamlead · 团队待办

DeepSeek Harness 的团队负责人薄胶水插件：四象限管理任务、追溯他人待办、会议纪要待办提取、工作日邮件提醒、飞书多维表格（Base）同步。**跨端共享数据以飞书 Base 为准，本地只做缓存，手动同步。**

## 依赖（清晰标注）

| 类别 | 是否需要 | 说明 |
| --- | --- | --- |
| Node.js ≥ 22、DSH ≥ 0.2.2-rc.1 | 必需 | 运行环境。 |
| **`lark-cli`** | **飞书同步必需** | 由市场插件 `dsh-plugin-lark-cli` 提供（或系统 PATH 里有 `lark-cli`）。飞书 Base 的建表/拉取/推送全部经它完成。 |
| `dsh-meeting-memo` | 可选 | 仅在用「会议纪要待办导入」时需要；本插件不强制依赖。 |
| `dsh-quadrant-todo` | 不再需要 | 四象限/中国工作日能力已内置到本插件。 |
| `dsh-jianji` | 不再需要 | 笔记改走飞书文档。 |
| `dsh-email-notify` | 可选 | 本插件自带 SMTP 用于工作日报提醒；email-notify 用于审批/对话提醒。 |

> 本插件自身零 npm 运行时依赖；唯一的外部可执行依赖是 `lark-cli`（飞书同步时）。

## 提供的 agent 工具

| 工具 | 作用 |
| --- | --- |
| `teamlead_task` | 统一待办管理：`owner`（self/other）、`quadrant`（四象限）、`assignee`、`dueDate`、`status`、`source`、`chaseCount`。支持 list / add / update / complete / chase / delete。 |
| `teamlead_import_minutes` | 从已装的 `dsh-meeting-memo` 读取某天纪要，抽出「### TODO」小节里的待办，供 Agent 分流归档。 |
| `teamlead_digest` | 生成工作日的待办摘要（逾期 / 今日到期 / 未设截止，按负责人汇总）。只读。 |
| `teamlead_notify` | 立即发送一封摘要邮件（用插件配置的 SMTP），可用于手动触发或测试。 |
| `teamlead_sync` | 飞书 Base 同步：`refresh`（拉取并合并到本地）/ `init`（用 lark-cli 建表）/ `pull` / `push`（推送本地到飞书）。 |

## 飞书多维表格（Base）同步

侧栏「团队待办」面板：

- **四象限**：自己的任务按 重要且紧急 / 重要不紧急 / 紧急不重要 / 不重要不紧急 四格展示。
- **他人任务池**：按负责人分组，可追溯（+1 次）、完成、删除。
- **按钮**：`刷新(拉飞书)` 从 Base 拉取并合并、`同步到飞书` 把本地推到 Base、`初始化飞书表格` 用 lark-cli 自动建表。

初始化一次即可（`feishu_init`）：自动创建 Base 应用 + 表 + 10 个字段，把 `base_token`/`table_id` 记到 `feishu.json`。字段：标题、归属、负责人、四象限、截止日期、状态、备注、来源、追溯次数、本地id。

同步规则（手动、以飞书为准）：
- **刷新(拉)**：拉取 Base 全部记录，按 `本地id` 合并；飞书新增的导入本地。
- **同步到飞书**：本地有 `feishuRecordId` 的更新、没有的新建，回写记录 id。

## 典型用法

1. 「把今天的会议纪要待办整理一下」→ Agent 调 `teamlead_import_minutes` 拿待办。
2. 分流：自己的（quadrant=self）、别人的（owner=other，填负责人/截止）。
3. 每天工作日报时用 `teamlead_digest` 或侧栏「他人任务池」看「谁欠我活」。

## 工作日追溯提醒（自动）

每个中国工作日早上自动发一封摘要邮件。默认**关闭**，在 `cordis.patch.yml` 的插件 `config` 里开启并填好 SMTP（QQ 邮箱用授权码，不是登录密码）：

```yaml
- insert:
    - id: dsh-teamlead
      name: dsh-teamlead
      config:
        timeZone: Asia/Shanghai
        reminder:
          enabled: true
          time: '09:00'
          smtp:
            host: smtp.qq.com
            port: 465
            secure: true
            user: 你的QQ邮箱
            password: QQ邮箱授权码
            from: 你的QQ邮箱
            to: 收件邮箱
```

中国工作日优先读 `dsh-quadrant-todo` 维护的 `holidays.json`，读不到退回周一至周五；同一天只发一次；授权码留空不发送。

## 数据

- 任务缓存：`%DSH_PROFILE_DIR%/data/teamlead/tasks.json`（v2，含 owner/quadrant/feishuRecordId）。
- 飞书记忆：`%DSH_PROFILE_DIR%/data/teamlead/feishu.json`（base_token / table_id）。
- 提醒状态：`%DSH_PROFILE_DIR%/data/teamlead/reminder.json`。
- 纪要读取：`$DSH_HOME/meeting-memo`（可用 `MEETING_MINUTES_HOME` 覆盖）。

## 组合

- 语音转纪要 / 生成纪要：`dsh-meeting-memo`
- 飞书能力：`dsh-plugin-lark-cli`（提供 `lark-cli`）+ `dsh-lark-cli-skills`
- 审批/对话邮件提醒：`dsh-email-notify`（可选）
