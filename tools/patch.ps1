param([string]$PatchFile, [string]$Root)
# Format:  @@ file   then any number of   <<<\nold\n===\nnew\n>>>   blocks. Each old text must occur exactly once.
$enc = New-Object Text.UTF8Encoding $false
$t = [IO.File]::ReadAllText($PatchFile, $enc).Replace("`r`n", "`n")
$bad = 0; $ok = 0
foreach ($sec in ($t -split '(?m)^@@ ' | Where-Object { $_.Trim() })) {
  $nl = $sec.IndexOf("`n"); $file = $sec.Substring(0, $nl).Trim(); $path = Join-Path $Root $file; $s = [IO.File]::ReadAllText($path, $enc).Replace("`r`n", "`n")
  foreach ($m in [regex]::Matches($sec, '(?s)<<<\n(.*?)\n===\n(.*?)\n?>>>')) {
    $a = $m.Groups[1].Value; $b = $m.Groups[2].Value; $i = $s.IndexOf($a, [StringComparison]::Ordinal)
    if ($i -lt 0) { $bad++; "MISSING ${file}: " + $a.Substring(0, [Math]::Min(110, $a.Length)); continue }
    if ($s.IndexOf($a, $i + 1, [StringComparison]::Ordinal) -ge 0) { $bad++; "AMBIGUOUS ${file}: " + $a.Substring(0, [Math]::Min(110, $a.Length)); continue }
    $s = $s.Substring(0, $i) + $b + $s.Substring($i + $a.Length); $ok++
  }
  [IO.File]::WriteAllText($path, $s, $enc)
}
"$ok applied, $bad failed"
