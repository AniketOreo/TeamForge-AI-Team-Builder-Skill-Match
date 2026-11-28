# Prints what the API logged, so failures can be fixed. Run from apps\api.
$e = @{}
Get-Content "$PSScriptRoot\.env" | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } | ForEach-Object { $e[$Matches[1]] = $Matches[2].Trim() }
$S = @{ apikey = $e.SUPABASE_SERVICE_ROLE_KEY; Authorization = "Bearer $($e.SUPABASE_SERVICE_ROLE_KEY)" }
# Windows PowerShell 5.1 returns a JSON array as ONE object; ForEach-Object unrolls it into real items.
function Q($path) { Invoke-RestMethod "$($e.SUPABASE_URL)/rest/v1/$path" -UserAgent "teamforge-cli" -Headers $S | ForEach-Object { $_ } }
function N($path) { @(Q $path).Count }
"AI provider in .env : $(if ($e.GEMINI_API_KEY) { 'Gemini (' + $e.GEMINI_MODEL + ')' } else { 'OpenAI' })"
"Users     : $(N 'users?select=id') total, $(N 'users?select=id&embedding=is.null') without embedding"
"Projects  : $(N 'projects?select=id') total, $(N 'projects?select=id&embedding=is.null') without embedding"
"Skills    : $(N 'skills?select=id')"
"Project titles: $((Q 'projects?select=title&order=title' | ForEach-Object { $_.title }) -join ', ')"
""
"--- last 3 concierge runs ---"
Q 'agent_runs?select=created_at,status,error,trace&order=created_at.desc&limit=3' | ForEach-Object {
  "[$($_.created_at)] $($_.status)"
  if ($_.error) { "  error: $($_.error)" }
  $_.trace | ForEach-Object { $_ } | Where-Object { $_.step } | ForEach-Object { "  step $($_.step): $($_.detail)" }
}
