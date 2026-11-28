# TeamForge API smoke test: sign in as a demo student, ask the AI concierge
# for a team, approve its actions, and check that approving twice is refused.
# Run from apps\api while `npm run dev` is running in another terminal:
#   powershell -ExecutionPolicy Bypass -File .\test-agent.ps1

$ErrorActionPreference = "Stop"
$API = "http://localhost:8080"

function Show-Error($err) {
  if ($err.ErrorDetails -and $err.ErrorDetails.Message) { Write-Host "   -> $($err.ErrorDetails.Message)" -ForegroundColor Red }
  else { Write-Host "   -> $($err.Exception.Message)" -ForegroundColor Red }
}

# Read apps\api\.env
$e = @{}
Get-Content "$PSScriptRoot\.env" | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } |
  ForEach-Object { $e[$Matches[1]] = $Matches[2].Trim() }

Write-Host "`n[1/4] Signing in as aarav.sharma@demo.teamforge.app ..." -ForegroundColor Cyan
try {
  $login = Invoke-RestMethod -Method Post "$($e.SUPABASE_URL)/auth/v1/token?grant_type=password" `
    -Headers @{ apikey = $e.SUPABASE_ANON_KEY } -ContentType "application/json" `
    -Body (@{ email = "aarav.sharma@demo.teamforge.app"; password = $e.SEED_PASSWORD } | ConvertTo-Json)
} catch { Write-Host "   Sign-in failed. Did 'npm run seed' finish?" -ForegroundColor Red; Show-Error $_; exit 1 }
$H = @{ Authorization = "Bearer $($login.access_token)" }
Write-Host "   OK" -ForegroundColor Green

Write-Host "`n[2/4] Asking the AI concierge for a team (takes ~10-20 s) ..." -ForegroundColor Cyan
$ask = "Build my team for a fintech hack, need React + backend + pitch, free weekends"
Write-Host "   Request: $ask"
try {
  $r = Invoke-RestMethod -Method Post "$API/agent" -Headers $H -ContentType "application/json" `
    -Body (@{ message = $ask } | ConvertTo-Json) -TimeoutSec 120
} catch {
  if (-not $_.Exception.Response) { Write-Host "   Can't reach the API. Is 'npm run dev' running in the other terminal?" -ForegroundColor Red }
  else { Write-Host "   The API returned an error. The details are in the 'npm run dev' terminal ([api] unhandled error)." -ForegroundColor Red }
  Show-Error $_; exit 1
}
$d = $r.data
Write-Host "`n   Suggested team:" -ForegroundColor Green
$d.team | Format-Table -AutoSize -Wrap | Out-String | Write-Host
Write-Host "   Proposed actions (nothing happens until you approve):" -ForegroundColor Green
$d.actions | Select-Object type, status, reason | Format-Table -AutoSize -Wrap | Out-String | Write-Host
Write-Host "   Took $($d.latencyMs) ms, run id $($d.runId)"

Write-Host "`n[3/4] Approving 'create team', then the first invite ..." -ForegroundColor Cyan
$team   = $d.actions | Where-Object type -eq "create_team" | Select-Object -First 1
$invite = $d.actions | Where-Object type -eq "send_invite" | Select-Object -First 1
foreach ($a in @($team, $invite)) {
  if (-not $a) { continue }
  try {
    $res = Invoke-RestMethod -Method Post "$API/actions/$($a.id)/approve" -Headers $H
    Write-Host "   $($a.type): $($res.data.status)" -ForegroundColor Green
  } catch { Write-Host "   $($a.type) failed" -ForegroundColor Red; Show-Error $_ }
}

Write-Host "`n[4/4] Approving the same invite again (should be refused with 409) ..." -ForegroundColor Cyan
try {
  Invoke-RestMethod -Method Post "$API/actions/$($invite.id)/approve" -Headers $H | Out-Null
  Write-Host "   Unexpected: it was accepted twice!" -ForegroundColor Red
} catch {
  $code = $_.Exception.Response.StatusCode.value__
  if ($code -eq 409) { Write-Host "   Refused with 409 as expected" -ForegroundColor Green; Show-Error $_ }
  else { Write-Host "   Got $code instead of 409" -ForegroundColor Red; Show-Error $_ }
}
Write-Host "`nDone.`n" -ForegroundColor Cyan
