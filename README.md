# CCTV Control Room Dashboard

React + Vite frontend for the supplied two-camera Python/Flask CCTV application.

## Included UI
- Overview cards for detections, person events, WhatsApp alert count and disk space.
- Camera connection status and live MJPEG preview.
- Detection event history with email/WhatsApp status and local media links.
- Local recording list.
- A confirmed "Delete all local media" action. It deletes files in `Recordings`, `EventClips`, and `CapturedPhotos`, but retains SQLite detection history. The backend refuses deletion while continuous recording files are active.

## Run locally
1. Install Node.js LTS.
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env` and set `VITE_API_BASE_URL=http://127.0.0.1:5000`.
4. Run `npm run dev`.

## Build / Vercel
- Build command: `npm run build`
- Output directory: `dist`
- Set `VITE_API_BASE_URL` in Vercel to the secured address of the local Flask API.

## Python backend
`cctv_app_updated.py` is based on the uploaded source and adds:
- JSON API endpoints used by this dashboard.
- Inline local media endpoints for browser playback.
- The guarded local media deletion endpoint.
- A WhatsApp text warning when free disk space falls below the existing 14 GB threshold. It uses the configured WhatsApp Desktop group and the existing 30-minute storage cooldown. It does not approve or trigger deletion.
- Environment-only placeholders for camera RTSP URLs and Gmail settings; credentials from the uploaded source are not copied into this package.

## Required environment variables on the CCTV PC
- `CCTV_CAMERA_1_RTSP`
- `CCTV_CAMERA_2_RTSP`
- `CCTV_EMAIL`
- `CCTV_APP_PASSWORD`
- `CCTV_RECIPIENT`
- `CCTV_WHATSAPP_ENABLED=1`
- Optional `CCTV_DASHBOARD_ORIGINS` as a comma-separated allowlist of exact frontend origins.

## Important deployment/security notes
- Do not expose the Flask port publicly. Vercel cannot access a CCTV PC's `localhost`. Use a private authenticated network such as Tailscale or a properly secured tunnel, plus an authentication layer before remote use.
- The CORS allowlist is not authentication.
- The dashboard currently reads the Flask JSON API. SQLite-to-Supabase background synchronisation is not included in this first UI package because Supabase project URL, schema and server-side credentials have not been supplied. Do not put a Supabase service-role key in Vercel frontend variables.
- Existing uploaded source contained camera and Gmail credentials. Those credentials should be rotated before using the revised app.
- The 14 GB threshold is the value in the uploaded code (`14 * 1024 ** 3`); its nearby comment incorrectly says 3 GB.
- Test deletion on a backup first. Deletion is permanent.
"# CCTV" 
