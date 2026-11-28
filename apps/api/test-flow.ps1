# TeamForge API: the guide's Step 7 checklists, automated.
# Run from apps\api while `npm run dev` is running in another terminal:
#   powershell -ExecutionPolicy Bypass -File .\test-flow.ps1
# Add -RateLimit to also check that a 6th /agent call within a minute gets 429
# (it uses ~15 extra LLM calls, so it can hit Gemini's free-tier limits).
param([switch]$RateLimit)

$ErrorActionPreference = "Stop"
$API = "http://localhost:8080"
$script:pass = 0; $script:fail = 0

# ---------- helpers ----------
$e = @{}
Get-Content "$PSScriptRoot\.env" | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } |
  ForEach-Object { $e[$Matches[1]] = $Matches[2].Trim() }
$SB = $e.SUPABASE_URL; $ANON = $e.SUPABASE_ANON_KEY

function Call($Method, $Url, $Token, $Body, [switch]$Supabase) {
  $h = @{}
  if ($Supabase) { $h.apikey = $ANON }
  if ($Token) { $h.Authorization = "Bearer $Token" }
  $p = @{ Method = $Method; Uri = $Url; Headers = $h; UseBasicParsing = $true; UserAgent = "teamforge-test" }
  if ($null -ne $Body) { $p.ContentType = "application/json"; $p.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 10 -Compress)) }
  try {
    $r = Invoke-WebRequest @p
    $txt = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    $b = $null; if ($txt) { $b = $txt | ConvertFrom-Json }
    return @{ code = [int]$r.StatusCode; body = $b }
  } catch {
    $resp = $_.Exception.Response
    if (-not $resp) { throw "Can't reach $Url. Is 'npm run dev' running?" }
    $txt = $_.ErrorDetails.Message; $b = $null
    try { $b = $txt | ConvertFrom-Json } catch {}
    return @{ code = [int]$resp.StatusCode; body = $b; raw = $txt }
  }
}
function Check($Name, [bool]$Ok, $Detail) {
  if ($Ok) { $script:pass++; Write-Host "  PASS  $Name" -ForegroundColor Green }
  else { $script:fail++; Write-Host "  FAIL  $Name" -ForegroundColor Red }
  if ($Detail) { Write-Host "        $Detail" -ForegroundColor DarkGray }
}
function Err($r) { if ($r.body.error) { $r.body.error } elseif ($r.body.message) { $r.body.message } else { $r.raw } }
function EmailOf($name) { ($name.ToLower() -replace '[^a-z]+', '.') + "@demo.teamforge.app" }
function SignIn($email) {
  $r = Call Post "$SB/auth/v1/token?grant_type=password" $null @{ email = $email; password = $e.SEED_PASSWORD } -Supabase
  if ($r.code -ne 200) { throw "Sign-in failed for ${email}: $(Err $r)" }
  return @{ token = $r.body.access_token; id = $r.body.user.id }
}

# ---------- flow checklist ----------
Write-Host "`n== Flow checklist ==" -ForegroundColor Cyan
$r = Call Get "$API/health"
Check "GET /health returns ok" ($r.code -eq 200 -and $r.body.ok)

$A = SignIn "aarav.sharma@demo.teamforge.app"
Write-Host "        signed in as A = Aarav Sharma" -ForegroundColor DarkGray

$pr = Call Get "$SB/rest/v1/projects?select=id,owner_id,title&title=eq.SplitSmart" $A.token $null -Supabase
$proj = @($pr.body) | Select-Object -First 1
if (-not $proj.id) { Write-Host "        could not read the SplitSmart project: $($pr.code) $(Err $pr)" -ForegroundColor Red }
$r = Call Post "$API/match" $A.token @{ projectId = $proj.id }
$ranked = @($r.body.data | Where-Object { $_ })
Check "POST /match for SplitSmart returns ranked students" ($r.code -eq 200 -and $ranked.Count -gt 0) $(if ($r.code -eq 200) { "$($ranked.Count) results; top: $($ranked[0].name) - $($ranked[0].why)" } else { "$($r.code): $(Err $r)" })
Check "  ...and the project owner isn't in the list" (-not ($ranked | Where-Object userId -eq $proj.owner_id))

