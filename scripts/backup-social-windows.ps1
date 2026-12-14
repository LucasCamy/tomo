#requires -Version 7.4
# Manual off-node snapshot. No plaintext archive is written to disk.
param([string]$Verify)
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Requer DPAPI do Windows.' }
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$folder = Join-Path $env:LOCALAPPDATA 'Tomo\Backups'
$tables = @('auth.users','auth.identities','tomo_social.participants','tomo_social.shared_shelves',
  'tomo_private.readers','tomo_private.profiles','tomo_private.friendships','tomo_private.blocks',
  'tomo_private.registration','tomo_private.suspended','tomo_private.daily_usage')
$adminTables = @('tomo_private.admin_owner','tomo_private.reports','tomo_private.admin_audit')
$teamTables = @('tomo_private.team_history','tomo_private.team_usage','tomo_private.team_credits')
$interactionTables = @('tomo_private.shelf_interactions')
$discussionTables = @('tomo_private.comments','tomo_private.comment_reactions','tomo_private.discussion_usage','tomo_private.notifications')
function Invoke-TomoArchiveTool([string[]]$Arguments, [byte[]]$Bytes) {
  $start = [Diagnostics.ProcessStartInfo]::new('kubectl')
  $start.UseShellExecute = $false
  $start.RedirectStandardInput = $true
  $start.RedirectStandardOutput = $true
  foreach ($part in @('-n','tomo','exec','-i','deploy/tomo-db','-c','db','--') + $Arguments) {
    $start.ArgumentList.Add($part)
  }
  $stream = [IO.MemoryStream]::new()
  $process = [Diagnostics.Process]::Start($start)
  try {
    $read = $process.StandardOutput.BaseStream.CopyToAsync($stream)
    if ($Bytes) { $process.StandardInput.BaseStream.Write($Bytes,0,$Bytes.Length) }
    $process.StandardInput.Close()
    $read.GetAwaiter().GetResult() | Out-Null
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw 'Falha ao gerar ou validar a cópia.' }
    return ,$stream.ToArray()
  } finally {
    $stream.Dispose()
    $process.Dispose()
  }
}
if (!$Verify) {
  $options = @('pg_dump','-h','127.0.0.1','-U','supabase_admin','-d','postgres','--data-only','-Fc','--strict-names')
  foreach ($table in ($tables + $adminTables + $discussionTables + $interactionTables + $teamTables)) { $options += @('-t',$table) }
  $options += @('-t','tomo_private.team_history_sequence_no_seq')
  $archive = Invoke-TomoArchiveTool $options
  $sealed = [Security.Cryptography.ProtectedData]::Protect($archive,$null,$scope)
  [void][IO.Directory]::CreateDirectory($folder)
  $Verify = Join-Path $folder ("social-{0}.dump.dpapi" -f [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ'))
  [IO.File]::WriteAllBytes($Verify,$sealed)
}
$copy = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($Verify),$null,$scope)
$listing = [Text.Encoding]::UTF8.GetString((Invoke-TomoArchiveTool @('pg_restore','-l') $copy))
if ($archive -or $listing.Contains('TABLE DATA tomo_private admin_owner ')) { $tables += $adminTables }
if ($archive -or $listing.Contains('TABLE DATA tomo_private comments ')) { $tables += $discussionTables }
if ($archive -or $listing.Contains('TABLE DATA tomo_private shelf_interactions ')) { $tables += $interactionTables }
if ($archive -or $listing.Contains('TABLE DATA tomo_private team_history ')) {
  $tables += $teamTables
  if (!$listing.Contains('SEQUENCE SET tomo_private team_history_sequence_no_seq ')) { throw 'Sequência do histórico ausente' }
}
foreach ($table in $tables) {
  if (!$listing.Contains('TABLE DATA ' + $table.Replace('.',' ') + ' ')) { throw "Tabela ausente $table" }
}
[void](Invoke-TomoArchiveTool @('pg_restore','-f','/dev/null') $copy)
Write-Output "Cópia validada em $Verify"
