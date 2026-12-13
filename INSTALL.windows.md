# Gemini Coworker · Windows 安装与验收 / Installation and checks

Windows 10/11 · Windows PowerShell 5.1 · Node.js ≥ 22.13.0 (npm) · Gemini for Windows

**中文**　首次安装请在同一个 PowerShell 窗口逐段执行。仅在项目已提供可信安装包时使用 B 或 C，否则用 A。包内的 JavaScript 已编译，仍需 Node、联网安装依赖和手动登录 Gemini。要使用 Git 快照，请安装 Git。已有绑定请沿用原来的绝对 `DATA_DIR`，不要重复绑定。

**English**　For a first install, run each block in the same PowerShell window. Use A unless the project has provided a trusted package for B or C. Precompiled JavaScript still needs Node, network access for dependencies and a manual Gemini sign-in. Install Git for snapshots. Keep the original absolute `DATA_DIR` for existing bindings and skip rebinding.

## 1 · 三选一 / Choose one installation

### A · 源码 / Source

需要 Git。进入你希望存放源码的目录后运行。 / Requires Git. Start in the parent directory of your new checkout.

```powershell
git clone https://github.com/xxxpixel-x/gemini-coworker-mcp.git
if ($LASTEXITCODE) { throw 'Clone failed' }
Set-Location gemini-coworker-mcp
npm.cmd ci --ignore-scripts --no-audit
if ($LASTEXITCODE) { throw 'Install failed' }
npm.cmd run build
if ($LASTEXITCODE) { throw 'Build failed' }
npm.cmd test
if ($LASTEXITCODE) { throw 'Tests failed' }
$Pkg = (Get-Location).Path
```

### B · 本地或 Release 附件 / Local or Release tarball

