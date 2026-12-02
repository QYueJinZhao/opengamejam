param(
    [Parameter(Mandatory)][string]$SshKeyPath,
    [switch]$EnableIpHttps,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$config = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'remote-deploy.json') | ConvertFrom-Json
$server = $config.server
$frontend = $config.frontend
$tls = $config.tls
$hostName = $server.host
$route = $frontend.publicPath
$remoteRoot = $frontend.remoteRoot
$nginxConfig = $frontend.nginxConfigPath
if ($hostName -notmatch '^[0-9.]+$' -or $server.user -notmatch '^[a-z_][a-z0-9_-]*$' -or
    $route -notmatch '^/[a-z0-9-]+/$' -or $remoteRoot -notmatch '^/opt/[a-z0-9-]+$' -or
    $nginxConfig -notmatch '^/etc/nginx/public-apps\.d/[a-z0-9-]+\.conf$' -or $frontend.distPath -ne 'dist') {
    throw 'Unexpected deployment configuration'
}
if ($EnableIpHttps -and ($tls.certbot -notmatch '^/opt/[a-z0-9-]+/bin/certbot$' -or
    $tls.existingServerName -notmatch '^[a-z0-9.-]+$')) {
    throw 'Unexpected certificate provisioning configuration'
}
$sshKey = (Resolve-Path -LiteralPath $SshKeyPath).Path
$knownHosts = (Resolve-Path -LiteralPath (Join-Path $project $server.sshKnownHostsPath)).Path
$target = "$($server.user)@$hostName"
$httpUrl = "http://$hostName$route"
$url = "https://$hostName$route"
$options = @('-i', $sshKey, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=yes', '-o', "UserKnownHostsFile=$knownHosts")
$ssh = @('-T', '-p', [string]$server.sshPort) + $options + @($target)
$scp = @('-P', [string]$server.sshPort) + $options

function Invoke-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with $LASTEXITCODE" }
}

function Write-AsciiLines([string]$Path, [string[]]$Lines) {
    [IO.File]::WriteAllText($Path, ($Lines -join [char]10) + [char]10, [Text.Encoding]::ASCII)
}

