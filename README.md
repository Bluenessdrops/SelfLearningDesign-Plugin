# SelfLearningDesign for Codex

SLD 默认读取 [SelfLearningDesign 公开知识库](https://github.com/Bluenessdrops/SelfLearningDesign)，也可连接你自己的 GitHub 仓库。开始任务时核对版本，按任务阅读规范，修改后核对结构与画面。

**首次使用无需配置知识库或登录 GitHub。** 插件通过 Git 在线读取公开资料。安装包不含私人资料、私人仓库地址或访问令牌。

## 安装

准备支持插件的 Codex、Git 和 Node.js 18+，确保运行 Codex 的环境可直接执行 `node`、`git`。在终端运行以下两条命令。

```sh
codex plugin marketplace add Bluenessdrops/SelfLearningDesign-Plugin
codex plugin add sld@selflearning-design
```

打开新会话，使用技能选择器搜索 `sld`，选择 `sld:sld`。也可输入 `$sld:sld`。如已安装同名本地版，请只启用一个版本。

需要自动检查时，在 Codex 的 Hooks 设置中审阅并信任本插件的五个钩子。未启用钩子时，仍可按[制作流程](plugins/sld/skills/sld/workflow.md)手动检查。

## 直接试用

```text
$sld:sld 告诉我当前知识库和版本，再按适用规范评审这张设置页。
```

| 新任务开始时 | 本次使用的资料 |
| --- | --- |
| 没有本机配置 | 直接使用公开库，不尝试其他仓库 |
| 已配置且有权读取 | 优先使用已配置仓库及其清单 |
| Git 报告认证失败、拒绝访问或仓库不可见 | 提示切换，使用公开库和公开选读清单，保留原配置 |
| 网络异常、清单错误、版本锁定失败或公开库不可用 | 停止并报告问题 |

公开库有独立的资料快照和选读清单。使用公开库时，只能依据公开资料判断项目情况。若须严格限定本机配置库，可在个人 `profile.json` 中设置 `"publicFallback": false`。

## 连接自己的仓库（可选）

1. 准备一个自己有权访问的 GitHub 仓库。默认分支的根目录至少包含一份非空的 `AGENTS.md`，写清设计原则与资料入口。只连接你信任的资料源。
2. 确认本机 Git 能通过 HTTPS 读取该仓库。私有仓库使用自己的 Git 凭据管理器。不要把令牌写进聊天、仓库名或插件文件。
3. 在 Codex 选中 SLD，发送下面的第一句话，把 `OWNER/REPO` 换成自己的仓库名。连接成功后可以发送第二句。

```text
$sld:sld 帮我配置知识库 OWNER/REPO，核实版本后告诉我是否连通。
$sld:sld 用已确认的设计规范评审这张设置页，先列出判断依据。
```

也可进入插件的 `skills/sld` 目录运行 `node scripts/sld.mjs configure OWNER/REPO`。配置已存在时，命令会停止，避免覆盖自定义清单。

## 可选的阅读清单

在知识库根目录放置 `sld-plan.json`，按任务指定附加文档。下例读取通用文档，续做时补读指定章节，复核时再读验收要求。请换成仓库中的实际路径。

```json
{
  "base": ["guide.md"],
  "packs": {
    "extend": [["layout.md", [1, 3]]],
    "review": ["checklist.md"]
  }
}
```

章节从 1 开始，按 Markdown 二级标题 `## ` 的顺序编号。插件也会返回首个二级标题之前的文字。模块可选 `concept`、`extend`、`platform`、`ui`、`figma`、`component`、`assets`、`interaction` 和 `review`。缺少必读文件或章节时停止加载。未配置清单时，默认入口为 `AGENTS.md`。

## 更新与隐私

- 每个新任务重新核实默认分支，权限恢复后优先使用本机配置库。进行中的任务锁定已选来源和版本，避免中途混用。插件代码和知识库分别更新。
- 本地数据默认保存在 Windows 的 `%USERPROFILE%\Documents\Codex\SLD-User` 或其他系统的 `~/.local/share/selflearningdesign`。可将 `SLD_HOME` 指向个人专用的绝对路径。目录里的 `profile.json` 记录仓库名，可选的 `plan` 字段优先于仓库中的阅读清单。
- 本机保留浅层 Git 对象、资料快照和任务记录。不要将这个目录放进共享项目、公共仓库或安装包。撤销 GitHub 权限不会删除已下载的副本。仅授权可信人员。读取的片段会进入当前 AI 会话，请确认资料允许在此环境使用。
- 钩子只检查匹配的工具调用和任务状态，无法证明模型已理解每条规则。批量操作和最终交付仍需核对实际结果。

## 测试

在本仓库根目录运行 `node --test tests/plugin.test.mjs`。测试使用临时目录，不需要 GitHub 账号或真实知识库。
