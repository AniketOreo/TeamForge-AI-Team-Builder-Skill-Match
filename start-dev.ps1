# Starts the whole TeamForge stack for local development, each part in its own window:
#   API (http://localhost:8080), web app (http://localhost:5173), Expo (QR code for Expo Go).
# Run from the repo folder:  powershell -ExecutionPolicy Bypass -File .\start-dev.ps1
# Phone and laptop must be on the same Wi-Fi or hotspot (college Wi-Fi usually blocks this).

$root = $PSScriptRoot

# The laptop's address on the local network, so the phone can open the web app
$ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and $_.PrefixOrigin -ne 'WellKnown' } |
  Sort-Object { if ($_.InterfaceAlias -match 'Wi-?Fi|Wireless|WLAN') { 0 } else { 1 } } |
  Select-Object -First 1 -ExpandProperty IPAddress
if (-not $ip) { Write-Host 'Could not find a network address. Connect to Wi-Fi or a hotspot first.' -ForegroundColor Red; exit 1 }

# Point the mobile app at this laptop's web app
$mobileEnv = Join-Path $root 'apps\mobile\.env'
if (Test-Path $mobileEnv) {
  (Get-Content $mobileEnv) -replace '^EXPO_PUBLIC_WEB_URL=.*', "EXPO_PUBLIC_WEB_URL=http://${ip}:5173" | Set-Content $mobileEnv
}

# Stop a web server left over from an earlier run (it would block port 5173)
$old = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
if ($old) { $old | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } }

function Start-Part($name, $dir, $cmd) {
  $path = Join-Path $root $dir
  $install = if (Test-Path (Join-Path $path 'node_modules')) { '' } else { 'npm install; ' }
  Start-Process powershell -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='TeamForge $name'; cd '$path'; $install$cmd"
}

Start-Part 'API' 'apps\api' 'npm run dev'
Start-Part 'Web' 'apps\web' 'npm run dev'
Start-Sleep -Seconds 4
Start-Part 'Mobile' 'apps\mobile' 'npx expo start --clear'

$mocks = (Select-String -Path $mobileEnv -Pattern '^EXPO_PUBLIC_USE_MOCKS=(.*)' -ErrorAction SilentlyContinue).Matches.Groups[1].Value
Write-Host ''
Write-Host "Web app:   http://localhost:5173   (phone: http://${ip}:5173)" -ForegroundColor Green
Write-Host 'API:       http://localhost:8080/health' -ForegroundColor Green
Write-Host 'Mobile:    scan the QR code in the "TeamForge Mobile" window with Expo Go' -ForegroundColor Green
Write-Host "Demo mode: $mocks  (change EXPO_PUBLIC_USE_MOCKS in apps\mobile\.env, then rerun)" -ForegroundColor Yellow
Write-Host 'Web sign-in: aarav.sharma@demo.teamforge.app / the SEED_PASSWORD in apps\api\.env'