仅使用自己构建的 `.tgz` 或项目 [Releases](https://github.com/xxxpixel-x/gemini-coworker-mcp/releases) 明确提供的预编译附件。先与维护者提供的 SHA-256 核对。GitHub 自动生成的 Source code 压缩包需走 A 的构建流程。以下路径和版本是示例。

Use a locally built `.tgz` or an explicit prebuilt asset from the project's [Releases](https://github.com/xxxpixel-x/gemini-coworker-mcp/releases). Compare its SHA-256 with the maintainer's value first. GitHub's automatic source archives require the build steps in A. Replace the example path and version.

```powershell
$Spec = (Resolve-Path -LiteralPath '.\gemini-coworker-mcp-0.1.0.tgz' -ErrorAction Stop).Path
(Get-FileHash -Algorithm SHA256 -LiteralPath $Spec).Hash
```

### C · npm（仅待正式发布后） / npm (only after official publication)

先从项目公告核对完整包名、发布者和版本。下例不表示该包已发布。 / Verify the exact name, publisher and version against the project announcement. This example does not imply availability.

```powershell
$Spec = 'gemini-coworker-mcp@0.1.0'
```

### B、C 共用 / Finish B or C only

为首次安装创建单独的用户目录。已有该目录时先检查其内容。 / Use a dedicated per-user folder. Inspect any existing installation before proceeding.

```powershell
$App = Join-Path $env:LOCALAPPDATA 'GeminiCoworker\app'
if (Test-Path -LiteralPath $App) { throw 'Choose a fresh app directory' }
New-Item -ItemType Directory -Path $App -Force -ErrorAction Stop | Out-Null
Set-Content -LiteralPath (Join-Path $App 'package.json') -Value '{"private":true}' -Encoding ascii
npm.cmd install --prefix "$App" --save-exact --omit=dev --ignore-scripts --no-audit --no-fund "$Spec"
if ($LASTEXITCODE) { throw 'Install failed' }
$Pkg = Join-Path $App 'node_modules\gemini-coworker-mcp'
```

## 2 · 配置与文件检查 / Configuration and file checks

以下为首次安装示例。只允许访问一个空的测试文件夹，之后可替换成你明确授权的项目目录。直接运行 Node 时不会自动读取项目的 `.env`。如设置过 `DATABASE_PATH`，它会覆盖 `DATA_DIR` 中的默认数据库，绑定与宿主必须一致。

This first-install example allows only an empty test folder. Later, replace it with the project directory you approve. Direct Node commands do not load a project `.env` automatically. An existing `DATABASE_PATH` overrides the default database under `DATA_DIR` and must match across binding and hosts.

```powershell
node.exe --version
npm.cmd --version
$Entry = Join-Path $Pkg 'dist\index.js'
$Bind = Join-Path $Pkg 'dist\desktopBind.js'
foreach ($file in 'dist\index.js','dist\desktopBind.js','native\gemini-uia.ps1','native\IsolatedDesktop.cs') {
  if (!(Test-Path -LiteralPath (Join-Path $Pkg $file) -PathType Leaf)) { throw "Missing $file" }
}
$env:DATA_DIR = Join-Path $env:LOCALAPPDATA 'GeminiCoworker\data'
$env:ALLOWED_WORKSPACE_ROOTS = Join-Path $env:LOCALAPPDATA 'GeminiCoworker\demo'
$env:GEMINI_DESKTOP_MODE = 'isolated'
New-Item -ItemType Directory -Path $env:ALLOWED_WORKSPACE_ROOTS -Force | Out-Null
```

## 3 · 手动登录与绑定 / Sign in and bind manually

先在普通桌面登录 Gemini，保存草稿后完全退出应用。确认桌面控制已获允许。启动独立桌面，查看专用窗口句柄。

Sign in to Gemini on your usual desktop, save drafts, then quit the app completely. Confirm desktop control is permitted. Start the isolated desktop and identify your dedicated window.

```powershell
node.exe "$Bind" --start-isolated
if ($LASTEXITCODE) { throw 'Isolated start failed' }
node.exe "$Bind"
```

窗口列表末尾的 npm 提示适用于源码目录。包安装继续使用下方的绝对路径。 / The npm hint after the listing assumes a source checkout. For package installs, keep using the absolute path below.

**仅在同意发消息后执行下面两步。** 绑定空白对话会发握手消息，验收会发测试消息。确认所选窗口专供此用途，目标不明时停止。使用已有绑定时，打开原对话并只运行验收命令。

**Run the next steps only with permission to send messages.** Binding a blank chat sends a handshake. The check sends a test message. Stop if you cannot identify the dedicated window. For an existing binding, open the original chat and run only the check.

```powershell
$WindowId = Read-Host 'Dedicated window handle (digits)'
if ($WindowId -notmatch '^[0-9]+$') { throw 'Invalid handle' }
node.exe "$Bind" MCP-codex "$WindowId"
if ($LASTEXITCODE) { throw 'Binding failed' }
```

```powershell
node.exe "$Bind" --check MCP-codex isolated
if ($LASTEXITCODE) { throw 'Do not delegate until the check passes' }
```

预期 `Passed isolated`，前台焦点和剪贴板不变。 / Expect `Passed isolated` with unchanged foreground focus and clipboard.

## 4 · 接入宿主 / Connect the host

在同一窗口生成 JSON，合并到宿主配置并保留已有服务。Codex 用相同的命令、参数和环境值填写 [TOML](README.en.md)。使用自定义数据库时也要同步该路径。

Generate JSON in the same window. Merge it into your host configuration, preserving other servers. For Codex, copy the same command, arguments and environment into the [TOML example](README.en.md). Also pass your custom database path if set.

```powershell
$Settings = @{
  GEMINI_DESKTOP_MODE = $env:GEMINI_DESKTOP_MODE
  DATA_DIR = $env:DATA_DIR
  ALLOWED_WORKSPACE_ROOTS = $env:ALLOWED_WORKSPACE_ROOTS
}
if ($env:DATABASE_PATH) { $Settings.DATABASE_PATH = $env:DATABASE_PATH }
@{ mcpServers = @{ 'gemini-desktop' = @{
  command = (Get-Command node.exe).Source
  args = @($Entry, '--stdio', '--gemini-only')
  env = $Settings
} } } | ConvertTo-Json -Depth 6
```

- **验收**　重启宿主，确认列出 5 个工具。调用无参数的 `gemini_desktop_status`，确认 `background=verified` 且 `sessions` 含 `MCP-codex`。未通过先核对数据路径、模式、当前对话和 Gemini 版本。状态为 `needs_confirmation` 时先人工核对，避免重复发送。
- **权限**　保留宿主的逐次确认。需要注册工作区时才将 `--gemini-only` 换成 `--full`（14 个工具）。逐次审核可读文件、可写文件和验证命令。工具数量不能代替权限控制。
- **Acceptance**　Restart the host and expect five tools. Call `gemini_desktop_status` without arguments. Check for `background=verified` and `MCP-codex` in `sessions`. If missing, verify data paths, mode, open chat and Gemini version. Reconcile `needs_confirmation` manually before retrying.
- **Permissions**　Keep host confirmations enabled. Switch to `--full` (14 tools) for workspace registration. Review each file read, write and verification command grant. Tool counts alone do not enforce permissions.
