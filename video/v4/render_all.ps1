$ErrorActionPreference = "Stop"
$BLENDER = "C:\Users\schha\.tools\blender-5.3.1-windows-x64\blender.exe"
$BUILD = "D:\agentmesh-video\blender\build_film.py"
$RENDERS = "D:\agentmesh-video\renders"
$CLIPS = "D:\agentmesh-video\renders\clips"
$OV = "D:\agentmesh-video\overlays"
New-Item -ItemType Directory -Force -Path $CLIPS | Out-Null

# Exact claude_script.md durations (seconds) summing to 120.00s (7200 frames @ 60fps)
$specs = @(
  @{ name="s01"; anim=60;  total=8.0  },
  @{ name="s02"; anim=72;  total=8.0  },
  @{ name="s03"; anim=72;  total=10.0 },
  @{ name="s04"; anim=72;  total=14.0 },
  @{ name="s05"; anim=72;  total=10.0 },
  @{ name="s06"; anim=48;  total=9.0  },
  @{ name="s07"; anim=72;  total=10.0 },
  @{ name="s08"; anim=72;  total=10.0 },
  @{ name="s09"; anim=72;  total=17.0 },
  @{ name="s10"; anim=72;  total=11.0 },
  @{ name="s11"; anim=48;  total=6.0  },
  @{ name="s12"; anim=48;  total=7.0  }
)

foreach ($sp in $specs) {
  $s = $sp.name
  $dir = "$RENDERS\$s"
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  Write-Host "=== Rendering $s ($($sp.anim) frames -> $($sp.total)s @ 60fps) ==="
  & $BLENDER --background --python $BUILD -- --scene $s --samples 10 --pct 85
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  # Compute clean playback duration + hold tail so every scene lands on EXACT claude_script.md timing
  $rawDur = $sp.anim / 24.0
  # Stretch gently up to 1.8x max for smooth motion, hold final frame cleanly for reading!
  $stretch = [math]::Min(1.85, $sp.total / $rawDur)
  $motionDur = $rawDur * $stretch
  $holdDur = [math]::Max(0.0, $sp.total - $motionDur)

  $clipOut = "$CLIPS\$s.mp4"
  $ovImg = "$OV\$s.png"
  $fadeOutStart = [math]::Max(0.5, $sp.total - 0.55)

  $vf = "[0:v]setpts=$stretch*PTS,scale=1920:1080:flags=lanczos,fps=60,tpad=stop_mode=clone:stop_duration=$holdDur,trim=duration=$($sp.total),setpts=PTS-STARTPTS[base];" +
        "[1:v]format=rgba,fade=t=in:st=0.25:d=0.45:alpha=1,fade=t=out:st=${fadeOutStart}:d=0.4:alpha=1[ov];" +
        "[base][ov]overlay=0:0:shortest=1[out]"

  ffmpeg -y -framerate 24 -i "$dir\frame_%04d.png" -loop 1 -t $sp.total -i $ovImg `
    -filter_complex $vf -map "[out]" `
    -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -r 60 -t $sp.total -an $clipOut
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "=== Concatenating all 12 scenes + music bed ==="
$concatTxt = "$CLIPS\list.txt"
($specs | ForEach-Object { "file '$CLIPS\$($_.name).mp4'" }) | Set-Content -Path $concatTxt -Encoding ascii
$music = "C:\Users\schha\agentic-web\video\public\audio\music-v2.wav"
$final = "D:\agentmesh-video\out\agentmesh-claude-v4-60fps.mp4"

ffmpeg -y -f concat -safe 0 -i $concatTxt -i $music `
  -map 0:v -map 1:a `
  -c:v copy -c:a aac -b:a 256k -ar 48000 `
  -af "volume=0.38,afade=t=in:st=0:d=0.6,afade=t=out:st=117.0:d=3.0" `
  -t 120.0 $final
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== Extracting contact sheet ==="
ffmpeg -y -i $final -vf "fps=1/10,scale=640:-1,tile=4x3" -frames:v 1 -q:v 3 "D:\agentmesh-video\out\v4-contact-sheet.jpg"
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,codec_type,width,height,r_frame_rate -of json $final
Get-Item $final | Select-Object FullName, @{N='MB';E={[math]::Round($_.Length/1MB,2)}}
