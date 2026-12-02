# DermaSwine AI capstone demo

The current video is a **59-second dynamic keynote edit of actual app interaction recordings**, with concise natural narration. [Open the 1080p MP4](out/DermaSwine_AI_Dynamic_Demo_59s.mp4), [lighter 720p MP4](out/DermaSwine_AI_Dynamic_Demo_light.mp4), [subtitles](out/DermaSwine_AI_Dynamic_Demo.srt), or [storyboard](out/storyboard-contact-sheet.jpg). Rebuild instructions and capture provenance are in [actual/README.md](actual/README.md).

The edit is 1920 x 1080 at 60 fps, with 18 action segments, 0.2-second transitions, quick headline entrances, and an original rhythmic score. Waiting is trimmed and actions are accelerated; no clip is slowed to fill time. The original 25 fps browser recordings use motion interpolation for smoother movement in this edit. All video work is isolated in this folder.

The UI is captured from the actual app. Screening values and records are staged local demo data and are labeled in the film. The actual Camera component uses a disclosed prerecorded reference feed. Live model accuracy and cloud sync are not demonstrated. The earlier illustrated draft is archived as `out/DermaSwine_AI_Illustrated_Draft_superseded.mp4`; its legacy scripts below are not the current build.

## Files

- `actual/dynamic.json`: current eight chapters, 18 source trims, timing, and concise script.
- `actual/voiceover.json`: earlier three-minute script.
- `actual/prepare_narration.py`: current neural narration generation.
- `actual/record-motion.mjs`: records real typing, taps, scrolling, dialogs, and camera controls in an isolated browser.
- `actual/render_dynamic.py`: current 60 fps edit, using existing keynote assets. There is no duplicate detail inset.
- `actual/verify_dynamic.py`: full decode, frame cadence, audio, app movement, and hold-duration checks for all eight chapters.
- `actual/render_keynote.py`, `actual/verify_keynote.py`: earlier three-minute edit and checks.
- `actual/render_captures.py`, `actual/render_motion.py`: superseded screenshot and detail-inset edits.
- `scenes.json`, `narrate.ps1`, and `render.py`: superseded illustrated-draft source.
- `out/DermaSwine_AI_Dynamic_Demo_59s.mp4`: current video with narration, music, burned captions, and selectable English subtitles.
- `out/DermaSwine_AI_Dynamic_Demo_light.mp4`: lighter 720p/60 fps copy for easier playback.
- `out/DermaSwine_AI_Dynamic_Demo.srt`: external captions.
- `out/DermaSwine_AI_Demo_3min.mp4`: previous three-minute version, retained for reference.
- `out/DermaSwine_AI_Thumbnail.jpg`: thumbnail.
- `out/storyboard-contact-sheet.jpg`: overview of all 12 scenes.
- `out/narration-timing.json`: actual synthesized speech placement.
- `out/verification.json`: measured media properties after rendering and verification.

## Rebuild on Windows

```powershell
rtk proxy python -s -m pip install --isolated --target video/vendor -r video/requirements.txt
rtk proxy python -s video/actual/prepare_narration.py --dynamic
rtk proxy python -s video/actual/build_audio.py --dynamic
rtk proxy python -s video/actual/render_dynamic.py --preview
rtk proxy python -s video/actual/render_dynamic.py
rtk proxy python -s video/actual/verify_dynamic.py
rtk proxy ffmpeg -y -v error -i video/actual/out/DermaSwine_AI_Dynamic_Demo_59s.mp4 -map 0 -vf scale=1280:720 -c:v libx264 -preset fast -crf 23 -maxrate 3M -bufsize 6M -profile:v main -level:v 3.2 -threads 6 -c:a aac -b:a 128k -c:s copy -movflags +faststart video/actual/out/DermaSwine_AI_Dynamic_Demo_light.mp4
rtk proxy python -s video/actual/publish_keynote.py --dynamic
```

Requires the captures and isolated dependencies described in `actual/README.md`, FFmpeg and FFprobe on PATH, and Segoe UI Windows fonts. No application dependencies are added. Generated media, speech files, and vendor libraries are ignored by Git.

The current verification checks a full decode, 3,540 frames, 59 seconds, constant 60 fps cadence, H.264 video, stereo AAC at 48 kHz, selectable English subtitles, measured integrated loudness and true peak, movement inside the app area in all eight chapters, and the longest near-static holds. It extracts encoded key frames for visual review.

The previous three-minute master measured 180 seconds, 5,400 frames, -16.05 LUFS integrated loudness, and -0.91 dBTP true peak. Measurements for the current cut are in `out/verification.json`. The narration uses Aria Neural; captions use phrase timing estimated from each speech clip.

## Source references

Screen content follows `src/app/(tabs)/detect.js`, `FarmManagement/index.js`, `Camera/index.js`, `Results/index.js`, `History/index.js`, and `Analytics/index.js`. Labels and styling follow `src/theme.js`, the existing icon, `src/services/YOLOService.js`, and `consent.js`. The animated camera sequence is kept separate from linked uploads because camera saves currently omit farm and pig context.
