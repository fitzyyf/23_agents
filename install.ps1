[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string]$Project = ".",
    [string]$Agent,
    [switch]$GitHook,
    [switch]$Check,
    [switch]$Uninstall,
    [switch]$Upgrade,
    [switch]$Global,
    [switch]$Adopt,
    [string[]]$Skill,
    [string]$Center,
    [string]$CenterProject
)

$nodeCommand = Get-Command node -CommandType Application -ErrorAction SilentlyContinue
if (-not $nodeCommand) {
    [Console]::Error.WriteLine("未找到 Node.js。请安装 Node.js 22 或更新版本，然后重新运行本脚本。")
    exit 1
}
$nodeVersion = & $nodeCommand.Source --version
$major = [regex]::Match([string]$nodeVersion, '^v([0-9]+)\.')
if ($LASTEXITCODE -ne 0 -or -not $major.Success -or [int]$major.Groups[1].Value -lt 22) {
    [Console]::Error.WriteLine("需要 Node.js 22 或更新版本。请切换版本后重新运行。")
    exit 1
}

$installer = Join-Path $PSScriptRoot "harness/dist/install.mjs"
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
    [Console]::Error.WriteLine("安装包缺少已构建的入口。请获取完整安装包，或由维护者在源仓库构建。")
    exit 1
}

$installArguments = @()
if ($Global) {
    $installArguments += "--global"
}
if (-not $Global -or $PSBoundParameters.ContainsKey("Project")) { $installArguments += $Project }
if ($Agent) { $installArguments += @("--agent", $Agent) }
if ($GitHook) { $installArguments += "--git-hook" }
if ($Check) { $installArguments += "--check" }
if ($Uninstall) { $installArguments += "--uninstall" }
if ($Upgrade) { $installArguments += "--upgrade" }
if ($Adopt) { $installArguments += "--adopt" }
foreach ($skillName in $Skill) { $installArguments += @("--skill", $skillName) }
if ($Center) { $installArguments += @("--center", $Center) }
if ($CenterProject) { $installArguments += @("--center-project", $CenterProject) }

& $nodeCommand.Source $installer @installArguments
exit $LASTEXITCODE
