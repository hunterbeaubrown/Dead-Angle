param($root=(Split-Path $PSScriptRoot),$port=$(if($env:PORT){$env:PORT}else{8123}))
# Small local web server for playing and testing. Serves only files inside the project.
$root=[IO.Path]::GetFullPath($root).TrimEnd('\')
$l=New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$port/"); $l.Start()
while($l.IsListening){
  $c=$l.GetContext(); $r=$c.Response; $r.Headers.Add('Cache-Control','no-store')
  try {
    $n=[Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/'); if(!$n -or $n.EndsWith('/')){$n+='index.html'}
    $f=[IO.Path]::GetFullPath((Join-Path $root $n))
    if($f.StartsWith($root+'\') -and (Test-Path -LiteralPath $f -PathType Leaf)){
      $b=[IO.File]::ReadAllBytes($f)
      $r.ContentType= if($f -like '*.js'){'text/javascript; charset=utf-8'}elseif($f -like '*.html'){'text/html; charset=utf-8'}else{'application/octet-stream'}
      $r.OutputStream.Write($b,0,$b.Length)
    } else {$r.StatusCode=404}
  } catch {}
  try {$r.Close()} catch {}
}