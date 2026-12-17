# SelfLearningDesign · SLD

[简体中文](README.md) · **English** · [GPL-3.0-only](LICENSE)

Use the same design guidelines in Codex, Google Antigravity (AGY), and DeepSeek Harness (DSH). SLD selects reading material for each task, records constraints before editing, and helps you check both the structure and the rendered result. New installations use the [public SelfLearningDesign library](https://github.com/Bluenessdrops/SelfLearningDesign). No GitHub account is required.

## Copy this into your client

Use the copy button on the code block below. Paste the prompt into **Codex, Google Antigravity, or DeepSeek Harness** and send it.

```text
Please install this plugin for me.
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

Detect which client I’m using and follow its installation steps in the README.
Check that the skill and hooks loaded, then verify the knowledge base connection.
```

Keep passwords and access tokens out of chat. Review permission and trust prompts yourself. If your client cannot run commands, follow the [manual installation steps](#install-by-client).

<details>
<summary>Detailed prompt for upgrades and existing configurations</summary>

```text
Install or update SelfLearningDesign (SLD) for the current client only.
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

Check the client, Git, and Node.js 18+ first. Follow the English README on the main branch. Preserve my knowledge base configuration and other plugins.
• For Codex, use the official marketplace commands to install sld@selflearning-design. Refresh the marketplace first if it already exists.
• For Google Antigravity, run node install.mjs agy in a clean checkout.
• For DeepSeek Harness, prefer the built-in plugin manager and the native package from this GitHub repository. If an external command requires me to quit Desktop, give me one command to paste after I quit. Leave the app open and do not switch to the skill-only installation automatically.
Check the installed version, the sld skill, and hook status. Leave trust and permission decisions to me. Test the public library with a temporary SLD_HOME. Do not read personal documents or generate images. Tell me how to start a new session and what remains unverified.
```

</details>

You need Git, Node.js 18 or later, and HTTPS access to GitHub. Your client supplies the design and image generation tools and controls their permissions. Clients running under the same operating system account share SLD settings by default. Before using another client, check that it may process your documents. To keep settings separate, assign each client its own absolute `SLD_HOME` path.

| Client | Full installation | Try it in a new chat |
| --- | --- | --- |
| Codex | GitHub plugin marketplace | Select `sld:sld` or enter `$sld:sld` |
| Google Antigravity | Native plugin directory | Select `/sld` in a chat with a working directory |
| DeepSeek Harness | Native plugin package | Enter `Use SLD to review this image` or choose `sld` from the skills list |

## Update an existing installation

Paste this prompt into the client where you installed SLD.

```text
Check my installed SLD version and follow this repository’s README to update
the current client to the latest version on main.
https://github.com/Bluenessdrops/SelfLearningDesign-Plugin

Preserve my library settings and other plugins. Verify the loaded version, skill, and hooks.
If I need to quit, restart, or review trust settings, tell me how and leave those decisions to me.
```

| Client | Manual update |
| --- | --- |
| [Codex](#codex) | Refresh the marketplace, run the plugin installation command again, and review pending hooks in a new chat. |
| [AGY](#google-antigravity-agy) | Clone the latest version into a new directory, run the installer again, and reopen the workspace. |
| [DeepSeek Harness](#deepseek-harness-dsh) | Update SLD in the plugin manager and restart the app. For command-line installations, see below. |

Compare the loaded version with the [Codex and AGY manifest](plugins/sld/plugin.json) or [DeepSeek package](package.json). If only the knowledge base changed, start a new task. No plugin update is needed.

## Install by client

### Codex

Run these commands in a terminal. If you already added the marketplace, use the upgrade commands below.

```sh
codex plugin marketplace add Bluenessdrops/SelfLearningDesign-Plugin
codex plugin add sld@selflearning-design
```

To upgrade, refresh the marketplace and install the current version.

```sh
codex plugin marketplace upgrade selflearning-design
codex plugin add sld@selflearning-design
```

Review the five SLD hooks in [Hooks settings or the CLI’s /hooks menu](https://learn.chatgpt.com/docs/hooks) before trusting them. Check for pending reviews after upgrades. If you have the older `sld-local` plugin, keep only one version enabled. Start a new chat to select the skill.

### Google Antigravity (AGY)

Run these commands in an empty directory. The installer writes the skill and native hooks to your [personal plugins directory](https://antigravity.google/docs/plugins/) at `~/.gemini/config/plugins/sld`. The standalone agy CLI is optional.

```sh
git clone --depth 1 https://github.com/Bluenessdrops/SelfLearningDesign-Plugin.git
node SelfLearningDesign-Plugin/install.mjs agy
```

Check SLD and its hooks under **Customizations → Installed**. Reopen your workspace and start a new chat. Make sure AGY can run `node`. To update, rerun the installer from a clean, up-to-date checkout. It skips identical installs and keeps a backup when upgrading. It stops if it finds an unmanaged directory with the same name, local file edits, or symbolic links.

### DeepSeek Harness (DSH)

If the built-in plugin manager accepts GitHub packages, paste the address below into its install field. Review the package, install it, and restart the app. The repository root contains a native DSH package with the skill and tool checks. No Codex bridge is required.

```text
github:Bluenessdrops/SelfLearningDesign-Plugin#main
```

You can also use the command line. For [Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md#bundled-command-runtime), open the app at least once and quit it fully before using the bundled `dsh` command. Avoid editing its profile while the app is running.

```sh
dsh plugin --profile desktop add github:Bluenessdrops/SelfLearningDesign-Plugin#main
```

On Windows, if `dsh` is unavailable in the terminal and you installed Desktop in its default location, paste this line into PowerShell.

```powershell
& "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd" plugin --profile desktop add "github:Bluenessdrops/SelfLearningDesign-Plugin#main"
```

For the [CLI](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/cli/reference/README.md), replace `desktop` with your active profile, such as `web` or `headless`. If the download fails, clone the repository to a permanent location and replace the package address with the local path `./SelfLearningDesign-Plugin`. Keep the checkout in place. Respect runtime compatibility checks.

<details>
<summary>Skill-only installation without automatic checks</summary>

In a fresh checkout, run `node install.mjs dsh-skill` to install the skill under `$DSH_HOME/skills/sld`, which defaults to `~/.dsh/skills/sld`. This mode requires manual checks. Use it only when the native plugin is absent.

</details>

To update a command-line installation of the DeepSeek plugin, close the client and run the command below. Replace `desktop` with your original profile name. If you linked a local checkout, run `git pull --ff-only` in that directory and restart.

```sh
dsh plugin --profile desktop update dsh-selflearning-design
```

## Verify the installation

Start a new chat, select the skill as shown in the table, and paste this prompt.

```text
Use SLD to check the connection only. Report the selected library and commit.
Check whether the SLD session argument was supplied. Keep document contents
private. Do not generate images or edit any designs.
```

A fresh installation should show the public library name and commit. If you configured your own repository, check which source SLD selected. Reading a document verifies connectivity. Automatic checks also require loaded hooks, permission to execute them, and matching tool names. Without hooks, follow the [manual workflow](plugins/sld/skills/sld/workflow.md).

## How SLD selects a library

| At the start of a new task | What SLD does |
| --- | --- |
| No local profile | Reads the public library directly without probing other repositories |
| Configured repository is accessible | Uses that repository and its reading plan |
| Git reports failed authentication, access denied, or a repository it cannot see | Announces the switch to the public library, uses its reading plan, and preserves your configuration |
| Network failure, invalid reading plan, unavailable pinned commit, or inaccessible public library | Stops and reports the problem |

The public library has a separate snapshot and reading plan. When using it, base project decisions only on public evidence. To require your configured repository, set `"publicFallback": false` in your personal `profile.json`.

## Connect your own repository (optional)

1. Choose a trusted GitHub repository you can read. Put a nonempty `AGENTS.md` at the root of its default branch with design principles and links to relevant documents.
2. Confirm that local Git can read it over HTTPS. Use your own Git credential manager for private access. Keep tokens out of chat, repository names, and plugin files.
3. Select SLD and send the first prompt below with your repository in place of `OWNER/REPO`. Once connected, try the second prompt.

```text
Use SLD to configure OWNER/REPO as my library. Check its version and confirm the connection.
Use SLD to review this settings page against the approved guidelines. List the supporting evidence first.
```

Alternatively, run `node scripts/sld.mjs configure OWNER/REPO` from the plugin’s `skills/sld` directory. If a profile already exists, the command stops to preserve your custom plan.

## Optional reading plan

Add `sld-plan.json` to the root of your knowledge repository. The example below loads a general guide, selects specific sections for extension work, and adds a checklist for review. Replace the paths with files from your repository.

```json
{
  "base": ["guide.md"],
  "packs": {
    "extend": [["layout.md", [1, 3]]],
    "review": ["checklist.md"]
  }
}
```

Section numbers start at 1 and follow Markdown level-two headings (`## `). SLD also returns the text before the first such heading. Supported modules are `concept`, `extend`, `platform`, `ui`, `figma`, `component`, `assets`, `interaction`, and `review`. Loading stops if a required file or section is missing. The public library has a built-in plan for its public documents. Other repositories without a plan start with `AGENTS.md`.

## Updates and privacy

- Each new task checks the default branch again. When access returns, SLD prefers your configured repository. Active tasks keep the same source and commit. Plugin and library updates are independent.
- Local data lives in `%USERPROFILE%\Documents\Codex\SLD-User` on Windows and `~/.local/share/selflearningdesign` elsewhere. Set `SLD_HOME` to an absolute path to use another personal directory. The optional `plan` field in `profile.json` takes precedence over the repository plan.
- Your machine retains shallow Git objects, document snapshots, and task records. Keep this directory out of shared projects, public repositories, and installation packages. Revoking GitHub access does not erase downloaded copies. Document excerpts enter the current AI conversation. Use only approved clients and grant access only to trusted people.
- Hooks cover recognized Figma, FigJam, and image generation calls. Read-only detection uses heuristics. It cannot constrain arbitrary scripts or prove the model understood each rule. Check results manually if tool names change or hooks are disabled or time out.

## Tests

Run `node --test tests/plugin.test.mjs tests/clients.test.mjs` from the repository root. Tests use temporary directories and require no GitHub account or real knowledge base.

## License

The plugin code, installers, skills, and documentation in this repository are licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`).

- Running the plugin, privately modifying it, or using it within your organization does not by itself require publishing your source code.
- When distributing a modified work covered by the GPL, license it under GPLv3, retain the applicable notices, identify the changes and their dates, and include the license. When distributing object code, provide recipients with the corresponding source or a compliant way to obtain it under Section 6.
- Independent designs do not automatically fall under the GPL just because you used SLD. Connected libraries and third-party assets retain their own licenses.
