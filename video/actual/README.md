# Dynamic keynote demo using actual app recordings

This revision records the unmodified app's Expo web export at `http://localhost:8082` in a new, isolated Playwright browser. Capture was explicitly authorized by the user. The browser has no access to existing Chrome profiles and blocks other network origins. The current 59-second cut shows one app window, quick animated headlines, alternating light and dark stages, and 0.2-second transitions. Eighteen action segments replace the long reading holds. The 25 fps source recordings are trimmed, accelerated, and motion interpolated in a 60 fps edit. No clips are slowed to fill time. There is no duplicate detail inset.

The UI pixels come from the running project. Forms were filled through the actual app. Screening records were staged in the fresh browser's local storage to demonstrate Results, History, and Analytics. The hosted model did not return a usable response during preparation; confidence values in these sample records are not measured predictions. The film labels these scenes as sample records.

The actual Camera component was captured with Chromium's prerecorded reference camera, not a physical camera. This is labeled in the narration and film. No private photos, user accounts, or cloud records are used.

## Sources and assets

- UI: the project's current Expo export from `src/app`, with the existing styles, icons, navigation, forms, result panels, charts, and camera controls.
- Narration: concise script in `dynamic.json`, synthesized with `en-US-AriaNeural` at its natural speaking rate.
- Music: an original rhythmic score generated in `build_audio.py --dynamic`.
- Reference photo: [Sarcoptic mange in a piglet](https://commons.wikimedia.org/wiki/File:Sarcoptic_mange_in_a_piglet.jpg), Wiki-Znachor, CC0 1.0. The photo appears unchanged within the actual app's image views. A camera feed was generated from it.
- `motion/manifest.json`: source recordings, timings, viewport, and logged interactions for all 12 scenes.
- `record-motion.mjs`: real app typing, taps, scrolling, dialogs, upload, history, charts, and camera controls.
- `dynamic.json`: eight chapters, source time ranges, cut lengths, and narration.
- `render_dynamic.py`: current renderer using the keynote assets; `verify_dynamic.py`: encoded video, frame cadence, app movement, hold durations, and audio checks.
- `out/dynamic-verification.json`: current measured media properties and movement checks.
- `out/DermaSwine_AI_Dynamic_Demo_59s.mp4`: current master; `out/DermaSwine_AI_Dynamic_Demo_light.mp4`: lighter 720p/60 fps copy.
- The earlier three-minute source and exports are retained for reference.

## Build

```powershell
rtk npm run export:web
rtk proxy node video/actual/serve-local.mjs
rtk proxy node video/actual/record-motion.mjs
rtk proxy python -s video/actual/prepare_narration.py --dynamic
rtk proxy python -s video/actual/build_audio.py --dynamic
rtk proxy python -s video/actual/render_dynamic.py --preview
rtk proxy python -s video/actual/render_dynamic.py
rtk proxy python -s video/actual/verify_dynamic.py
rtk proxy ffmpeg -y -v error -i video/actual/out/DermaSwine_AI_Dynamic_Demo_59s.mp4 -map 0 -vf scale=1280:720 -c:v libx264 -preset fast -crf 23 -maxrate 3M -bufsize 6M -profile:v main -level:v 3.2 -threads 6 -c:a aac -b:a 128k -c:s copy -movflags +faststart video/actual/out/DermaSwine_AI_Dynamic_Demo_light.mp4
rtk proxy python -s video/actual/publish_keynote.py --dynamic
```

The local static server occupies port 8082. Stop it before restarting the Expo development server on that port. The capture workflow uses only a temporary browser profile; its local demo records do not affect the user's app session.
