# Using Lesson Ledger

[Back to the project](../README.md)

## Build and run

This version is a Windows desktop app. It uses the .NET Framework compiler normally available at `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`; the build script reports if it is missing. A separate .NET SDK is not used by this build.

1. Install **Node.js 24** from the [official Node.js download page](https://nodejs.org/en/download), or obtain its official Windows portable distribution.
2. Download this repository and extract it to a writable folder.
3. Put `node.exe` in the repository's `vendor` folder. If Node is already on your PATH, the following command copies it there.
4. Build and launch from PowerShell in the repository folder:

```powershell
Copy-Item -LiteralPath (Get-Command node.exe -CommandType Application).Source -Destination .\vendor\node.exe
.\build.ps1
.\launch.ps1
```

If using the portable Node distribution, copy its `node.exe` into `vendor` manually and run the last two commands. Keep the rest of the repository alongside the built executable: the calendar helper and its parser are needed for sync.

The published source excludes Node's executable and generated app binaries. Locally, `vendor/node.exe` and the built `.exe` are ignored by Git. The reliability update was tested with Node.js 24.22.3.

## Try the fictional demo first

You can explore the actual interface without connecting a calendar:

```powershell
.\vendor\node.exe .\demo\prepare-demo.mjs
Start-Process -FilePath .\LessonLedger.exe -ArgumentList '--preview --data "demo\data"' -WindowStyle Hidden
```

This opens a normal preview window with **Alex, Jamie, Morgan, and Taylor**, fictional balances, and a due lesson. Preview mode disables calendar sync and uses only the sample records in `demo/data`. The main app's `Data` folder is separate.

- Answer **Yes** for Alex: the balance changes from **€63.00 to €94.50**.
- Press **Paid** for Alex: the unpaid balance and count clear.
- Open **History**, select the payment, and use **Undo selected payment** to restore it.
- Use **Edit** to try a balance correction.
- For a lesson already entered separately, **Already counted** closes its reminder without changing the unpaid count or amount.
- Open **Upcoming** to see five fictional future events. The list uses current lesson prices, and unmatched Jordan remains visible as **Student not added**.

To recreate the sample records, close the preview and run the preparation command with `--reset`. This replaces the fictional demo ledger and cache only. The demo does not contain a calendar address.

For the missing-price example shown in the README, close the preview and run:

```powershell
.\vendor\node.exe .\demo\prepare-demo.mjs --reset --upcoming-examples
```

This keeps the same fictional balances and sets Taylor's future lesson price to zero, so Upcoming displays **Price not set**. Reopen the preview with the command above. Run the preparation command with `--reset` alone to return to the usual sample prices.

## Connect your own calendar

Launch normally, then:

1. Use **+ Student** to add each student. Set a display name, calendar name, and price per lesson. Enter any existing unpaid count and amount separately; they need not equal the current price multiplied by the count.
2. Open **Settings**. In Google Calendar's settings, choose your calendar, then **Integrate calendar → Secret address in iCal format**. Paste that address into the app. [Google's instructions](https://support.google.com/calendar/answer/37648) explain this read-only calendar feed and keeping its address private.
3. Set the **tracking start date** to suit your records. The current default is **2026-10-02**; it is not automatically today's date.
4. Tag events as `[lesson] Alex`, using the student's Calendar name after the marker. Matching ignores case and extra whitespace, including repeated spaces inside a name. The marker can be changed in Settings.
5. Save, then use **Sync**. The app also attempts a refresh about every five minutes and checks for due questions about every 15 seconds.

The app reads events and does not edit your calendar. It tracks tagged timed events, including recurring lessons and moved occurrences. Untagged, cancelled, all-day, and `[ignore]` events are excluded. The `[ignore]` marker is the generic exclusion used by this publication copy.

An unanswered event becomes a question at its start time, not its end. **Yes** records one lesson at the current student price. **No** records a skipped lesson at that scheduled time; moving the same event to a different time can make it due again. Event duration does not automatically reduce the price. Cached questions can be answered offline; catching up on events not yet downloaded requires a successful sync.

If a lesson is already included in an opening balance or was entered separately through Edit, choose **Already counted**. It records an acknowledgement in History with no additional charge. Answers match both the event ID and its scheduled start instant. The same instant written with a different timezone offset is still the same slot and cannot be charged twice.

Dragging a counted event to another day keeps its ID. When the new slot becomes due, the reminder shows the earlier counted date and asks **Separate lesson?** Choose **Add** if both lessons happened: this records a new charge while preserving the original lesson and any payment. Choose **Already counted** if this is the same lesson moved to another time, or if you entered the new lesson separately. Choose **No** if the new slot did not happen. Nothing is charged automatically.

If both lessons are still ahead, create or duplicate an event so Calendar retains both slots. The widget cannot reconstruct an earlier lesson it never downloaded or recorded.

Declining an unmatched lesson records its calendar name without creating a student. If multiple active records match the same normalized calendar name, the app leaves the lesson unmatched rather than guessing which student to charge.

## Reschedules, cancellations and incomplete syncs

- A due, unanswered lesson missing from the next sync is retained in the saved cache. Its question says **Missing from latest calendar sync** until it is answered or the calendar supplies an update.
- A rescheduled event replaces the old reminder with its new time. Answers apply only to their recorded slot. If that event was counted at another time, the new reminder offers **Add** or **Already counted**; neither choice changes the original lesson. Moving it back to an answered slot does not charge that slot again.
- Explicit cancellations clear reminders, including cancelled series and **this and future** cancellations. If a feed silently omits a lesson without cancellation information, the retained reminder is intentional: review it before choosing No or Already counted.
- Unsupported time zones are isolated by event group. Other lessons can still sync, and the widget/Upcoming view reports that some calendar events could not be read. A retained reminder from an unreadable group may still need review.
- The five-minute sync schedule and 15-second reminder checks continue while dialogs are open. Opening Upcoming itself does not force a new download.

This version uses **Europe/Vilnius** for lesson display, tracking-date boundaries, and floating calendar times. The Windows timezone identifier is `FLE Standard Time`. Choosing another currency changes its label only; it does not convert amounts.

## Upcoming lessons

The **Upcoming** button shares the widget's existing action row with **+ Student**, **History**, and **Sync**. It opens a read-only list with **Date**, **Time**, **Student**, **Expected pay**, and **Calendar event** columns.

- Rows are sorted by the actual start instant, including timestamps with different timezone offsets. Displayed dates and times use Europe/Vilnius and follow its daylight-saving rules.
- Only downloaded events at or after both now and the configured tracking start are included. A future event remains visible even if it already has a recorded lesson answer.
- Student matching uses the saved calendar name, ignoring extra whitespace and case. The original event title is displayed separately. Removed students are hidden; genuinely unknown students remain visible.
- Expected pay is the matched student's current lesson price, not their existing balance, a historical charge, or a duration-based calculation. Unknown students show **Student not added**; non-positive or missing prices show **Price not set**. These rows are kept in the list without an invented amount.
- The header shows the last successful sync time and whether a sync is in progress. The view refreshes from the updated in-memory cache when a background sync finishes; an unchanged row set is retained without rebuilding it.

Opening the list does not start another download. Use **Sync** on the widget to fetch updates. The existing fetch window ends up to **35 days after the sync**, so events beyond that horizon are not available in this view. Retained missing due reminders do not become future Upcoming rows. Without a successful sync, the list explains how to connect a calendar; an empty synced cache shows a separate no-upcoming-lessons message.

This view changes no balances, lesson decisions, payments, calendar events, storage schema, or startup settings. Actual charges still require the usual confirmation workflow.

## Corrections and payments

**Edit** changes the name, calendar match, future lesson price, unpaid count, and unpaid amount. Changing the price does not recalculate older lessons. The unpaid count is a whole number; the amount can be adjusted separately for a shorter lesson or another correction.

[![Editing a fictional balance without changing the future lesson price.](../media/edit-balance-preview.png)](../media/edit-balance.png)

*Fictional example: reducing Alex's €94.50 balance to €78.75 to account for a half-price lesson, while keeping the normal lesson price at €31.50.*

**Paid** records receipt of the student's entire outstanding balance and clears their displayed unpaid totals. It does not transfer money. Use Edit for a partial amount rather than Paid.

History preserves entries and payments. **Undo selected payment** is available only when that student has no newer balance-changing entries or active payments. A later No or Already counted answer has zero count and amount, so it does not block an otherwise eligible undo. Other corrections use Edit; History is not a general undo button for every action.

## Remove and restore a student

Open the student's **Edit** dialog and choose **Remove student**. This ignores unsaved edits and hides that student from the widget, its total owed, Upcoming and due questions. Prices, unpaid balances, answered lessons and payment history are retained; Google Calendar is unchanged.

To restore them, open **History**, select their **Student removed** row and choose **Restore student**. The same record returns with its saved details and current balance, and unanswered lessons can appear again. Both actions are recorded in History. A removal can be restored only once, and an older removal cannot undo a newer one. The calendar name stays reserved while removed; restore the existing student instead of adding a duplicate.

Existing schema-1 ledger files load without a student-change history field. New removal/restoration history and calendar acknowledgement details are saved locally. Keep a backup before changing versions; loading newer records in an older executable was not tested.

## Desktop behaviour and startup

The normal widget sits near the top right of the selected monitor, behind other application windows. Use Windows' Show desktop action to reach it. It has no reminder sound or pop-up notification.

The right-click and system tray menus provide **Settings**, **Sync now**, **Reattach to desktop**, and **Quit**. Reattach can help if Windows disrupts the placement. There is a known occasional case where the widget appears above another app.

Automatic startup is optional in Settings. It creates a sign-in task for the current Windows user, pointing at this executable. Disable it before moving the app folder, then enable it again from the new location. Running the normal executable again opens Settings for the existing instance.

The widget grows with the student list up to the available working area. Beyond that, only the student list scrolls; the action buttons and confirmation card remain reachable. A 28-student fictional preview was checked for the November reliability update. A wider range of monitor/DPI combinations remains unverified.

## Data and manual backup

Records stay in the app folder:

| File | Purpose |
| --- | --- |
| `Data/ledger.json` | Students, lesson decisions, corrections, payments, and removal/restoration history |
| `Data/ledger.json.bak` | The previous successful ledger save |
| `Data/calendar.json` | Downloaded calendar events, cancellation metadata, and retained due reminders |
| `Data/calendar-link.dat` | Calendar address encrypted for the current Windows user |

The ledger and cache are ordinary local JSON. Only the private calendar address is encrypted. Keep all of these files out of public repositories and screenshots.

For a manual backup, quit the app and copy the **Data folder** to another safe location. The previous-save file lives on the same computer and is not protection against losing that computer. Automatic remote backup is not implemented.

To restore records, close the app and restore a known-good `ledger.json` in the Data folder. If using the previous-save backup, preserve a copy of the current files first. On another Windows account or computer, reconnect the calendar in Settings; the encrypted address may not be readable there. Backup and migration recovery have not been tested end to end in this publication review.

## Checks included with the source

```powershell
.\vendor\node.exe --test calendar.test.mjs
Start-Process -FilePath .\LessonLedger.exe -ArgumentList '--self-test' -Wait -WindowStyle Hidden
Get-Content .\test-results.txt
```

The calendar suite checks filtering, recurrence, rescheduling, cancellations, daylight-saving changes, unsupported time zones, and feed-address restrictions. The executable checks cover accounting, Upcoming, student removal/restoration, rescheduled answers, separate completed slots sharing an event ID, Already counted, safe payment undo, whitespace matching, unmatched names, retained reminders and saved-file compatibility. Moved-slot checks include equivalent timezone offsets, charging each slot once, preserving an earlier payment, and saving/reloading both slots. They write only local test output and isolated `qa` records.

The **6 December 2026 moved-slot update** built successfully and passed **14 calendar tests and 60 executable self-checks**: 15 ledger, 8 Upcoming, 18 removal/restore, and 19 reminder/accounting regression checks. These were background automated checks; no new desktop/UI or live-calendar testing was run during this publication review.

The earlier November reliability update passed 56 executable checks and the same 14 calendar tests. Its native offline preview checks covered confirmation, a scrollable 28-student list with reachable actions, and Already counted closing a reminder without changing balances.

For the December fix, the owner separately reported a fictional-data preview of the new prompt and no-charge option, followed by a live sync in which the previously suppressed reminder appeared. Full Windows reboot, off-device recovery, and broad monitor/DPI coverage remain unverified.
