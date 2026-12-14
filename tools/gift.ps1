# Packs the whole game into one file that opens with a double-click, without a server: Dead Angle (gift).html
# Run from the project folder:  powershell -ExecutionPolicy Bypass -File tools/gift.ps1
$root = Split-Path $PSScriptRoot -Parent; $enc = New-Object Text.UTF8Encoding $false
$html = [IO.File]::ReadAllText("$root\index.html", $enc)
$html = [regex]::Replace($html, '<script src="(\w+)\.js"></script>', { param($m) $k = $m.Groups[1].Value; $js = [IO.File]::ReadAllText("$root\$k.js", $enc); if ($js -match '</script') { throw "$k.js contains a closing script tag" }; "<script id=`"s-$k`">`n$js`n</script>" })
$w = [IO.File]::ReadAllText("$root\sculptor.js", $enc); $i = $html.IndexOf('<script id="s-maths">')
$html = $html.Substring(0, $i) + "<script type=`"text/plain`" id=`"s-sculptor`">$w</script>`n" + $html.Substring($i)
$out = "$root\gift"; New-Item -ItemType Directory -Force $out | Out-Null
[IO.File]::WriteAllText("$out\Dead Angle.html", $html, $enc); "{0:N0} bytes" -f (Get-Item "$out\Dead Angle.html").Length
