# Development branch review

## Delivered and exercised

| Area | Evidence |
| --- | --- |
| Legacy pages and migration | upgrade.py loads the original main and development commits in Chromium, navigates five screens, upgrades the same origin, and compares legacy records. |
| Tasks and notes | browser.py checks create, edit, delete, complete, reopen, note creation, backup import and retained pre-restore copy. |
| Scheduling | Tomorrow grouping, reviewed batch reschedule and undo, overnight overlap, weekday recurrence generation, leap day and year boundaries. Free-slot suggestions respect local scheduled activity, the selected hours and ten-minute buffers. |
| Dashboard and analytics | Desktop and mobile captures from Chromium; layout overflow checked at 768 and 390 pixels. Verified planned/completed estimate arithmetic. Observed overdue counts start with this release. |
| Focus | Running session survives reload, can be paused and reset. Sleep or browser suspension can delay sound. |
| PWA | Both baseline commits reference five missing files. All five restored from the historical ZIP. Online install and offline reload exercised. |
| Device sync | Browser tests exercise independent-field merges and conflicting-field detection. Per-user Supabase table and policies supplied. |
| Google Calendar | Chromium fixture test exercises real application request handlers for create, duplicate prevention, patch, delete, selected import, remote edit and cancellation. |
| Accessibility | Keyboard shortcuts, visible focus and reduced-motion CSS supplied. Dashboard overflow checked. No assistive-technology or WCAG conformance audit. |

## Remaining verification and limits

Real OAuth consent, provider quotas, RLS isolation against a deployed database and real multi-device synchronization require configured test accounts. Calendar sync is manual, targets the primary calendar and requires an active access token. Recurrence exports individual scheduled instances. Remote changes to imported events require review. Google Calendar ETag conflicts on exports stop the operation. Imported changes are confirmed before application. Cloud conflicts can require choosing a whole workspace copy with a recovery backup. Keep device backups until you have verified your own account.

Reports use rolling periods ending today. A completed task contributes its planned duration; a finished focus timer contributes its recorded session duration. Partial sessions do not count. Old completed tasks have no inferred finish time. Historical overdue figures cover observed days only. Undo covers command-center rescheduling in the current page session. Background reminders require an open app. Native Android installation, screen-reader navigation, device sleep, completion in concurrent tabs and a comprehensive security review remain unverified.

## Reproduce

Install Python Playwright and Chromium. Start a local server following SETUP.md. Run the following in the repository, setting CHROMIUM_PATH to your available Chromium executable and STUDYFLOW_URL to your test server.

```sh
python tests/browser.py
python tests/integration-fixtures.py
python tests/upgrade.py
python tests/scheduler.py
```

The upgrade test starts its own loopback server. All four tests use isolated browser profiles and synthetic data. The dashboard captures are [desktop](desktop.jpg) and [mobile](mobile.jpg).
