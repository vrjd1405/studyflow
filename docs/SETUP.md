# Run and review StudyFlow 2.0

## Local and preview

Check out studyflow-v2-task-command-center. Run `python -m http.server 8000` from the repository and open http://localhost:8000. Use a separate browser profile for testing. The server needs no build step. Local storage belongs to the browser and origin. A preview on another origin starts independently.

## Local data and recovery

The app reads studyflow-warrior-v4. The upgrade adds optional fields to records only as they are used. Original deadlines and old completion dates cannot be reconstructed. Export a JSON backup from Profile before upgrading, restoring or changing devices. Restore using Profile → Import on the destination. A full restore replaces the workspace after confirmation. The previous copy is kept under studyflow-warrior-v4-before-restore. To recover it, copy that key's value from browser developer tools → Application → Local Storage into a JSON file, then import it. Calendar reconciliation and cloud conflict resolution use the same procedure with -before-calendar and -conflict-backup (choose its local or remote object). Clearing browser storage removes these recovery copies.

## Google Calendar

1. In Google Cloud Console choose a project, enable Google Calendar API, configure Google Auth Platform branding, audience and test users, and allow the calendar.events.owned, email and openid scopes.
2. Create an OAuth client of type Web application. Add the exact HTTPS origin of the Pages site as an authorized JavaScript origin, plus http://localhost:8000 for testing. Origins exclude the repository path.
3. Put the web client ID in googleClientId in config.js. No client secret belongs in this file. Test users may need consent again when a token expires. Calendar access tokens stay in memory.
4. Open Profile → Connect Calendar. Sync exports writes dated activities to the signed-in account's primary calendar. Tasks-only limits exports; existing linked events remain. StudyFlow requests confirmation before propagating local deletions. Concurrent remote edits can produce HTTP 412; inspect the event before changing either copy. Import selection covers the next 30 days, including expanded recurring occurrences. Review imported updates previews edits and cancellations. Imported events act as scheduling commitments. An event series is represented as individual occurrences, matching the local data model.
5. Use a test Google account for live validation of insert, retry, edit, conflict, expired token, import and deletion before relying on sync.

## Cross-device sync

1. Create a Supabase free-tier project. Execute sync.sql once in SQL Editor. Authenticated users have row-level access to their own row. Keep RLS enabled.
2. Enable Authentication → Providers → Google. Create a Google web OAuth client, add the callback URL displayed by Supabase (normally https://PROJECT.supabase.co/auth/v1/callback), and enter the client ID and secret **in Supabase**.
3. In Authentication → URL Configuration set the Site URL and allow the full app redirect URL including the GitHub Pages repository path and trailing slash. Allow the exact localhost test URL separately.
4. In config.js set supabaseUrl and supabasePublishableKey using the project URL and public publishable key. Never enter a service role key, secret key, database password or Google client secret. Deploy the same configuration to every device.
5. Make a JSON backup first. Connect the same Google account on each device. The initial confirmation links that browser workspace to the account. Saves synchronize after a short delay. An open visible app also checks every minute and on reconnect. Overlapping edits to the same field pause for review. Profile provides manual sync and conflicting-copy recovery. Initial copies with different data can also require review. The timer countdown stays on the device; completed sessions are part of the workspace.
6. For acceptance testing use two test accounts to check RLS isolation, and two browsers for one account to check offline changes and conflict recovery. The hosted backend and real OAuth flow require your configured project.

## Deploy and roll back

The development branch is for review. After explicit approval, merge the reviewed PR, then use the existing GitHub Pages source settings. Serve the repository root over HTTPS. After changing frontend assets, increment the service-worker cache version. On an installed device, close open tabs and relaunch online to finish updating. To roll back, revert the merge commit, increase the service-worker cache version and redeploy. Keep a current JSON backup. Restore data only if needed. Production approval is separate from branch preview testing.
