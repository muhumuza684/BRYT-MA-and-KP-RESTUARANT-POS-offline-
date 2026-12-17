# Publish a new version of Bryt Ma & KP POS.
# Usage (from anywhere):
#   powershell -ExecutionPolicy Bypass -File D:\brytma-kp-pos-desktop\release.ps1
#   powershell -ExecutionPolicy Bypass -File D:\brytma-kp-pos-desktop\release.ps1 -Version 1.1.0 -Message "Added discounts"
# With no -Version it raises the last number by one (1.0.5 -> 1.0.6).
param(
  [string]$Version = '',
  [string]$Message = ''
)
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Say($t)  { Write-Host $t -ForegroundColor Cyan }
function Fail($t) { Write-Host "STOP: $t" -ForegroundColor Red; exit 1 }
function RunGit      { & git @args; if ($LASTEXITCODE -ne 0) { Fail ("git " + ($args -join ' ') + " failed") } }

if (-not (Test-Path '.git')) { Fail 'This folder is not a git repository.' }
$branch = (& git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') { Fail "You are on '$branch'. Switch to main first: git checkout main" }

Say '1/5 Checking you have the newest files from GitHub'
RunGit fetch origin
$behind = (& git rev-list --count HEAD..origin/main).Trim()
if ([int]$behind -gt 0) { Fail "GitHub has $behind newer change(s) than this folder. Run: git pull --rebase origin main   then run this script again." }

$current = (& node -p "require('./package.json').version").Trim()
if ($Version -eq '') {
  $p = $current.Split('.')
  $Version = "$($p[0]).$($p[1]).$([int]$p[2] + 1)"
}
if ($Version -notmatch '^\d+\.\d+\.\d+$') { Fail "Version '$Version' must look like 1.2.3" }
if ([version]$Version -le [version]$current) { Fail "New version $Version must be higher than the current $current." }
$tag = "v$Version"
if ((& git tag --list $tag)) { Fail "Tag $tag already exists on this computer." }
if ((& git ls-remote --tags origin $tag)) { Fail "Tag $tag already exists on GitHub." }
if ($Message -eq '') { $Message = "Release $tag" }

Say "2/5 Setting version $current -> $Version"
& npm version $Version --no-git-tag-version | Out-Null
if ($LASTEXITCODE -ne 0) { Fail 'npm version failed. Is Node.js installed?' }

Say '3/5 Saving the changes'
RunGit add -A
RunGit commit -m $Message

Say '4/5 Sending to GitHub'
RunGit push origin main
RunGit tag $tag
RunGit push origin $tag

$remote = (& git remote get-url origin).Trim() -replace '\.git$',''
Say '5/5 Done. GitHub is now building the installer (about 2 minutes).'
Write-Host ''
Write-Host "Watch the build : $remote/actions"
Write-Host "Release page    : $remote/releases/tag/$tag"
Write-Host "Direct download : $remote/releases/latest/download/Bryt-Ma-KP-POS-Setup.exe"
Write-Host ''
Write-Host 'The links above start serving this version once the build shows a green tick.'


