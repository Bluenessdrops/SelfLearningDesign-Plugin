# SelfLearningDesign · SLD

**简体中文** · [English](README.en.md) · [GPL-3.0-only](LICENSE)

用一个 SLD 入口做需求原型或正式 UI。支持 Codex、Antigravity、DeepSeek Harness、Claude Code、Cursor、Gemini CLI 和[豆包](#豆包)，另有 [8 种独立 Skill 安装方式](#其他客户端的-skill-安装)。默认使用[公开 PRD 库](https://github.com/Bluenessdrops/PRD-VisualizedSkills-Public)和[公开设计库](https://github.com/Bluenessdrops/SelfLearningDesign)，无需 GitHub 账号。

## SLD 如何运转

```text
用户选择 SLD，说明要交付什么
  │
  ├── 指定 prd 或 design ────────────────────────┐
  └── 自动判断                                   │
        ├── 看最终产物，区分输入材料和交付目标    │
        ├── 继续修改时，沿用当前对象              │
        └── 仍不明确，先问要原型还是正式 UI ─────┤
                                                 ▼
                                      本阶段只选一种模式
                          ┌──────────────────────┴───────────────┐
                          ▼                                      ▼
                     prd 需求原型                           design 正式 UI
                     PRD 库 SKILL.md                        设计库 AGENTS.md
                          │                                      │
                     需求、原型、埋点                        定调、延展、素材
                          │                                      │
                     业务与状态验收                          视觉与体验验收
                          └──────────────────────┬───────────────┘
                                                 ▼
                                 结束任务，切换时重新选库、锁定版本
```

程序在连接仓库前给出建议，当前 AI 根据交付物核对。只有在目标仍不明确时才追问。评审只读。制作时钩子对已识别的操作检查阅读进度、计划和证据。没有钩子时由 AI 按技能说明执行。

| 你可以这样说 | 使用的流程 |
| --- | --- |
| 请用 SLD 优化这张需求板的配色，保留所有状态 | `prd`，用需求板的表达规则 |
| 请用 SLD 根据原型出正式 UI | `design`，原型只作为业务输入 |
| 请用 SLD 根据设计稿反推需求文档 | `prd`，不套用 UI 的留白和精简标准 |
| 请用 SLD 先画需求原型，再做正式 UI | 先结束 `prd`，再启动独立的 `design` 任务 |

也可在客户端的 SLD 命令后加 `prd` 或 `design`。例如 Codex 用 `$sld:sld prd 补全支付失败逻辑`，Claude Code 用 `/sld:sld design 设计设置页`，Gemini CLI 用 `/sld prd 画需求板`。

## 复制到当前客户端

把下面这段话复制到要安装 SLD 的客户端。支持终端操作的 AI 可以按本页步骤安装。

```text
请帮我安装 SelfLearningDesign（SLD）。
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

识别当前客户端，只按 README 安装对应版本，保留已有配置。
如果是豆包，只在本地生成个人插件工程，核对两个公开库的版本。登录和上传由我完成。
检查技能和适用的 Hooks。仅用临时 SLD_HOME 分别测试 PRD 和设计公开库，不读个人资料，不画图。请说明是否有自动拦截。
```

无需提供密码或令牌。遇到授权或信任提示时，请亲自确认。若客户端无法运行命令，请按[手动安装步骤](#按客户端安装)操作。

<details>
<summary>展开查看详细安装提示词（适合升级或保留已有配置）</summary>

```text
请为当前客户端安装或更新 SelfLearningDesign（SLD），仓库是 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin 。先核实当前客户端、Git 和 Node.js 18+，阅读仓库 main 分支 README 的对应安装步骤，只处理本客户端，保留已有知识库配置和其他插件。
• Codex 用官方插件市场命令安装 sld@selflearning-design，已有市场则先刷新。
• Google Antigravity 用干净的仓库副本执行 node install.mjs agy。
• DeepSeek Harness 优先通过内置插件管理器安装这个 GitHub 仓库的原生插件。若只能使用桌面端外部命令，请给出我退出应用后可直接粘贴的一条命令，不要替我退出。不要自动退回仅技能版。
• Claude Code 使用仓库的 Claude 插件市场，Cursor 执行 node install.mjs cursor，Gemini CLI 使用扩展安装命令。
• 豆包使用 Node.js 22.13+，在插件仓库执行 node install.mjs doubao，使用 dbx config list 检查生成的个人工程。不要上传仓库根目录。
• 对于独立 Skill，按表格选择一个安装参数，并明确告知没有自动工具拦截。
安装后检查版本、技能 sld 和钩子状态。遇到信任或授权界面请让我亲自确认。仅用临时 SLD_HOME 做公开库连接测试，不读个人资料，不画图。告诉我如何在新会话调用，以及还有哪些步骤未验证。
```

</details>

除豆包外，本地流程需要 Git、Node.js 18+ 和 GitHub HTTPS 访问能力，同时满足客户端自身要求。设计和生图工具由客户端提供。Codex、AGY 与 DSH 沿用原有共享配置。Claude、Cursor、Gemini CLI 与独立 Skill默认各用独立配置，先连接公开库。显式设置 `SLD_HOME` 时以该目录为准。

| 客户端 | 安装方式 | 新会话试用 |
| --- | --- | --- |
| Codex | GitHub 插件市场 | 选择 `sld:sld`，或输入 `$sld:sld` |
| Google Antigravity | 原生插件目录 | 在有工作目录的会话里选择 `/sld` |
| DeepSeek Harness | 原生插件包 | 输入 `请用 SLD 评审这张图`，或从技能列表选 `sld` |
| [Claude Code](#claude-code) | 原生插件市场 | `/sld:sld 评审这张图` |
| [Cursor](#cursor) | 本地插件 | `请用 SLD 评审这张图` |
| [Gemini CLI](#gemini-cli) | 原生扩展 | `/sld 评审这张图` |
| [豆包](#豆包) | 个人插件工程，使用官方 dbx 保存到个人账号 | `请用 SLD 检查这个需求原型` |
| [Copilot、OpenCode、Cline、Kiro、Qwen Code、OpenClaw、Devin、旧版 Windsurf](#其他客户端的-skill-安装) | 仅 Skill | 选 `sld` 后发送同一请求，手动核对流程 |

## 更新已安装的插件

把下面这段话发给原来安装 SLD 的客户端。

```text
请检查当前客户端安装的 SLD 版本，按下面仓库的 README 更新到 main 分支最新版。
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

只更新当前客户端，保留我的知识库配置和其他插件。更新后核对实际加载的版本、技能和适用的 Hooks。
如果需要我退出应用、重启或确认信任，请告诉我具体操作，不要代替我确认。
```

| 客户端 | 手动更新 |
| --- | --- |
| [Codex](#codex) | 刷新市场，再执行插件安装命令。新开会话，检查待确认的钩子。 |
| [AGY](#google-antigravityagy) | 在新的空目录里按下方步骤克隆最新版并重跑安装器。重新打开工作区。 |
| [DeepSeek Harness](#deepseek-harnessdsh) | 在插件管理器中对 SLD 选择更新，重启应用。通过命令行安装的用户可按下方说明更新。 |
| [Claude Code](#claude-code) | 更新市场和插件后重新加载。 |
| [Gemini CLI](#gemini-cli) | 执行 `gemini extensions update sld` 后重启。 |
| [豆包](#豆包) | 重新生成同一个人工程，核对绑定后再运行 `dbx upload`。 |
| [Cursor](#cursor) 和[独立 Skill](#其他客户端的-skill-安装) | 在新的最新仓库副本中重跑相同的安装命令。 |

可对照 [Codex 和 AGY 的版本号](plugins/sld/plugin.json) 或 [DeepSeek 包版本号](package.json)。除豆包随包快照外，仅更新知识库文档时，开启新任务即可，无需更新插件。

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

在 [Hooks 设置或 CLI 的 /hooks](https://learn.chatgpt.com/docs/hooks) 中审阅 SLD 的 8 个钩子，再决定是否信任。升级后检查有无待确认项。旧版 `sld-local` 与新版只启用一个。新建会话后再选择技能。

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

### Claude Code

在 Claude Code 终端会话里粘贴下一行。单行安装需要 [2.1.275 或更高版本](https://code.claude.com/docs/en/plugins/install)。仓库中的 Claude 市场只指向 [独立插件目录](plugins/sld-claude)，不要把仓库根目录作为 Claude 插件加载。

```text
/plugin install sld --marketplace Bluenessdrops/SelfLearningDesign-Plugin
```

也可以在系统终端按两步安装。已添加市场时可跳过第一行。

```sh
claude plugin marketplace add Bluenessdrops/SelfLearningDesign-Plugin
claude plugin install sld@selflearning-design
```

新开会话或运行 `/reload-plugins`，在 `/plugin` 和 `/hooks` 检查技能和 6 个钩子。用 `/sld:sld 评审这个页面` 调用。更新时在系统终端执行以下两行。

```sh
claude plugin marketplace update selflearning-design
claude plugin update sld@selflearning-design
```

**Claude Chat 和 Cowork** 可在有权限时通过 [Customize → Plugins → Add marketplace](https://support.claude.com/en/articles/13837440-use-plugins-in-claude) 添加 `Bluenessdrops/SelfLearningDesign-Plugin`，安装 SLD 后在技能菜单选用。网页版和桌面 Chat 不运行钩子，仅在能访问公开资料时做轻量咨询。Cowork 需要在其执行环境中另验 Node.js、Git、资料访问权限及钩子。终端本地安装不会自动给聊天账号添加插件。

### Cursor

用 [Cursor 本地插件](https://github.com/cursor/plugins/blob/main/create-plugin/skills/create-plugin-scaffold/SKILL.md) 安装到 `~/.cursor/plugins/local/sld`。在空目录里运行以下命令。

```sh
git clone --depth 1 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin.git
node SelfLearningDesign-Plugin/install.mjs cursor
```

重载窗口，在插件与 [Hooks](https://cursor.com/docs/hooks) 中检查 SLD 和 6 个钩子。在已打开的单根工作区里新建 Agent 对话，输入 `请用 SLD 评审这张图`。在首个工作区根目录运行技能命令。安装器使用绝对路径，移动插件后需要在目标位置重新安装。更新时在最新干净副本中重跑安装器。

### Gemini CLI

在系统终端运行 [扩展安装命令](https://geminicli.com/docs/extensions/reference/)。检查来源与权限，在新会话里用 `/extensions list`、`/skills list` 和 `/hooks panel` 确认扩展、技能与 5 个钩子，输入 `/sld 评审这个页面`。只安装扩展一次，无需单独安装技能。

```sh
gemini extensions install https://github.com/Bluenessdrops/SelfLearningDesign-Plugin
```

更新使用 `gemini extensions update sld`，随后重启 CLI。[Google 正在将 Gemini CLI 迁往 Antigravity](https://geminicli.com/)。此入口供仍可用的 Gemini CLI 环境使用，AGY 用户请按上方 AGY 步骤安装。

### 豆包

豆包版使用[标准协议个人插件](https://open.doubao.com/document/plugin-docs-center/getting-started/what-is-plugin)。在电脑上准备 **Node.js 22.13 或更高版本** 和[豆包官方 CLI](https://open.doubao.com/document/plugin-docs-center/build/prepare-dev-env-dbx-cli)。已拿到 `sld-doubao.zip` 的用户解压后，直接进入含 `project.json` 和 `plugin.json` 的目录，跳到第二步。

**1. 从 GitHub 生成个人工程**。在空目录中执行。命令仅匿名获取两个公开库，忽略本机的 SLD 配置，在仓库外生成 `sld-doubao`。

```sh
git clone --depth 1 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin.git
node SelfLearningDesign-Plugin/install.mjs doubao --output .
cd sld-doubao
```

**2. 登录并检查工程**。已安装 dbx 可跳过第一行。首次使用应显示 `personal`、`plugin` 和未关联。只上传生成的工程，上传前检查里面没有个人文件。

```sh
npm install -g @doubao-dev/cli
dbx auth login
dbx config list
```

**3. 保存到当前豆包账号**。确认账号和目录正确后运行下面的命令。个人工程直接生效，不提交商店审核。

```sh
dbx upload
```

在同一账号支持插件的豆包会话中试用。无需依赖斜杠命令。

```text
请用 SLD 检查这个原型的失败状态和重试路径。
请用 SLD design 根据现有原型设计正式 UI。
请用 SLD prd 从这张设计稿反推需求。
```

**能力与更新**　只注册一个技能。能运行 Node.js 时可使用共享分流脚本，否则按技能说明判断。两套公开资料随包携带，按需读取。没有私库连接、每轮 GitHub 刷新或 Hooks 强制拦截。生图、附件读取和 Figma 操作取决于当前会话提供的工具与权限。

保留原工程和 `project.json`。在包含 `SelfLearningDesign-Plugin` 和 `sld-doubao` 的父目录运行以下命令。生成器保留个人工程绑定和本地同步记录，检测到手动改动会停止。核对原账号与工程 ID 后再在工程目录执行 `dbx upload`。不要把已绑定的工程发给别人。

```sh
git -C SelfLearningDesign-Plugin pull --ff-only
node SelfLearningDesign-Plugin/install.mjs doubao --output .
cd sld-doubao
dbx config list
```

### 其他客户端的 Skill 安装

此表提供独立技能和本地脚本。**没有自动拦截**，需要客户端能运行 Node.js 与 Git，并按照[需求流程](plugins/sld/skills/sld/prd.md)或[设计流程](plugins/sld/skills/sld/workflow.md) 手动检查。以下示例安装 GitHub Copilot 版。其他客户端只替换第二行末尾的 `copilot`，只装目标客户端。

```sh
git clone --depth 1 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin.git
node SelfLearningDesign-Plugin/install.mjs copilot
```

| 客户端 | 安装参数 | 默认技能位置 |
| --- | --- | --- |
| [GitHub Copilot（VS Code / CLI）](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference) | `copilot` | `~/.copilot/skills/sld` |
| [OpenCode](https://opencode.ai/docs/skills/) | `opencode` | `~/.config/opencode/skills/sld` |
| [Cline](https://docs.cline.bot/customization/skills) | `cline` | `~/.cline/skills/sld` |
| [Kiro](https://kiro.dev/docs/skills/) | `kiro` | `~/.kiro/skills/sld` |
| [Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/) | `qwen` | `~/.qwen/skills/sld` |
| [OpenClaw](https://docs.openclaw.ai/tools/skills) | `openclaw` | `~/.openclaw/skills/sld` |
| [Devin](https://docs.devin.ai/desktop/devin-local/customizations) | `devin` | `~/.config/devin/skills/sld` |
| Windsurf 旧版 | `windsurf` | `~/.codeium/windsurf/skills/sld` |

重启或刷新技能，选择 `sld` 并明确说“请用 SLD”。同一客户端的不同界面可能共用技能目录。更新时使用最新干净副本和相同参数，安装器会保留上版备份，检测到手动修改时停止。目录有定制时可追加 `--output <技能父目录>`。不支持本地命令的聊天客户端无法执行这套脚本。

## 检查是否装好

豆包请用上面的示例核对两种模式，询问随包来源和版本。下面的连接检查与自选仓库配置适用于其他本地客户端。

开一个新会话，选择上表的技能，粘贴这句。

```text
请用 SLD 只做连接检查。告诉我实际资料来源和提交版本。检查是否收到本次 SLD 的会话参数。不要展示文档原文，不要生成图片或修改设计。
```

首次使用应显示公开库名与提交号。已配置自选仓库的用户会看到实际选中的来源。能读取资料只说明连接正常。自动检查还需钩子已加载、具备执行权限并匹配工具名。没有钩子时按[需求流程](plugins/sld/skills/sld/prd.md)或[设计流程](plugins/sld/skills/sld/workflow.md)手动记录。

## 知识库选择

**需求与原型** 默认匿名读取 [PRD-VisualizedSkills-Public](https://github.com/Bluenessdrops/PRD-VisualizedSkills-Public) 的 `SKILL.md`。如果指定自己的 PRD 库，只读该库。访问失败会停止。PRD 任务用 `prd:` 标记版本，不能混用设计版本。

**正式 UI** 沿用下表的设计库选择规则。

| 新任务开始时 | 本次使用的资料 |
| --- | --- |
| 没有本机配置 | 直接使用公开库，不尝试其他仓库 |
| 已配置且有权读取 | 优先使用已配置仓库及其清单 |
| Git 报告认证失败、拒绝访问或仓库不可见 | 提示切换，使用公开库和公开选读清单，保留原配置 |
| 网络异常、清单错误、版本锁定失败或公开库不可用 | 停止并报告问题 |

公开库有独立的资料快照和选读清单。使用公开库时，只能依据公开资料判断项目情况。若须严格限定本机配置库，可在个人 `profile.json` 中设置 `"publicFallback": false`。

## 连接自己的仓库（可选）

在客户端选择 SLD，将下面一行中的 `OWNER/REPO` 换成自己的需求库。仓库默认分支根目录需要非空的 `SKILL.md`，用相对链接组织专业指南。

```text
请用 SLD 配置我的 PRD 库 OWNER/REPO，只检查需求库连接，保留设计设置。
```

也可在技能目录运行 `node scripts/sld.mjs configure prd OWNER/REPO`。配置保存在本地 `prd.json`，已有设置不会被覆盖。只改 PRD 规则时，更新你实际使用的仓库即可。私有库和公开库独立维护，互不自动同步。

**连接自己的设计库**

1. 准备一个自己有权访问的 GitHub 仓库。默认分支的根目录至少包含一份非空的 `AGENTS.md`，写清设计原则与资料入口。只连接你信任的资料源。
2. 确认本机 Git 能通过 HTTPS 读取该仓库。私有仓库使用自己的 Git 凭据管理器。不要把令牌写进聊天、仓库名或插件文件。
3. 在客户端选中 SLD，发送下面的第一句话，把 `OWNER/REPO` 换成自己的仓库名。连接成功后可以发送第二句。

```text
请用 SLD 帮我配置知识库 OWNER/REPO，核实版本后告诉我是否连通。
请用 SLD 按已确认的设计规范评审这张设置页，先列出判断依据。
```

也可进入插件的 `skills/sld` 目录运行 `node scripts/sld.mjs configure OWNER/REPO`。配置已存在时，命令会停止，避免覆盖自定义清单。

## 设计交接与私有同步

v0.9.0 在本地脚本客户端增加设计项目记忆。使用稳定的产品名，跨团队重名时加前缀。每个产品一份滚动摘要，详细复盘独立保存。PRD 继续走独立流程。

```text
设计 start → 同名交接摘要 → 核对当前实物 → 制作和验收
                                  ↓
         有新经验才追加复盘 ← 阶段交接 → 更新个人副本
                                            ↓
                             用户授权后同步到指定私有库
```

可直接发送「用 SLD 继续 Example 的正式 UI，先核对交接和实物」或「用 SLD memory 查看 Example 的交接」。Figma 按节点交接，H5 按版本和源码入口交接，载体不可写时提供 Markdown。脚本检查本次已登记改动是否处理交接，小改可以说明原因跳过。插件无法判断复盘结论是否正确。豆包只提供规则及可复制的交接文本，不运行这些本机命令。

默认仅本地。跨设备需要两端安装并登录 [GitHub CLI](https://cli.github.com/)，为同一个私有库授予所需读写权限。在两端各自的 SLD 客户端使用下列提示，将 OWNER/REPO 和 Example 换成自己的值。

```text
请用 SLD 单独绑定私有项目记忆库 OWNER/REPO，不要更改设计知识源。先只拉取 Example，告诉我当前交接和未验证项，不要上传。
```

确认允许共享的范围后，在完成工作的一端发送「用 SLD 把 Example 的交接和全部复盘同步到已绑定私有库」。另一端下次启动同名设计任务自动拉取。绑定会对当前 SLD_HOME 生效。不要为不同客户混用存储目录。所有能读该仓库的人均可查看其中的历史记录。

在技能目录下可运行 `node scripts/sld.mjs memory configure OWNER/REPO`。同一命令前缀下用 `memory show Example` 查看本机摘要、`memory list Example` 查看索引、`memory review Example 1` 追溯、`memory pull Example` 拉取、`memory push Example` 上传。私有目标与设计知识源分别配置，可共用同一私有仓库。每个项目写入默认分支的 `SLD-Memory/<产品标识哈希>.json`，内容明文，禁止写入密钥。知识源回退时不会改写同步目标。发生冲突先比较两个版本，按[交接流程](plugins/sld/skills/sld/memory.md)合并。离线保留本机记录，启动设计仍需核实知识库。可选 Windows 提醒和人工接管见下文。

## 0.10.0 · 分阶段生产与恢复

```text
/sld → 评审先给结论，制作按交付物分流
       ├─ design → 代表稿 → 确认方向 → 扩展页面 → 另行授权共享资产
       └─ prd    → 按需追问 → 文档或代表流程 → 确认后铺板
                     ↓
       按版本复用已读规则，修改后重验实物
                     ↓
       本机任务断点 → 核实旧会话停止 → 接管并检查待核写入
```

可以直接说「用 SLD 先给我两张代表稿，确认前不要建组件或变量」「用 SLD grill me 梳理新需求」或「用 SLD resume 列出当前目录的中断任务」。只评审时直接给发现。PRD 问询由新版需求库内置，未更新的自定义库需单独补齐。小改直接执行，已有明确授权不重复问。

[断点说明](plugins/sld/skills/sld/runtime.md)包括同机接管、等待、决策和异地同步。原会话用 status。新会话在相同工作目录和 SLD_HOME 下用 resume ID 查看，旧任务已停止且用户要求接力后再 takeover。换设备仅按授权同步短摘要，使用独立的 checkpoint-prd 和 checkpoint-design 文件，不复制会话、授权或回执。无脚本的客户端手动交接。已识别的 Figma 操作可拦截，无法覆盖任意脚本、手工操作或判断用户是否真实授权。

### Codex Windows 可选提醒

默认关闭。只在支持[模型请求事件](https://learn.chatgpt.com/docs/hooks)的 Codex 客户端工作。先审阅钩子。进入已安装插件的 sld 版本目录（含 hooks 和 skills），使用与客户端相同的 SLD_HOME。也可以复制下段给客户端。

```text
请找到当前启用的 SLD 插件目录，检查 8 个 Codex Hooks 是否可用。如需确认信任请由我操作。使用相同 SLD_HOME 启动 Windows 提醒，检查心跳，告诉我如何关闭。不要修改知识源或上传记录。
```

```powershell
node hooks/monitor.mjs test
node hooks/monitor.mjs on 180
node hooks/monitor.mjs status
```

关闭用 `node hooks/monitor.mjs off`。重启电脑后需重新开启。test 发送系统通知和提示音。on 启动独立本机进程，每 10 秒检查一次，重复开启替换上次监控。默认同轮至少两次模型失败且持续 3 分钟提醒，10 分钟再次提示。单次模型请求超过 10 分钟只提示核查。可配置首次阈值 30–3600 秒，二次及慢请求阈值取 600 秒与首次两倍的较大值。

仅覆盖已启动的 SLD 任务。等用户、等审批和代表稿送审暂停报警。事件未送达、系统休眠或通知被静音时可能漏报。不能识别所有 Reconnecting、工具卡死或普通对话，不会自动重放写入。监控不调用模型，不记录提示词或错误正文。已模拟重试和恢复，实际断网及通知显示请在目标桌面验证。

## 可选的阅读清单

PRD 库按 `SKILL.md` 指引选读，可在库根目录的 `sld-plan.json` 里用 `base`、`packs.board`、`packs.document`、`packs.review` 声明额外必读项。入口新加的 Markdown 方法通过 `add doc` 选读，不要求重新发布插件。钩子只能核实已登记的文档与清单。

在设计库根目录放置 `sld-plan.json`，按任务指定附加文档。下例读取通用文档，续做时补读指定章节，复核时再读验收要求。请换成仓库中的实际路径。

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

- 除豆包外，每个新任务重新核实默认分支，权限恢复后优先使用本机配置库。进行中的任务锁定已选来源和版本，避免中途混用。插件代码和知识库分别更新。
- 本地数据默认保存在 Windows 的 `%USERPROFILE%\Documents\Codex\SLD-User` 或其他系统的 `~/.local/share/selflearningdesign`。可将 `SLD_HOME` 指向个人专用的绝对路径。目录里的 `profile.json` 记录仓库名，可选的 `plan` 字段优先于仓库中的阅读清单。
- 新适配器的默认目录为以上目录下的 `clients/<客户端参数>`，Claude 使用 `claude`，Gemini CLI 使用 `gemini`。需沿用原资料时，在允许使用资料的客户端单独配置仓库，或明确将该进程的 `SLD_HOME` 指向已有资料目录。系统级设置会影响多个客户端。
- 本机保留浅层 Git 对象、资料快照和任务记录。不要将这个目录放进共享项目、公共仓库或安装包。撤销 GitHub 权限不会删除已下载的副本。仅授权可信人员。读取的片段会进入当前 AI 会话，请确认资料允许在此环境使用。
- 钩子覆盖已识别的 Figma、FigJam 和生图工具调用。只读标记采用启发式检查，无法约束任意脚本或证明模型理解了规则。工具名称变化、钩子禁用或超时时，应手动核对结果。

## 测试

在本仓库根目录运行 `node --test`。自动测试使用临时目录和模拟事件。修改共享代码后执行 `node adapters/build.mjs` 同步 Claude 和 Gemini 文件，再用 `node adapters/build.mjs --check` 检查一致性。

0.9.0 用模拟 GitHub 接口验证双端同步、冲突、访问限制和丢失回执。另有豆包个人工程、分流脚本和更新保护测试。用 dbx 1.0.4 核对了本地工程类型，未登录豆包账号上传或进行真机验证。

## 开源许可

本仓库的插件代码、安装脚本、技能和文档采用 [GNU 通用公共许可证第 3 版（仅此版本）](LICENSE)，标识为 `GPL-3.0-only`。

- 可以运行插件、私下修改或在组织内部使用，无需因此向公众发布源码。
- 向他人分发受 GPL 覆盖的修改版时，须按 GPLv3 授权，保留相关声明，标明修改及日期，并附上许可证。分发目标代码时，还须按第 6 条向接收者提供相应源码或合规的获取方式。
- 使用插件生成的独立设计稿不会仅因使用 SLD 而自动适用 GPL。所连接的知识库和第三方素材各自适用其许可。
