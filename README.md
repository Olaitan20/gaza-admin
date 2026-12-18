# Gaza Lagos admin

This folder is the entire staff app. It has its own Next.js build and sign-in page. The separate `gaza-lagos` website sends table bookings, guest-list requests and invitation RSVPs to the same Supabase project.

## 1. Set up Gaza Lagos in Supabase

1. Create a Supabase project for Gaza Lagos or open your existing Gaza project. A fresh project is recommended. Leave the Data API enabled for the public schema.
2. Open **SQL Editor → New query**. Paste all of **supabase/setup.sql** and run it once. It creates the tables, permissions, Realtime subscriptions and private **gaza-media** bucket. Copy the returned **GAZA_SITE_TOKEN** to the visitor app only. Running setup again preserves records and returns the same token.
3. In **Authentication → Users**, create a user with your staff email and password. Confirm the email or choose auto-confirm for the account you control. Copy the user's UUID.
4. Open **supabase/approve-admin.sql**, replace the placeholder with the UUID and run it in SQL Editor. Only approved accounts have access. If only one person manages the venue, approve just that account. You can turn off new public signups in Auth settings.
5. Run **supabase/verify.sql**. All results should be true. If Realtime is false, enable the **gaza_entries** and **gaza_updates** tables in the **supabase_realtime** publication.
6. In the project’s **Connect** panel, copy the Project URL and publishable key. Use those same values for both apps.

## 2. Configure both folders

Use Node.js 24 and npm. In each folder, copy `.env.example` to `.env.local` and fill in the values.

| Setting | Admin app | Visitor app |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Gaza project URL | Same URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Gaza publishable key | Same key |
| `NEXT_PUBLIC_SITE_URL` | Visitor website URL | Visitor website URL |
| `GAZA_SITE_TOKEN` | Leave out | Private value returned by setup.sql |

Use the same **Gaza Lagos** project in both apps. Keep Detty December separate. Neither project needs a service role key or database password. Keep `.env.local` private.

For local testing keep `NEXT_PUBLIC_SITE_URL=http://localhost:3000` in both apps. The server-only visitor token allows the public forms to submit validated requests without giving the visitor app a staff login.

## 3. Start the two apps

Open a terminal in **gaza-lagos-admin** and run the following commands. Repeat them in a second terminal in **gaza-lagos**.

```sh
npm ci
npm run dev
```

Open [the staff sign-in](http://localhost:3001/login) and use the approved email and password. The dashboard opens at [the admin root](http://localhost:3001). The [visitor website](http://localhost:3000) runs independently.

## 4. Check the connection

1. In a test project, submit a [table request](http://localhost:3000/booking) or [guest-list request](http://localhost:3000/guest-list). Open Reservations and find the request by name. Check it in and verify the status.
2. Submit the [invitation](http://localhost:3000/invitation). In Reservations, choose **Export CSV → All invitation RSVPs** and verify the new response.
3. Open **Site content → Gallery → Add photos**. Upload one photo with **Visible to visitors** unchecked. Confirm it stays private. Publish it and check [the gallery](http://localhost:3000/gallery) in another window. Hide it again.
4. Sign out of the admin app. Opening the dashboard should return you to the sign-in screen.

## 5. Deploy on Vercel

Create one Vercel project per folder. Use the root containing that app's package.json. Add the environment variables for each project before building. Use your actual public website address for **NEXT_PUBLIC_SITE_URL** in both projects. Redeploy after changing variables. You can use a separate admin subdomain.

The two apps share only Supabase. Either app can be updated and deployed independently. Keep testing and production data separate. Before release, run `npm run build` and `npm run typecheck` in each folder.

## Work at the door

| Task | Where to go |
| --- | --- |
| Find a guest | Search by name, phone or reference. Choose Tables, Guest list or RSVPs to limit the results. Use the date and status filters to narrow them further. |
| Check someone in | Verify the name, visit date and party size, then press **Check in**. The check-in time is saved. |
| Confirm, decline or revoke | Select the guest name or the three dots. Confirm a table request in advance, decline a request or revoke an existing reservation. Decline and revoke require a second click. |
| Correct a mistake | Select **Undo check-in** to return a checked-in guest to Confirmed. Use **Restore to pending** for a declined or revoked entry. |
| Contact the guest | Open the guest details and select **Contact guest on WhatsApp**. Status updates do not send automatic messages. |
| Export | Select **Export CSV** and choose **All invitation RSVPs**, **Current filters** or **All entries**. Each export queries the database again and includes all matching pages. |
| Publish photos, flyers and menus | Open **Site content**, select the type of content and choose the add or upload button. Use **Visible to visitors** to publish or save a draft. |

Supabase Realtime updates the guest list as reservations change. A visible tab also checks every five seconds. Use the refresh icon for an immediate update. A downloaded CSV is a snapshot. Its original RSVP response and current status are separate so a guest who once replied Attending can still be marked Revoked. Dates and arrival times use Lagos time. Timestamp columns marked UTC use ISO 8601. Spreadsheet formula prefixes are escaped, including a leading plus in phone numbers.

Each phone number can have one record per request type per date. Repeated submissions cannot reopen a declined or revoked reservation. A second staff member cannot overwrite a more recent status without first refreshing. A numbered table can have only one confirmed or checked-in party for that date. Unnumbered preferences are requests that staff must coordinate manually.

## Load existing invitation responses

The supplied invitation is for **14 December 2026**. Keep the invitation date in `src/lib/desk.ts` in sync across the two projects. All imported replies use that invitation date. The invitation form records one attending guest per response. The import also supports declined replies.

1. Download the previous invitation sheet as a CSV. Keep only invitation responses for this date.
2. Use the headers in **rsvp-import-template.csv**. Include name, phone and status. The optional submittedAt column accepts an ISO timestamp such as `2026-12-10T19:32:00Z`. Use an international phone number including the country code. Use Attending or Declined for status.
3. Open **Reservations → Import RSVPs**. Upload up to 1,000 rows and 900 KB per file. Invalid rows stop the import with a row number. Existing numbers are skipped. Import into the production database after deployment if the records are for the live guest list.

Earlier WhatsApp messages and Google Sheets rows remain outside the new database until imported. There is no background read from WhatsApp or Google Sheets.

## Site content

Photos and event flyers accept JPEG, PNG or WebP up to 4 MB and 36 megapixels. The server converts images to WebP. Menus also accept PDF files up to 4 MB. Use **Menu items** for individual prices in naira. Turn off **Visible to visitors** to save a draft. Publishing the first item activates the club homepage. Hiding every item restores the original Coming Soon screen.

The visitor app reads published records and files only. A Realtime signal refreshes open content pages. Regular checks cover temporary disconnections. A guest may retain a file they downloaded before it was hidden.

## Access and troubleshooting

- To withdraw staff access, remove that person's row from **gaza_admins** in the Supabase table editor. Sign out on shared devices. Keep CSV exports private.
- If login fails, check email confirmation and the exact UUID in **gaza_admins**. If the guest list is empty, compare both apps' project URLs and publishable keys, including the Vercel environment used by each deployment.
- If the visitor form fails, check **GAZA_SITE_TOKEN** on the visitor server and restart or redeploy. If uploads fail, check **gaza-media**, file type and size.
- Old data in Google Sheets, SQLite or an earlier database is separate. The CSV importer accepts invitation responses. There is no automatic migration or bulk table-booking import.
- If the server token is exposed, run `update gaza_private.site set token=default returning token` in SQL Editor, replace the visitor value and redeploy.
