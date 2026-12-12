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

- **统一四象限**：自己和他人的任务都按**对你的重要/紧急程度**分类。他人的任务可以是「重要且紧急」，不再单列他人任务池。
- **布局**：宽面板左侧日历/筛选、右侧四象限；面板变窄时自动上下排列，最窄时象限改单列。日历与筛选可折叠，任务长标题自动换行。
- **标记与操作**：显示「我自己」或「他人 · 负责人」、截止日期和追溯次数；可追溯（+1 次）、完成/取消完成、删除，也可在任务上直接调整象限。
- **兼容历史任务**：未设置象限的自己/他人任务都保留在「未分类」，通过任务上的象限下拉框归类，不自动改写历史优先级。
- **按钮**：`刷新` 重新读取本地缓存、`同步到飞书` 把本地推到 Base、`初始化飞书表格` 用 lark-cli 自动建表。拉取飞书数据使用 `teamlead_sync` 的 `refresh` / `pull`。

### 日期是什么意思？

- 新增栏的「截止日期（可选）」表示计划最晚完成的日期，不是创建日期；留空表示未设截止。
- 左侧日历及「当天 / 当月 / 当年」按**截止日期**筛选，不会修改任务。选「当天」只显示选中那天到期的任务，不包含其他日期的逾期任务或未设截止的任务。
- 今天未完成的任务，明天仍保留原截止日期并标记「已逾期」，**不会自动顺延到明天**，以免隐藏真实延误。已完成任务不标为逾期。
- 要查看所有尚未完成的任务（包括逾期、未来到期、未设截止），选择日期范围「全部」和状态「待办」。

初始化一次即可（`feishu_init`）：自动创建 Base 应用 + 表 + 10 个字段，把 `base_token`/`table_id` 记到 `feishu.json`。字段：标题、归属、负责人、四象限、截止日期、状态、备注、来源、追溯次数、本地id。

同步规则（手动、以飞书为准）：
- **刷新(拉)**：拉取 Base 全部记录，按 `本地id` 合并；飞书新增的导入本地。
- **同步到飞书**：本地有 `feishuRecordId` 的更新、没有的新建，回写记录 id。

## 典型用法

1. 「把今天的会议纪要待办整理一下」→ Agent 调 `teamlead_import_minutes` 拿待办。
2. 统一归档到 `teamlead_task`：自己的（owner=self）、别人的（owner=other，填负责人/截止），两者都填写 `quadrant`。
3. 每天工作日报时用 `teamlead_digest` 或侧栏四象限中带「他人」标记的任务看「谁欠我活」。

## 本地安装 / 更新

先保存工作并完整退出 DSH（包括托盘后台）。在仓库目录打包，再通过 DSH 自带的插件安装命令更新目标 profile（桌面版为 `desktop`）：

```powershell
npm pack
dsh plugin --profile desktop add "D:\Design\dsh-teamlead\dsh-teamlead-0.2.2.tgz"
```

若 `dsh` 未加入 PATH，可使用安装目录中的 `resources\runtime\cli\bin\dsh.cmd`。安装后重新打开 DSH，在插件管理中确认「团队待办」已启用。此过程不删除任务缓存或飞书配置，也不自动拉取/推送飞书。

若调整象限时报「未知接口」，确认实际启用的插件来源与安装位置一致，并重载宿主插件或完整重启 DSH；只刷新前端页面不能保证宿主接口已更新。

开发验证：`node --test`（无额外测试依赖）。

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