Push-Location -LiteralPath $project
try {
    $commit = Invoke-Checked 'git' @('rev-parse', 'HEAD')
    if (-not $DryRun -and (Invoke-Checked 'git' @('status', '--porcelain', '--', '.'))) {
        throw 'Commit the deployment source before publishing'
    }
    Invoke-Checked 'npm' @('test')
    Invoke-Checked 'npm' @('run', 'build', '--', "--base=$route")

    $dist = (Resolve-Path -LiteralPath $frontend.distPath).Path
    if (-not (Test-Path -LiteralPath (Join-Path $dist 'index.html') -PathType Leaf)) {
        throw 'Build produced no index.html'
    }
    $releaseId = "$($commit.Substring(0, 12))-$([DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ'))"
    $items = @(Get-ChildItem -File -Recurse -LiteralPath $dist)
    if (($items | Measure-Object -Sum Length).Sum -gt 2MB) { throw 'Build exceeds 2 MiB' }
    Write-Host "Release $releaseId to $url ($($items.Count) built files)"
    if ($EnableIpHttps) { Write-Host "Provision the IP certificate and renewal using $($tls.certbot)" }
    if ($DryRun) { return }

    $temp = Join-Path ([IO.Path]::GetTempPath()) "overload-express-3d-$releaseId"
    New-Item -ItemType Directory -Path $temp | Out-Null
    $stage = $null
    $activationStarted = $false
    $keepRemoteStage = $false
    try {
        $releaseManifest = [ordered]@{ project = 'overload-express-3d'; commit = $commit; release = $releaseId }
        $releaseManifest | ConvertTo-Json -Compress |
            Set-Content -NoNewline -Encoding utf8 -LiteralPath (Join-Path $dist 'release.json')
        $items = @(Get-ChildItem -File -Recurse -LiteralPath $dist | Sort-Object FullName)
        $checksums = foreach ($file in $items) {
            $relative = [IO.Path]::GetRelativePath($dist, $file.FullName).Replace('\', '/')
            if ($relative -notmatch '^[a-zA-Z0-9_./-]+$') { throw "Unexpected build path: $relative" }
            "$((Get-FileHash -LiteralPath $file.FullName).Hash.ToLowerInvariant())  $relative"
        }
        $archive = Join-Path $temp 'site.tar.gz'
        $fileHashes = Join-Path $temp 'files.sha256'
        $archiveHash = Join-Path $temp 'archive.sha256'
        $download = Join-Path $temp 'verify-body'
        Invoke-Checked 'tar' @('-czf', $archive, '-C', $dist, '.')
        Write-AsciiLines $fileHashes $checksums
        Write-AsciiLines $archiveHash @("$((Get-FileHash -LiteralPath $archive).Hash.ToLowerInvariant())  site.tar.gz")

        $stage = Invoke-Checked 'ssh' ($ssh + @('mktemp -d /tmp/overload-express-3d.XXXXXXXX'))
        if ($stage -notmatch '^/tmp/overload-express-3d\.[A-Za-z0-9]+$') { throw 'Unexpected remote staging path' }
        $remoteDest = $target + ':' + $stage + '/'
        $inputs = @($archive, $fileHashes, $archiveHash, (Join-Path $PSScriptRoot 'server-release.sh'))
        if ($EnableIpHttps) { $inputs += Join-Path $PSScriptRoot 'server-ip-tls.sh' }
        Invoke-Checked 'scp' ($scp + $inputs + @($remoteDest))
        $activate = "$stage/server-release.sh activate $remoteRoot $route $hostName $nginxConfig $releaseId $stage"
        $activationStarted = $true
        Invoke-Checked 'ssh' ($ssh + @("bash $activate"))
        if ($EnableIpHttps) {
            $bootstrap = "$stage/server-ip-tls.sh bootstrap $remoteRoot $route $hostName $($tls.certbot) $($tls.existingServerName)"
            Invoke-Checked 'ssh' ($ssh + @("bash $bootstrap"))
        }
        foreach ($row in $checksums) {
            $expected, $path = $row -split '  ', 2
            $resourceUrl = if ($path -eq 'index.html') { $url } else { $url + $path }
            Invoke-Checked 'curl.exe' @('--fail', '--silent', '--show-error', '--max-time', '20',
                '--retry', '1', '--output', $download, $resourceUrl)
            if ((Get-FileHash -LiteralPath $download).Hash -ine $expected) { throw "Public hash mismatch: $path" }
        }
        Invoke-Checked 'node' @('tests/smoke_public.mjs', $httpUrl, $commit, $releaseId)
        Write-Host "Public release verified: $url ($($checksums.Count) matching hashes, Git $commit)"
    } catch {
        $failure = $_
        if ($activationStarted) {
            $undo = "$stage/server-release.sh rollback $remoteRoot $route $hostName $nginxConfig $releaseId $stage"
            try {
                Invoke-Checked 'ssh' ($ssh + @("bash $undo"))
            } catch {
                $keepRemoteStage = $true
                throw "Release $releaseId failed and its deployed state must be checked. Staging directory: $stage"
            }
        }
        throw $failure
    } finally {
        if (!$keepRemoteStage -and $stage -match '^/tmp/overload-express-3d\.[A-Za-z0-9]+$') {
            & ssh @ssh "rm -f -- $stage/site.tar.gz $stage/files.sha256 $stage/archive.sha256 $stage/server-release.sh $stage/server-ip-tls.sh && rmdir -- $stage"
            if ($LASTEXITCODE -ne 0) { Write-Warning 'Remote staging files need review' }
        }
        foreach ($name in @('site.tar.gz', 'files.sha256', 'archive.sha256', 'verify-body')) {
            $file = Join-Path $temp $name
            if (Test-Path -LiteralPath $file -PathType Leaf) { Remove-Item -LiteralPath $file }
        }
        Remove-Item -LiteralPath $temp
    }
} finally {
    Pop-Location
}
