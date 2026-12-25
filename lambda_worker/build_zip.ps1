$ErrorActionPreference = "Stop"

# Build a Linux x86_64 AWS Lambda deployment ZIP for Python 3.11 on Windows.
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$BuildDir = Join-Path $ScriptDir "build"
$OutputZip = Join-Path $ScriptDir "lambda_package.zip"
$Requirements = Join-Path $ScriptDir "requirements.txt"

# Resolve a Python >= 3.11 interpreter (prefer repo .venv, then py launcher 3.12/3.11)
$VenvPython = Join-Path $RepoRoot ".venv\Scripts\python.exe"
$PythonCmd = $null
$PythonArgs = @()

if (Test-Path $VenvPython) {
    $PythonCmd = $VenvPython
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
    foreach ($ver in @("-3.12", "-3.11")) {
        & py $ver -c "import sys" 2>$null
        if ($LASTEXITCODE -eq 0) {
            $PythonCmd = "py"
            $PythonArgs = @($ver)
            break
        }
    }
}

if (-not $PythonCmd) {
    throw "Could not find Python >= 3.11. Create .venv with Python 3.12 (or install Python 3.11/3.12 and the py launcher)."
}

$ResolvedVersion = & $PythonCmd @PythonArgs -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}'); raise SystemExit(0 if sys.version_info >= (3, 11) else 1)"
if ($LASTEXITCODE -ne 0) {
    throw "Selected Python ($PythonCmd $($PythonArgs -join ' ')) is version $ResolvedVersion, but Python >= 3.11 is required."
}
Write-Host "Using Python $ResolvedVersion ($PythonCmd $($PythonArgs -join ' '))"

if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir }
if (Test-Path $OutputZip) { Remove-Item -Force $OutputZip }
New-Item -ItemType Directory -Path $BuildDir | Out-Null

& $PythonCmd @PythonArgs -m pip install `
    --platform manylinux2014_x86_64 `
    --implementation cp `
    --python-version 3.11 `
    --only-binary=:all: `
    --upgrade `
    --target $BuildDir `
    -r $Requirements

if ($LASTEXITCODE -ne 0) {
    throw "pip install failed with exit code $LASTEXITCODE"
}

Copy-Item (Join-Path $ScriptDir "handler.py"), (Join-Path $ScriptDir "schema.py") -Destination $BuildDir

# Use Python's zipfile module so archive paths always use POSIX forward slashes for AWS Lambda on Linux.
& $PythonCmd @PythonArgs -c @"
import os, zipfile
build_dir = r'''$BuildDir'''
output_zip = r'''$OutputZip'''
with zipfile.ZipFile(output_zip, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(build_dir):
        for name in files:
            full_path = os.path.join(root, name)
            arcname = os.path.relpath(full_path, build_dir).replace(os.sep, '/')
            zf.write(full_path, arcname)
"@

if ($LASTEXITCODE -ne 0) {
    throw "Failed to create $OutputZip (exit code $LASTEXITCODE)"
}

$SizeMB = [math]::Round(((Get-Item $OutputZip).Length / 1MB), 2)
Write-Host "Built $OutputZip ($SizeMB MB)"
