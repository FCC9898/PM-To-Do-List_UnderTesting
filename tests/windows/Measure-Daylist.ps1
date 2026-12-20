# Read-only sampling. CPU is a percentage of total logical processor capacity.
param([ValidateRange(1,3600)][int]$Seconds = 60)
$previous = @{}
$clock = [Diagnostics.Stopwatch]::StartNew()
$last = 0
for ($i = 0; $i -le $Seconds; $i++) {
    $apps = @(Get-Process -Name Daylist -ErrorAction SilentlyContinue)
    if (!$apps.Count) { throw 'Start Daylist before sampling.' }
    $now = $clock.Elapsed.TotalSeconds
    $current = @{}
    $cpu = 0
    $privateBytes = 0
    $working = 0
    foreach ($app in $apps) {
        $current[$app.Id] = $app.CPU
        if ($previous.ContainsKey($app.Id)) {
            $cpu += [Math]::Max(0.0, ($current[$app.Id] - $previous[$app.Id]))
        }
        $privateBytes += $app.PrivateMemorySize64
        $working += $app.WorkingSet64
    }
    if ($i) {
        [pscustomobject]@{
            Seconds = [Math]::Round($now,1)
            Processes = $apps.Count
            PrivateMiB = [Math]::Round($privateBytes / 1MB,1)
            WorkingSetSumMiB = [Math]::Round($working / 1MB,1)
            CpuPercent = [Math]::Round(100 * $cpu / ($now - $last) / [Environment]::ProcessorCount,2)
        }
    }
    $previous = $current
    $last = $now
    if ($i -lt $Seconds) { Start-Sleep -Seconds 1 }
}
