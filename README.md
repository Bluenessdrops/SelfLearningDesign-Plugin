# SelfLearningDesign · SLD

**简体中文** · [English](README.en.md) · [GPL-3.0-only](LICENSE)

把同一套设计规范用在 Codex、Google Antigravity（AGY）和 DeepSeek Harness（DSH）。SLD 按任务选读资料，记录制作前的约束，修改后核对结构和画面。新用户默认读取 [SelfLearningDesign 公开库](https://github.com/Bluenessdrops/SelfLearningDesign)，无需 GitHub 账号。

## 复制到当前客户端

点击代码块右上角的复制按钮，把下面这段话粘贴到 **Codex、Google Antigravity 或 DeepSeek Harness** 的对话框里发送即可。

```text
帮我安装这个插件：
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

自动识别当前客户端，按照 README 完成对应版本的安装，
检查技能和 Hooks 是否正常加载，并验证知识库连接。
```

无需提供密码或令牌。遇到授权或信任提示时，请亲自确认。若客户端无法运行命令，请按[手动安装步骤](#按客户端安装)操作。

<details>
<summary>展开查看详细安装提示词（适合升级或保留已有配置）</summary>

```text
请为当前客户端安装或更新 SelfLearningDesign（SLD），仓库是 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin 。先核实当前客户端、Git 和 Node.js 18+，阅读仓库 main 分支 README 的对应安装步骤，只处理本客户端，保留已有知识库配置和其他插件。
• Codex 用官方插件市场命令安装 sld@selflearning-design，已有市场则先刷新。
• Google Antigravity 用干净的仓库副本执行 node install.mjs agy。
• DeepSeek Harness 优先通过内置插件管理器安装这个 GitHub 仓库的原生插件。若只能使用桌面端外部命令，请给出我退出应用后可直接粘贴的一条命令，不要替我退出。不要自动退回仅技能版。
安装后检查版本、技能 sld 和钩子状态。遇到信任或授权界面请让我亲自确认。仅用临时 SLD_HOME 做公开库连接测试，不读个人资料，不画图。告诉我如何在新会话调用，以及还有哪些步骤未验证。
```

</details>

首次使用需要 Git、Node.js 18+ 和 GitHub HTTPS 访问能力。设计软件和生图工具由客户端提供，SLD 不安装也不授权这些工具。同一系统账号默认共用 SLD 资料配置，使用新客户端前请确认它可以处理这些资料。需要分开时，先给客户端设置独立的 `SLD_HOME` 绝对路径。

| 客户端 | 完整安装 | 新会话试用 |
| --- | --- | --- |
| Codex | GitHub 插件市场 | 选择 `sld:sld`，或输入 `$sld:sld` |
| Google Antigravity | 原生插件目录 | 在有工作目录的会话里选择 `/sld` |
| DeepSeek Harness | 原生插件包 | 输入 `请用 SLD 评审这张图`，或从技能列表选 `sld` |

## 更新已安装的插件

把下面这段话发给原来安装 SLD 的客户端。

```text
请检查当前客户端安装的 SLD 版本，按下面仓库的 README 更新到 main 分支最新版。
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

只更新当前客户端，保留我的知识库配置和其他插件。更新后核对实际加载的版本、技能和 Hooks。
如果需要我退出应用、重启或确认信任，请告诉我具体操作，不要代替我确认。
```

| 客户端 | 手动更新 |
| --- | --- |
| [Codex](#codex) | 刷新市场，再执行插件安装命令。新开会话，检查待确认的钩子。 |
| [AGY](#google-antigravityagy) | 在新的空目录里按下方步骤克隆最新版并重跑安装器。重新打开工作区。 |
| [DeepSeek Harness](#deepseek-harnessdsh) | 在插件管理器中对 SLD 选择更新，重启应用。通过命令行安装的用户可按下方说明更新。 |

可对照 [Codex 和 AGY 的版本号](plugins/sld/plugin.json) 或 [DeepSeek 包版本号](package.json)。仅更新知识库文档时，开启新任务即可，无需更新插件。

## 按客户端安装

### Codex

在终端运行以下命令。已添加市场的用户跳到下一组。

```sh
codex plugin marketplace add Bluenessdrops/SelfLearningDesign-Plugin
codex plugin add sld@selflearning-design
```

从旧版升级时刷新市场并安装新版。

```sh
codex plugin marketplace upgrade selflearning-design
codex plugin add sld@selflearning-design
```

在 [Hooks 设置或 CLI 的 /hooks](https://learn.chatgpt.com/docs/hooks) 中审阅 SLD 的 5 个钩子，再决定是否信任。升级后检查有无待确认项。旧版 `sld-local` 与新版只启用一个。新建会话后再选择技能。

### Google Antigravity（AGY）

在一个空目录中执行以下命令。安装器把技能与原生钩子放到 [个人插件目录](https://antigravity.google/docs/plugins/) `~/.gemini/config/plugins/sld`。无需单独安装 agy CLI。

```sh
git clone --depth 1 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin.git
node SelfLearningDesign-Plugin/install.mjs agy
```

在 Customizations 的 Installed 中检查 SLD 和钩子，重新打开工作区并新建会话。确保 AGY 能调用 `node`。更新时在干净的最新副本中重跑安装器。相同版本可重复执行，更新前会保留上次安装的备份。遇到已有同名目录、手动改动或符号链接时停止，不会覆盖旧文件。

### DeepSeek Harness（DSH）

优先使用内置插件管理器，把下面的包地址粘贴到支持 GitHub 来源的安装框，审阅后安装并重启对应应用。仓库根目录提供原生 DSH 插件包，包含技能和工具检查，不需要另装 Codex 桥接插件。

```text
github:Bluenessdrops/SelfLearningDesign-Plugin#main
```

也可使用命令行。[桌面端要求](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md#bundled-command-runtime)先启动过应用并完全退出，再用桌面版自带的 `dsh` 执行。桌面应用开着时请勿直接写入它的配置。

```sh
dsh plugin --profile desktop add github:Bluenessdrops/SelfLearningDesign-Plugin#main
```

Windows 默认安装位置下，若终端找不到 `dsh`，可直接在 PowerShell 运行这一行。

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "github:Bluenessdrops/SelfLearningDesign-Plugin#main"
```

[CLI 用户](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/cli/reference/README.md)把 `desktop` 替换为实际使用的配置名，例如 `web` 或 `headless`。若包下载失败，可在固定位置克隆仓库，把命令最后的地址改为本地目录 `./SelfLearningDesign-Plugin`，保留该目录。不要使用不兼容版本的强制安装选项。

<details>
<summary>只能安装普通 Skill 时（无自动拦截）</summary>

在新的仓库副本里执行 `node install.mjs dsh-skill`，把普通技能安装到 `$DSH_HOME/skills/sld`，默认是 `~/.dsh/skills/sld`。此方式仅提供手动流程。不要在同一环境中与原生插件同时安装。

</details>

通过命令行安装的 DeepSeek 插件可以在关闭对应客户端后更新。将 `desktop` 换成当初使用的配置名。如果使用的是本地目录链接，在原目录运行 `git pull --ff-only` 后重启。

```sh
dsh plugin --profile desktop update dsh-selflearning-design
```

## 检查是否装好

开一个新会话，选择上表的技能，粘贴这句。

```text
请用 SLD 只做连接检查。告诉我实际资料来源和提交版本。检查是否收到本次 SLD 的会话参数。不要展示文档原文，不要生成图片或修改设计。
```

首次使用应显示公开库名与提交号。已配置自选仓库的用户会看到实际选中的来源。能读取资料只说明连接正常。自动检查还需钩子已加载、具备执行权限并匹配工具名。没有钩子时按[制作流程](plugins/sld/skills/sld/workflow.md)手动记录。

## 知识库选择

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
3. 在客户端选中 SLD，发送下面的第一句话，把 `OWNER/REPO` 换成自己的仓库名。连接成功后可以发送第二句。

```text
请用 SLD 帮我配置知识库 OWNER/REPO，核实版本后告诉我是否连通。
请用 SLD 按已确认的设计规范评审这张设置页，先列出判断依据。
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

章节从 1 开始，按 Markdown 二级标题 `## ` 的顺序编号。插件也会返回首个二级标题之前的文字。模块可选 `concept`、`extend`、`platform`、`ui`、`figma`、`component`、`assets`、`interaction` 和 `review`。缺少必读文件或章节时停止加载。公开库内置了基于公开文档路径的选读清单。其他仓库未配置清单时，默认入口为 `AGENTS.md`。

## 更新与隐私

- 每个新任务重新核实默认分支，权限恢复后优先使用本机配置库。进行中的任务锁定已选来源和版本，避免中途混用。插件代码和知识库分别更新。
- 本地数据默认保存在 Windows 的 `%USERPROFILE%\Documents\Codex\SLD-User` 或其他系统的 `~/.local/share/selflearningdesign`。可将 `SLD_HOME` 指向个人专用的绝对路径。目录里的 `profile.json` 记录仓库名，可选的 `plan` 字段优先于仓库中的阅读清单。
- 本机保留浅层 Git 对象、资料快照和任务记录。不要将这个目录放进共享项目、公共仓库或安装包。撤销 GitHub 权限不会删除已下载的副本。仅授权可信人员。读取的片段会进入当前 AI 会话，请确认资料允许在此环境使用。
- 钩子覆盖已识别的 Figma、FigJam 和生图工具调用。只读标记采用启发式检查，无法约束任意脚本或证明模型理解了规则。工具名称变化、钩子禁用或超时时，应手动核对结果。

## 测试

在本仓库根目录运行 `node --test tests/plugin.test.mjs tests/clients.test.mjs`。测试使用临时目录，不需要 GitHub 账号或真实知识库。

## 开源许可

本仓库的插件代码、安装脚本、技能和文档采用 [GNU 通用公共许可证第 3 版（仅此版本）](LICENSE)，标识为 `GPL-3.0-only`。

- 可以运行插件、私下修改或在组织内部使用，无需因此向公众发布源码。
- 向他人分发受 GPL 覆盖的修改版时，须按 GPLv3 授权，保留相关声明，标明修改及日期，并附上许可证。分发目标代码时，还须按第 6 条向接收者提供相应源码或合规的获取方式。
- 使用插件生成的独立设计稿不会仅因使用 SLD 而自动适用 GPL。所连接的知识库和第三方素材各自适用其许可。
