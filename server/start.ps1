# CAM Server Launcher
# Usage: .\start.ps1
# Or:    .\start.ps1 -Port 8888 -Token "my-secret-token"

param(
    [int]$Port = 3900,
    [string]$Token = "",
    [string]$Bind = "127.0.0.1"
)

$env:CAM_PORT = $Port
if ([string]::IsNullOrEmpty($Token)) {
    $Token = -join ((1..32) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
}
$env:CAM_TOKEN = $Token
$env:CAM_BIND = $Bind

Write-Host ""
Write-Host "  ==============================  " -ForegroundColor Cyan
Write-Host "    CAM - Claude Agent Monitor     " -ForegroundColor Cyan
Write-Host "  ==============================  " -ForegroundColor Cyan
Write-Host ""
Write-Host "  Port:    $Port" -ForegroundColor Yellow
Write-Host "  Bind:    $Bind" -ForegroundColor Yellow
Write-Host "  Token:   $Token" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Health:  http://localhost:$Port/health" -ForegroundColor Green
Write-Host "  Stream:  http://localhost:$Port/api/stream" -ForegroundColor Green
Write-Host ""
Write-Host "  Starting server..." -ForegroundColor White
Write-Host ""

node src/app.js
