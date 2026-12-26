$ErrorActionPreference = 'Stop'
$originalExe = $env:IRRIGATION_EXE
$originalPath = $env:Path
Push-Location $PSScriptRoot
$buildDir = Join-Path $PSScriptRoot '../Irrigation Dashboard and Control Interface/runtime/controller'
try {
    $clion = Get-ChildItem "$env:ProgramFiles\JetBrains" -Directory -Filter "CLion*" -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
    if ($clion) {
        $env:Path = "$clion\bin\mingw\bin;$clion\bin\ninja\win\x64;$clion\plugins\cmake\bin\cmake\win\x64\bin;$originalPath"
    }
    cmake -S . -B $buildDir -G Ninja
    if ($LASTEXITCODE) { throw 'Configuration failed' }
    cmake --build $buildDir
    if ($LASTEXITCODE) { throw 'Build failed' }
    $env:Path = $originalPath
    $env:IRRIGATION_EXE = Join-Path $buildDir 'irrigation_controller.exe'
    python tests/test_controller.py
    if ($LASTEXITCODE) { throw 'Tests failed' }
} finally {
    $env:Path = $originalPath
    $env:IRRIGATION_EXE = $originalExe
    Pop-Location
}
