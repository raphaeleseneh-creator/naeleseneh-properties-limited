# Rent Management

A private workspace inside the staff dashboard for tracking landlords, their
tenants, rent due dates and payments, with automatic reminders by email and
WhatsApp and an optional import from a Google Sheet.

- **Who can use it:** approved staff only. The developer grants staff access
  from **Staff & realtor access**. Realtors, buyers and visitors cannot see it,
  and every backend function checks the caller's role itself, so there is no
  public page or open API for rent records.
- **Where it is:** **Rent Management** in the dashboard navigation
  (`/staff#rent`). Pages: Dashboard, Landlords, Tenants, Rent Payments,
  Reminders, Settings.
- **Nothing is sent until you set it up.** Until email, WhatsApp and Google are
  configured, the workspace says so, records every reminder as
  *Not configured, not sent*, and never reports a message as delivered.

Contents: [Daily use](#daily-use) · [Reminder rules](#reminder-rules) ·
[Setup checklist](#setup-checklist) · [Environment variables](#environment-variables) ·
[Email](#email-setup-resend) · [WhatsApp](#whatsapp-setup) ·
[Google Sheet](#google-sheet-setup) · [Enabling reminders](#enabling-scheduled-reminders) ·
[Troubleshooting](#troubleshooting) · [Limits](#limits-and-choices)

---

## Daily use

**Landlords.** Add, edit and archive. Each landlord groups their tenants and
shows where each tenant stands (paid up, due in N days, N days overdue). A
landlord with active tenants cannot be archived.

**Tenants.** Name, email, WhatsApp number (international format, for example
`+2348033443794`; `08033443794` is converted for you), property or address,
landlord, optional tenancy start and end dates, notes. A new tenant is saved
together with their **first rent** (due date and amount), so reminders start
straight away. Archiving a tenant stops their reminders and keeps their history.
Every record has a permanent unique ID shown on its card.

**Rental periods.** One period is one rent due on one date. When a rent is
settled, add the **next** period from the tenant's card (**Add next rental
period**). A paid period can never be edited, so earlier payments stay exactly
as recorded.

**Marking rent paid.** Choose **Mark paid** on a period, enter the amount
received and the payment date, and confirm that it settles the whole period. This:

- saves a permanent payment record (amount, date, who recorded it),
- marks only that period paid, and
- cancels the reminders for it that have not gone out yet.

Payments cannot be edited or deleted, and part-payments are not supported: a
payment settles the period even if the amount differs from the expected rent
(the ledger shows the difference).

**Dashboard.** Counts of landlords, tenants, rent due soon (unpaid, due within
30 days), overdue and paid; lists of overdue rent, upcoming rent and recent
payments; search and filters by landlord, tenant or property, due date range and
payment status (on a phone they sit behind the **Search and filters** button).
Mark rent paid from the lists directly. A paid rent shows the date and amount
that were recorded. Times in the workspace are shown in Lagos time.

**Reminders page.** What is coming (next two months) and a log of every attempt
with its channel, date, status and error. Open **Attempt history** for the full
trail of one reminder.

---

## Reminder rules

Each **unpaid** rent is reminded three times:

| Stage | Date |
| --- | --- |
| One calendar month before | The same day of the previous month. If that month has no such day, its last day. |
| 14 days before | Due date minus 14 days |
| 7 days before | Due date minus 7 days |

| Due date | Month reminder |
| --- | --- |
| 31 March 2027 | 28 February 2027 |
| 31 March 2028 | 29 February 2028 (leap year) |
| 30 March 2027 | 28 February 2027 |
| 31 May 2027 | 30 April 2027 |
| 15 March 2027 | 15 February 2027 |

On each reminder day, **three messages** are queued: the tenant by email, the
tenant by WhatsApp, and an email to the office address from Settings.

- **When:** a check runs every 5 minutes. Once the Lagos time passes the daily
  send time (Settings, default 09:00, timezone Africa/Lagos, which has no
  daylight saving), that day's reminders are queued and sent.
- **No duplicates:** each (rent, stage, channel) can exist only once, however
  often the check runs. A reminder is claimed in a single database transaction
  before it is sent, so two runs cannot both send it.
- **Never for paid rent:** paying a period cancels its queued reminders, and
  the check only looks at unpaid periods of active (not archived) tenants and
  landlords. A reminder that is overtaken by a payment while waiting is
  cancelled instead of sent.
- **Never late:** a reminder date that has passed is not sent afterwards, for
  example when reminders are switched on, or a rent is added, after a stage's
  date. Only reminders scheduled for *today* go out.
- **Record keeping:** every attempt is stored with channel, scheduled date,
  time, status, provider reference and error.

| Status | Meaning |
| --- | --- |
| Queued / Sending | Waiting to go out / being sent now |
| Accepted by provider | The email or WhatsApp service took the message. This does **not** prove the tenant received it. |
| Failed | The provider definitely refused it (for example a rejected number or template). Can be retried **today**. |
| Not configured, not sent | Credentials, template or office address are missing. Nothing left the system. Can be retried today once fixed. |
| Delivery unknown | The request timed out or the answer was unclear, so the message may have been sent. It is **never** resent automatically; check the provider's dashboard first. |
| Cancelled | The rent was paid, the tenant was archived, or reminders were switched off before sending. |

Retries are limited to the same day so an old reminder is never sent out of date.

**Message templates** (Settings) use four fields: `{{tenantName}}`,
`{{property}}`, `{{rentAmount}}` (shown as `NGN 1,500,000.00`) and
`{{dueDate}}` (`2027-03-17`). Email subjects and bodies for the tenant and the
office are edited in Settings. **WhatsApp wording is different:** Meta only
delivers messages from templates it has approved, so that text is written in
WhatsApp Manager and Settings only holds the template's name and language.
The default texts are neutral drafts; have the client approve the final wording.

---

## Setup checklist

1. Deploy the backend so the new tables and the scheduled checks exist:
   `npx convex deploy` (production) or `npm run convex:dev` (development).
2. Set the [environment variables](#environment-variables) you need. None are
   required to *use* the workspace, only to deliver messages and import the sheet.
3. In **Rent Management → Settings**, check *Delivery readiness*, then fill in
   the office email, send time, templates and WhatsApp template name.
4. Try it with a test tenant that uses your own email and WhatsApp (see
   [Enabling scheduled reminders](#enabling-scheduled-reminders)).
5. Switch on **Send automated reminders**.

---

## Environment variables

Secrets are stored **only** as environment variables on the Convex deployment.
They are never written to the database, never sent to the browser and never
committed to Git. Never type them into the workspace.

| Variable | Needed for | Notes |
| --- | --- | --- |
| `RENT_RESEND_API_KEY` | Email | Resend API key (starts `re_`). If unset, `RESEND_API_KEY` is used. |
| `RENT_SENDER_EMAIL` | Email | A verified company address, e.g. `rent@your-domain.com`, or `Name <address>`. If unset, `SENDER_EMAIL` is used. `@resend.dev` test addresses are not accepted. |
| `RENT_WHATSAPP_TOKEN` | WhatsApp | Permanent access token for the WhatsApp Business Platform. |
| `RENT_WHATSAPP_PHONE_ID` | WhatsApp | The phone number **ID** (digits), not the phone number. |
| `RENT_WHATSAPP_API_VERSION` | WhatsApp | A currently supported Graph API version, e.g. `v23.0`. |
| `RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL` | Google Sheets | The service account's `client_email`. |
| `RENT_GOOGLE_PRIVATE_KEY` | Google Sheets | The service account's `private_key`. |

Set them with the Convex CLI (add `--prod` for the production deployment):

```text
npx convex env set RENT_RESEND_API_KEY <your-resend-key>
npx convex env set RENT_SENDER_EMAIL rent@<your-verified-domain>
npx convex env set RENT_WHATSAPP_TOKEN <your-whatsapp-token>
npx convex env set RENT_WHATSAPP_PHONE_ID <phone-number-id>
npx convex env set RENT_WHATSAPP_API_VERSION v23.0
npx convex env set RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL <service-account-email>
```

Paste the multi-line `RENT_GOOGLE_PRIVATE_KEY` in the Convex dashboard
(**Settings → Environment Variables**) rather than on a command line. Either
the real line breaks or the `\n` sequences from the key file work.

Settings → *Delivery readiness* shows which providers are ready and the names
of any variables still missing (never their values).

---

## Email setup (Resend)

1. Create a [Resend](https://resend.com) account and **verify your company
   domain** (add the DNS records Resend shows). Until a domain is verified,
   Resend can only send to the account owner, so reminders would fail.
2. Create an API key with sending access.
3. Choose the sender address on that domain, for example `rent@your-domain.com`.
4. Set `RENT_RESEND_API_KEY` and `RENT_SENDER_EMAIL`. If you already use Resend
   for sign-in emails (`RESEND_API_KEY` and `SENDER_EMAIL`), you can skip this
   step: rent email uses them when the `RENT_` ones are not set.
5. In Settings, enter the **office notification email** (who is told about every
   reminder).

Each email carries an idempotency key, so a resend of the same attempt cannot
produce a second message.

---

## WhatsApp setup

Reminders use the official **WhatsApp Business Platform (Cloud API)**. Business
messages that start a conversation must use a **template approved by Meta**.

1. In Meta Business Suite, create or use a Business account, then create a Meta
   developer app with the **WhatsApp** product.
2. Add and verify the business phone number that messages will come from.
3. Create a **System User** and generate a **permanent access token** with the
   WhatsApp messaging and management permissions. Set it as `RENT_WHATSAPP_TOKEN`.
4. Copy the **Phone number ID** (not the number) into `RENT_WHATSAPP_PHONE_ID`.
5. Set `RENT_WHATSAPP_API_VERSION` to a currently supported Graph API version.
6. In WhatsApp Manager, create a message template (category **Utility**) with
   exactly **four body variables in this order**, and submit it for approval.
   Example wording (the client should approve the final text):

   ```text
   Hello {{1}}, this is a reminder that the rent for {{2}} of {{3}} is due on {{4}}.
   Please contact our office if you have any questions.
   ```

   Variable order: 1 = tenant name, 2 = property, 3 = rent amount, 4 = due date.
7. When it is approved, enter its **name** and **language code** (for example
   `rent_reminder`, `en`) in Settings.

Tenants should have agreed to receive WhatsApp messages from the business, as
Meta's policy requires. Sending is billed by Meta per its current pricing. A
template that is not approved, a number that is not on WhatsApp, or an expired
token shows as **Failed** with the provider's HTTP status.

---

## Google Sheet setup

The import is **read-only**: the app reads your sheet and never writes to it.
It signs in as a **service account** (a robot user you share the sheet with),
so no staff Google password is involved.

1. In [Google Cloud Console](https://console.cloud.google.com), create or pick a
   project and **enable the Google Sheets API**.
2. Create a **service account** (no project role is needed), then add a **JSON
   key** to it and download the file. Keep it private; do not commit or email it.
3. Open the Google Sheet and **share it with the service account's email
   address as a Viewer**.
4. Set `RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL` (the file's `client_email`) and
   `RENT_GOOGLE_PRIVATE_KEY` (its `private_key`), then delete the downloaded file.
5. In **Settings → Google Sheets import**, enter the **Spreadsheet ID** (the long
   part of the sheet's address between `/d/` and `/edit`), the **tab and range**
   (for example `Rent!A1:Z1000`, at most 1,000 data rows) and the header text of
   each column.
6. Save, then choose **Sync now**. Tick **Sync the sheet automatically** to
   repeat it every 15 minutes.

### Sheet layout

Row 1 holds the column headers (any wording; type it into Settings exactly,
capital letters and extra spaces are ignored). One row per tenant:

| Landlord ID | Landlord | Tenant ID | Tenant | Email | WhatsApp | Property | Rent amount | Due date | Tenancy start | Tenancy end | Payment status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L001 | Chief Obi | T001 | Ada Okafor | ada@example.com | +2348033443794 | 12 Admiralty Way, Lekki | 1500000 | 2027-04-30 | 2026-05-01 | 2027-04-30 | Unpaid |

- **Landlord ID** and **Tenant ID** must be stable and unique (`L001`, `T001`).
  They are how a later sync finds the same record and updates it instead of
  adding a duplicate. Never reuse an ID for a different person, and keep the same
  IDs if you copy the sheet to a new spreadsheet.
- **Due date**: `YYYY-MM-DD` (format the column as plain text or a custom date
  `yyyy-mm-dd`). Dates like `31/04/2027` are refused, not guessed.
- **Rent amount**: a number; `₦`, `NGN` and thousands commas are tolerated.
- **Payment status**: `Paid` or `Unpaid` (also `Pending`, `Due`, `Overdue`,
  `Outstanding`, `Settled`). Anything else, such as `Part paid`, is reported.
- **WhatsApp** and **Email** both need a value. Nigerian `0803…` and `234803…`
  forms are converted to `+234803…`.
- **Tenancy start/end** are optional: leave those two mappings empty in Settings
  if your sheet has no such columns.

### How conflicts are handled

The app is the record of truth for anything staff touched or paid. Each row is
either applied in full or held back whole and listed under **Rows that need
review** in Settings; nothing is half-applied.

| Situation | What happens |
| --- | --- |
| New landlord or tenant | Created. A new unpaid rent creates a rental period. |
| Existing record nobody edited in the app | Follows the sheet (name, contact details, property, dates, landlord). |
| Existing record **edited in the app** and the sheet disagrees | App values kept. The row is reported, naming the fields that differ. It clears once the two match. |
| Landlord or tenant **archived** in the app | Not changed or restored. Reported. |
| Sheet says **Paid** but no payment is recorded in the app | The sheet cannot mark rent paid. Reported. Record the payment in the app. |
| Sheet says **Paid** for a new tenant | The tenant is imported **without** a rental period or payment (payments are recorded only in the app). Counted in the sync summary. |
| Sheet says **Unpaid** but the app has the payment | The recorded payment is kept. Contact details still sync. |
| Rent **amount** differs from a paid or app-set period | App amount kept. Reported. |
| A **new due date** and the tenant owes nothing | The next rental period is created. |
| A new due date while an earlier rent is still **unpaid** | Held for review (is it a correction or the next rent?). Edit or settle the earlier period in the app. |
| A new row matches a tenant added by hand (same email and property) | Not imported, to avoid a duplicate. Archive the manual one, then sync. |
| Same Tenant ID on two rows, or one Landlord ID with different names | Those rows are skipped and reported. |
| A row is deleted from the sheet | Nothing is deleted in the app. Archive it there. |
| Invalid email, phone, date, amount or status | That row is reported with the reason. Other rows still import. |

Acknowledging a review item only closes it. It stays closed until that row of
the sheet changes and is still wrong. **Sheet sync status** in Settings shows
the last completed time, a one-line summary and any run-level error (a wrong
header, an unshared sheet, bad credentials).

---

## Enabling scheduled reminders

The scheduled checks are defined in `convex/crons.ts` and start when the
backend is deployed:

| Job | Runs | Does |
| --- | --- | --- |
| Rent reminders | every 5 minutes | After the Lagos send time, queues and sends that day's reminders |
| Interrupted-send audit | every 15 minutes | Marks a send that never finished as *Delivery unknown* |
| Google Sheets sync | every 15 minutes | Imports the sheet, only if automatic sync is ticked |

To turn reminders on safely:

1. Complete the email and WhatsApp setup above and confirm both show
   *Configured* in Settings.
2. Add a **test landlord and tenant** that use **your own** email and WhatsApp
   number, with a rent due **exactly 7 days from today**.
3. In Settings set the office email, set the send time to a few minutes from
   now, and tick **Send automated reminders**. Save.
4. Within about five minutes of the send time, **Reminders → Reminder delivery
   log** shows three entries for the test tenant. Check your inbox and phone.
   Fix anything marked *Failed* or *Not configured* and use **Retry reminder**
   (same day only).
5. Mark the test rent paid (or archive the test tenant) to see that any
   remaining reminders stop.
6. Reset the send time to the real one. From then on real tenants whose
   reminder date is **today** are messaged at or after the send time.

To pause everything, untick **Send automated reminders**. Queued reminders that
have not gone out are cancelled when sending is attempted.

---

## Troubleshooting

| You see | Meaning and fix |
| --- | --- |
| *Email is not configured* | Set the Resend key and a verified sender (see Environment variables). |
| *WhatsApp is not configured* | Set the three WhatsApp variables and the template name in Settings. |
| Failed: `Provider answered HTTP 400` | WhatsApp refused it: unapproved or misspelt template, wrong variable count, invalid number. HTTP 401/403 means a bad or expired token. |
| Failed: `HTTP 403` or `422` from email | The sender domain is not verified, or the address is invalid. |
| *Delivery unknown* | Check the provider dashboard (Resend *Emails*, WhatsApp Manager *Insights*) before contacting the tenant again. |
| *Google Sheets is not configured* | Set the two Google variables. |
| *Google denied access* | Share the sheet with the service account email as Viewer. |
| *Google could not find that spreadsheet* | Check the Spreadsheet ID. |
| *Google could not read that range* | Check the tab name and range, e.g. `Rent!A1:Z1000`. |
| *mapped columns are missing from the header row* | A header in Settings does not match row 1 of the sheet. |
| A row keeps reappearing in review | The sheet and the app disagree; make them match, or fix the row. |
| *Reminders already exist for this due date* | A period's due date cannot move after reminders were created. Add a new period instead. |

---

## Limits and choices

- One currency (naira), whole-period payments only, renewals added by staff.
- Up to 1,000 landlords, 1,000 tenants and 2,000 rental periods are shown. A
  warning appears if a limit is reached. Archive old records.
- One spreadsheet and one tab range at a time, up to 1,000 data rows.
- The sheet is never written to. Provider error bodies are not stored, only the
  status code, because they can contain private data.
- Reminder dates and "today" follow Africa/Lagos (UTC+1, no daylight saving).

Automated tests (`npm test`) cover the reminder dates including month-ends,
send-time handling, duplicate prevention, payments stopping reminders,
delivery states, staff-only access to every function, settings validation,
Google Sheets import and its conflict rules, and the main screens.
