# CCTV Supabase deletion-command integration

1. Run `supabase_cctv_commands.sql` in Supabase SQL Editor.
2. In Supabase Authentication, create trusted administrator accounts. Set each administrator's `app_metadata.role` to `admin` using a trusted server-side Admin API/dashboard process (never from the browser). The SQL policies allow only this role to enqueue/read commands. Disable public signups if they are not needed.
3. On the Windows CCTV PC, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as environment variables. Use a current Supabase secret key (`sb_secret_...`) or legacy service_role JWT. Never put this key in Vercel or React.
4. On Vercel set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable/anon key only), then redeploy.
5. Run `npm install` and `npm run build` in the React project before pushing.
6. Replace the running Python script with `cctv_app_updated.py` after backing up the current file. Start it normally. It polls every 10 seconds.

Delete flow: authenticated dashboard user inserts a PENDING command. The Windows worker conditionally claims it as PROCESSING, calls the existing local delete endpoint, then updates COMPLETED/FAILED and stores a report. The existing endpoint protects active continuous recordings and active person-event clip/snapshot paths and retains SQLite event rows. Media is never sent to Supabase.

Important: test with sample media first. Supabase `service_role`/secret key is a privileged secret; keep it only on the Windows computer. Rotate any credentials previously pasted into chat/source code.
