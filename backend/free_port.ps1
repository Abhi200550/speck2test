# Stops whatever is listening on the given TCP port (default: Spec2Test API port).
param(
    [int]$Port = 8001
)
$ErrorActionPreference = 'SilentlyContinue'
try {
    Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
} catch {}