Write-Host "        asking the concierge (10-30 s) ..." -ForegroundColor DarkGray
$r = Call Post "$API/agent" $A.token @{ message = "Build my team for a fintech hack, need React + backend + pitch, free weekends" }
if ($r.code -ne 200) {
  $run = @((Call Get "$SB/rest/v1/agent_runs?select=error&order=created_at.desc&limit=1" $A.token $null -Supabase).body)[0]
  Check "POST /agent returns a team" $false "$($r.code): $(Err $r). Logged cause: $($run.error)"; Write-Host "`nStopping: the rest needs a concierge result." -ForegroundColor Red; exit 1 }
$d = $r.body.data
$picks = @($d.team | Where-Object { $_.pick })
$actions = @($d.actions)
Check "POST /agent returns picks and pending cards" ($picks.Count -ge 1 -and $actions.Count -ge 2 -and -not ($actions | Where-Object status -ne 'pending')) "$($picks.Count) picks, $($actions.Count) actions, LLM review: $($d.llmReview)"
foreach ($t in $picks) { Write-Host "        $($t.role): $($t.pick.name) - $($t.pick.why)" -ForegroundColor DarkGray }

$team = $actions | Where-Object type -eq "create_team" | Select-Object -First 1
$invites = @($actions | Where-Object type -eq "send_invite")
$inv1 = $invites[0]

$r = Call Post "$API/actions/$($inv1.id)/approve" $A.token @{}
$still = (Call Get "$SB/rest/v1/agent_actions?select=status&id=eq.$($inv1.id)" $A.token $null -Supabase).body[0].status
Check "Approving an invite before the team -> 409, card stays pending" ($r.code -eq 409 -and $still -eq 'pending') "$($r.code): $(Err $r); status now '$still'"

$r = Call Post "$API/actions/$($team.id)/approve" $A.token @{}
$res = $r.body.data.result
Check "Approving create_team -> executed with teamId + joinCode" ($r.code -eq 200 -and $r.body.data.status -eq 'executed' -and $res.teamId -and $res.joinCode) "joinCode $($res.joinCode)"
$teamId = $res.teamId; $joinCode = $res.joinCode

$edited = "Hi! Edited by the test script - want to join our fintech team?"
$r = Call Post "$API/actions/$($inv1.id)/approve" $A.token @{ edits = @{ message = $edited } }
$inviteId = $r.body.data.result.inviteId
$row = (Call Get "$SB/rest/v1/agent_actions?select=payload,edited_payload&id=eq.$($inv1.id)" $A.token $null -Supabase).body[0]
Check "Approving an invite with an edited message -> executed" ($r.code -eq 200 -and $r.body.data.status -eq 'executed') "invite to $($inv1.payload.inviteeName)"
Check "  ...payload keeps the original, edited_payload has the edit" ($row.payload.message -ne $edited -and $row.edited_payload.message -eq $edited)
$sent = (Call Get "$SB/rest/v1/messages?select=body&sender_id=eq.$($A.id)&receiver_id=eq.$($inv1.payload.inviteeId)&order=created_at.desc&limit=1" $A.token $null -Supabase).body
Check "  ...and the message sent is the edited text" ($sent -and $sent[0].body -eq $edited)

$r = Call Post "$API/actions/$($inv1.id)/approve" $A.token @{}
$count = @((Call Get "$SB/rest/v1/team_invites?select=id&team_id=eq.$teamId&invitee_id=eq.$($inv1.payload.inviteeId)" $A.token $null -Supabase).body).Count
Check "Approving the same card twice -> 409, only one invite exists" ($r.code -eq 409 -and $count -eq 1) "$($r.code): $(Err $r); invites: $count"

