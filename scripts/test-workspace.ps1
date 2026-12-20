$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$root = Join-Path ([IO.Path]::GetTempPath()) ('jobpilot-workspace-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$acl = Get-Acl -LiteralPath $root
$acl.SetAccessRuleProtection($true, $false)
foreach ($entry in @($acl.Access)) { $acl.RemoveAccessRuleAll($entry) }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($identity, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'))
Set-Acl -LiteralPath $root -AclObject $acl
$portProbe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$portProbe.Start()
$port = $portProbe.LocalEndpoint.Port
$portProbe.Stop()
if (Get-NetTCPConnection -State Listen -LocalPort 43179 -ErrorAction SilentlyContinue) { throw 'Application test port in use.' }
$pgdata = Join-Path $root 'pgdata'
$pgPassword = [guid]::NewGuid().ToString('N')
$appPassword = [guid]::NewGuid().ToString('N')
$passwordFile = Join-Path $root 'bootstrap-secret'
[IO.File]::WriteAllText($passwordFile, $pgPassword)
try {
    & initdb.exe -D $pgdata -U jobpilot_admin --auth=scram-sha-256 "--pwfile=$passwordFile" --encoding=UTF8 --locale=C --no-instructions
    if ($LASTEXITCODE) { throw 'initdb failed.' }
} finally { Remove-Item -LiteralPath $passwordFile -ErrorAction SilentlyContinue }
$log = Join-Path $root 'postgres.error.log'
$postgres = Start-Process -FilePath (Get-Command postgres.exe).Source -ArgumentList @('-D', ('"' + $pgdata + '"'), '-h', '127.0.0.1', '-p', $port) -PassThru -WindowStyle Hidden -RedirectStandardError $log -RedirectStandardOutput (Join-Path $root 'postgres.output.log')
try {
    $env:PGPASSWORD = $pgPassword
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        & pg_isready.exe -q -h 127.0.0.1 -p $port
        if (-not $LASTEXITCODE) { break }
        if ($postgres.HasExited) { Get-Content -LiteralPath $log -Tail 10; throw 'PostgreSQL exited during startup.' }
        Start-Sleep -Milliseconds 250
    }
    @"
CREATE ROLE jobpilot_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '$appPassword';
CREATE DATABASE jobpilot_workspace_test;
"@ | & psql.exe -X -w -h 127.0.0.1 -p $port -U jobpilot_admin -d postgres -v ON_ERROR_STOP=1
    if ($LASTEXITCODE) { throw 'Synthetic database creation failed.' }
    $env:DATABASE_URL = "postgresql://jobpilot_app:${appPassword}@127.0.0.1:${port}/jobpilot_workspace_test?schema=public"
    $env:DIRECT_URL = "postgresql://jobpilot_admin:${pgPassword}@127.0.0.1:${port}/jobpilot_workspace_test?schema=public"
    $env:NEXT_TELEMETRY_DISABLED = '1'
    $env:CHECKPOINT_DISABLE = '1'
    foreach ($name in 'OPENAI_API_KEY','OPENROUTER_API_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','JOBPILOT_RESET_WEBHOOK_SECRET') {
        Remove-Item "Env:$name" -ErrorAction SilentlyContinue
    }
    & node scripts/test-workspace.mjs
    if ($LASTEXITCODE) { throw 'Synthetic workspace test failed.' }
} finally {
    if (-not $postgres.HasExited) { & pg_ctl.exe -D $pgdata -m fast -w stop }
    'Disposable fixture stopped.'
}
