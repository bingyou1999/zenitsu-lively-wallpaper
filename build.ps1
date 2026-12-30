param([switch]$WebOnly)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    $stage = Join-Path $PSScriptRoot 'build/Lively'
    $dist = Join-Path $PSScriptRoot 'dist'
    $icons = Join-Path $PSScriptRoot 'build/Icons'
    foreach ($folder in $stage,$icons,$dist) {
        New-Item -ItemType Directory -Path $folder -Force | Out-Null
    }
    $files = @('LivelyInfo.json','LivelyProperties.json','thumbnail.jpg','zenitsu.id',
               'paths.js','light.js','storm.js','ink.js')
    foreach ($name in $files) { Copy-Item -LiteralPath "web/$name" -Destination $stage }
    # Never package live icon coordinates, even if run against a used working copy.
    $empty = '{"time":0,"width":0,"height":0,"icons":[],"events":[]}'
    [IO.File]::WriteAllText("$stage/state.json",$empty,$utf8)
    [IO.File]::WriteAllText("$stage/state.js","window.receiveCharge($empty);",$utf8)
    $wide = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PSScriptRoot/web/zenitsu.png"))
    $tall = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PSScriptRoot/web/source.jpg"))
    $media = "window.embedded=['data:image/png;base64,$wide','data:image/jpeg;base64,$tall'];"
    [IO.File]::WriteAllText("$stage/media.js",$media,$utf8)
    $html = [IO.File]::ReadAllText("$PSScriptRoot/web/index.html")
    $anchor = '<script src="paths.js">'
    if (!$html.Contains($anchor)) { throw 'Missing script anchor' }
    $page = $html.Replace($anchor,'<script src="media.js"></script>' + $anchor).Replace('url(zenitsu.png)','url(thumbnail.jpg)')
    [IO.File]::WriteAllText("$stage/index.html",$page,$utf8)
    $names = $files + @('index.html','media.js','state.js','state.json')
    $paths = @($names | ForEach-Object { Join-Path $stage $_ })
    Compress-Archive -LiteralPath $paths -DestinationPath "$dist/Zenitsu-Lively.zip" -Force
    $artifacts = @('Zenitsu-Lively.zip','Zenitsu-Preview.html')

    # Inline the local media and demo only in the standalone browser preview.
    $page = $html.Replace("default-src 'self';", "default-src 'none'; script-src 'unsafe-inline';")
    $page = $page.Replace('url(zenitsu.png)','none').Replace($anchor,"<script>window.standalone=true;$media</script>" + $anchor)
    foreach ($name in 'paths','light','ink','storm') {
        $js = [IO.File]::ReadAllText("$stage/$name.js")
        $page = $page.Replace(('<script src="{0}.js">' -f $name),('<script>' + $js))
    }
    [IO.File]::WriteAllText("$dist/Zenitsu-Preview.html",$page,$utf8)
    if (!$WebOnly) {
        $csc = "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        $params = @('/nologo','/codepage:65001','/platform:x64','/optimize+','/r:Accessibility.dll',
                    '/r:System.Runtime.Serialization.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll',
                    'native\Tray.cs','native\Icons.cs')
        & $csc /target:exe /main:BindingTests '/out:build\BindingTests.exe' @params tests\BindingTests.cs
        if ($LASTEXITCODE) { throw 'Test compilation failed' }
        & "$PSScriptRoot/build/BindingTests.exe"
        if ($LASTEXITCODE) { throw 'Binding test failed' }
        & $csc /target:winexe '/out:build\Icons\ZenitsuIcons.exe' @params
        if ($LASTEXITCODE) { throw 'Helper compilation failed' }
        [IO.File]::WriteAllText("$icons/INSTALL.txt",[IO.File]::ReadAllText("$PSScriptRoot/docs/INSTALL.md"),[Text.Encoding]::UTF8)
        Compress-Archive -LiteralPath "$icons/ZenitsuIcons.exe","$icons/INSTALL.txt" -DestinationPath "$dist/Zenitsu-Icons.zip" -Force
        $artifacts += 'Zenitsu-Icons.zip'
    }
    $sums = foreach ($file in $artifacts) {
        $hash = (Get-FileHash -LiteralPath "$dist/$file" -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $file"
    }
    [IO.File]::WriteAllLines("$dist/SHA256SUMS.txt",[string[]]$sums,$utf8)
    $sums
} finally { Pop-Location }