$B = SignIn (EmailOf $inv1.payload.inviteeName)
Write-Host "        signed in as B = $($inv1.payload.inviteeName)" -ForegroundColor DarkGray
$r = Call Post "$API/invites/$inviteId/accept" $B.token @{}
Check "B accepts the invite -> joins the team" ($r.code -eq 200) "$($r.code) $(Err $r)"
$r = Call Post "$API/invites/$inviteId/accept" $B.token @{}
Check "  ...accepting again -> 409" ($r.code -eq 409) "$($r.code): $(Err $r)"

$taken = @($A.id) + @($picks | ForEach-Object { $_.pick.userId })
$cName = @('Zoya Ali', 'Manav Saxena', 'Priya Banerjee', 'Omar Siddiqui') | Where-Object { $taken -notcontains (SignIn (EmailOf $_)).id } | Select-Object -First 1
$C = SignIn (EmailOf $cName)
$r = Call Post "$API/teams/join" $C.token @{ code = $joinCode }
Check "A third student joins with the QR join code" ($r.code -eq 200) "$cName -> $($r.code) $(Err $r)"

# ---------- security checklist ----------
Write-Host "`n== Security checklist ==" -ForegroundColor Cyan
$msgs = @((Call Get "$SB/rest/v1/messages?select=sender_id,receiver_id" $A.token $null -Supabase).body)
$foreign = @($msgs | Where-Object { $_.sender_id -ne $A.id -and $_.receiver_id -ne $A.id })
Check "A sees only A's messages" ($foreign.Count -eq 0) "$($msgs.Count) visible, $($foreign.Count) belong to others"

$r = Call Post "$SB/rest/v1/agent_actions" $A.token @{ user_id = $A.id; type = 'send_message'; payload = @{}; status = 'pending' } -Supabase
Check "A cannot insert agent_actions directly" ($r.code -ge 400) "$($r.code): $(Err $r)"

$r = Call Get "$SB/rest/v1/users?select=id" $null $null -Supabase
Check "Logged out (anon key only) sees no profiles" (($r.code -eq 200 -and @($r.body).Count -eq 0) -or $r.code -ge 400) "$($r.code)$(if ($r.code -eq 200) { ", $(@($r.body).Count) rows" } else { ": $(Err $r)" })"

$other = $invites | Select-Object -Skip 1 -First 1
if (-not $other) { $other = $inv1 }
$r = Call Post "$API/actions/$($other.id)/approve" $B.token @{}
Check "B cannot approve A's action -> 404" ($r.code -eq 404) "$($r.code): $(Err $r)"

$leaks = Get-ChildItem "$PSScriptRoot\..\web", "$PSScriptRoot\..\mobile" -Recurse -File -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -notlike '.env' -and $_.FullName -notmatch '\\node_modules\\' } |
  Select-String -SimpleMatch -Pattern @($e.SUPABASE_SERVICE_ROLE_KEY, $e.GEMINI_API_KEY, $e.LLM_API_KEY | Where-Object { $_ }) -List
Check "Secret keys appear nowhere in apps\web or apps\mobile" (-not $leaks) ($leaks | ForEach-Object { $_.Path })

if ($RateLimit) {
  Write-Host "        firing 6 /agent calls ..." -ForegroundColor DarkGray
  $codes = 1..6 | ForEach-Object { (Call Post "$API/agent" $A.token @{ message = "rate limit test, React" }).code }
  Check "A 6th /agent call within a minute -> 429" ($codes -contains 429) ($codes -join ', ')
} else {
  Write-Host "  SKIP  6th /agent call -> 429 (run with -RateLimit, a minute after this run)" -ForegroundColor DarkYellow
}

Write-Host "`n$($script:pass) passed, $($script:fail) failed`n" -ForegroundColor $(if ($script:fail) { 'Red' } else { 'Green' })
