$ErrorActionPreference = "Stop"
$RENDERS = "D:\agentmesh-video\renders"
$CLIPS = "D:\agentmesh-video\renders\clips"
$OV = "D:\agentmesh-video\overlays"

$specs = @(
  @{ name="s01"; anim=60;  total=8.0;  padTop=0   },
  @{ name="s02"; anim=72;  total=8.0;  padTop=0   },
  @{ name="s03"; anim=72;  total=10.0; padTop=155 },
  @{ name="s04"; anim=72;  total=14.0; padTop=155 },
  @{ name="s05"; anim=72;  total=10.0; padTop=0   },
  @{ name="s06"; anim=48;  total=9.0;  padTop=155 },
  @{ name="s07"; anim=72;  total=10.0; padTop=0   },
  @{ name="s08"; anim=72;  total=10.0; padTop=0   },
  @{ name="s09"; anim=72;  total=17.0; padTop=155 },
  @{ name="s10"; anim=72;  total=11.0; padTop=0   },
  @{ name="s11"; anim=48;  total=6.0;  padTop=0   },
  @{ name="s12"; anim=48;  total=7.0;  padTop=0   }
)

foreach ($sp in $specs) {
  $s = $sp.name
  $dir = "$RENDERS\$s"
  $rawDur = $sp.anim / 24.0
  $stretch = [math]::Min(1.85, $sp.total / $rawDur)
  $motionDur = $rawDur * $stretch
  $holdDur = [math]::Max(0.0, $sp.total - $motionDur)
  $clipOut = "$CLIPS\$s.mp4"
  $ovImg = "$OV\$s.png"
  $fadeOutStart = [math]::Max(0.5, $sp.total - 0.55)

  if ($sp.padTop -gt 0) {
    $innerH = 1080 - $sp.padTop
    $innerW = [int]([math]::Round($innerH * 16 / 9))
    $padX = [int]((1920 - $innerW) / 2)
    $baseFilter = "[0:v]setpts=$stretch*PTS,scale=${innerW}:${innerH}:flags=lanczos,pad=1920:1080:${padX}:$($sp.padTop):color=#08090b,fps=60,tpad=stop_mode=clone:stop_duration=$holdDur,trim=duration=$($sp.total),setpts=PTS-STARTPTS[base];"
  } else {
    $baseFilter = "[0:v]setpts=$stretch*PTS,scale=1920:1080:flags=lanczos,fps=60,tpad=stop_mode=clone:stop_duration=$holdDur,trim=duration=$($sp.total),setpts=PTS-STARTPTS[base];"
  }

  $vf = $baseFilter + "[1:v]format=rgba,fade=t=in:st=0.25:d=0.45:alpha=1,fade=t=out:st=${fadeOutStart}:d=0.4:alpha=1[ov];[base][ov]overlay=0:0:shortest=1[out]"

  ffmpeg -y -loglevel error -framerate 24 -i "$dir\frame_%04d.png" -loop 1 -t $sp.total -i $ovImg `
    -filter_complex $vf -map "[out]" `
    -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -r 60 -t $sp.total -an $clipOut
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  Write-Host "  re-composited $s.mp4 (padTop=$($sp.padTop))"
}

$concatTxt = "$CLIPS\list.txt"
($specs | ForEach-Object { "file '$CLIPS\$($_.name).mp4'" }) | Set-Content -Path $concatTxt -Encoding ascii
$music = "C:\Users\schha\agentic-web\video\public\audio\music-v2.wav"
$final = "D:\agentmesh-video\out\agentmesh-claude-v4-60fps.mp4"

ffmpeg -y -loglevel error -f concat -safe 0 -i $concatTxt -i $music `
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 `
  -af "volume=0.38,afade=t=in:st=0:d=0.6,afade=t=out:st=117.0:d=3.0" `
  -t 120.0 $final
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Extract ONE exact mid-frame per scene (S01..S12) for 100% honest 12-scene visual check!
$mids = @(4, 12, 22, 34, 45, 55, 65, 74, 90, 102, 110, 117)
$checkDir = "D:\agentmesh-video\out\review"
New-Item -ItemType Directory -Force -Path $checkDir | Out-Null
for ($i = 0; $i -lt $mids.Count; $i++) {
  $sec = $mids[$i]
  $tag = "s{0:D2}" -f ($i + 1)
  ffmpeg -y -loglevel error -ss $sec -i $final -frames:v 1 -q:v 2 "$checkDir\$tag.jpg"
}
ffmpeg -y -loglevel error -pattern_type glob -i "$checkDir\*.jpg" -vf "scale=640:-1,tile=4x3" -frames:v 1 -q:v 3 "D:\agentmesh-video\out\v4-review-grid.jpg" 2>$null
if ($LASTEXITCODE -ne 0) {
  # Windows ffmpeg fallback without glob
  ffmpeg -y -loglevel error -start_number 1 -i "$checkDir\s%02d.jpg" -vf "scale=640:-1,tile=4x3" -frames:v 1 -q:v 3 "D:\agentmesh-video\out\v4-review-grid.jpg"
}
Get-Item $final | Select-Object FullName, @{N='MB';E={[math]::Round($_.Length/1MB,2)}}
ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,width,height,r_frame_rate -of json $final
