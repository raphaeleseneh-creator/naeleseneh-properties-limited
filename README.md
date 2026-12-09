<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/c2607f3d-42c5-4630-b9c2-74e9d746d17b

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Convex Backend

Convex holds listings, accounts, roles and photos. Anyone can sign in with
Google, or with any email and a password. Account emails (verification and
password reset) go through Gmail when `GMAIL_USER` and `GMAIL_APP_PASSWORD` are
set, otherwise through Resend, which needs a verified sending domain.

1. Install dependencies: `npm install`
2. Start or select a Convex deployment: `npm run convex:dev`
3. Set the deployment variables (never add these as `VITE_` variables):

   ```text
   npx convex env set SITE_URL <your-website-origin>
   npx convex env set BOOTSTRAP_ADMIN_EMAIL <first-admin-email>
   npx convex env set AUTH_GOOGLE_CLIENT_ID <google-client-id>
   npx convex env set AUTH_GOOGLE_CLIENT_SECRET <google-client-secret>
   npx convex env set GMAIL_USER <sending-gmail-address>
   npx convex env set GMAIL_APP_PASSWORD <gmail-app-password>
   npx convex env set SENDER_NAME "Naeleseneh Properties"
   npx convex env set NOTIFY_TO_EMAIL <team-inbox-address>
   ```

   To send through Resend with a company domain instead of Gmail, leave the
   `GMAIL_` variables unset, verify the domain in Resend, and set:

   ```text
   npx convex env set RESEND_API_KEY <key-starting-re_>
   npx convex env set SENDER_EMAIL no-reply@<your-verified-domain>
   ```

   Account creation and password reset stay switched off on the sign-in page
   until one of these two senders is configured.

   In Google Cloud, register `<your-convex-site-url>/oauth/google/callback` as
   an authorised redirect URI.
4. The developer administrator signs in at `/account` with the configured admin
   email and selects **Activate developer administrator**.

## Access and listings

- Staff allow a realtor (or, developer only, a staff member) by email. Access
  starts when that person signs in with the address. No invitation is emailed.
- Realtor posts go live immediately and show the realtor's name and agency. The
  realtor's phone number is visible only to the realtor and staff; buyer
  enquiries go to the office.
- Staff can set a monthly posting limit for each realtor (blank means no limit).
  Deleting a listing does not give the post back. Months follow Lagos time.
- Suspending a realtor stops new posts. Their live listings stay until staff
  remove them.
- Everyone else (buyers, sellers) has a basic account with no listing tools.

## Staff dashboard

Signed-in staff and realtors land on `/staff`:

- **Overview**: live properties, new enquiries, open inspection requests and
  the review queue at a glance.
- **Properties**: a list beside a detail panel. Staff can edit any listing
  (details, price, photos), change availability, feature it on the home page,
  approve, request changes, reject or delete it. Realtors manage their own
  listings the same way, and edits do not use up a monthly post.
- **Enquiries** (staff only): every message sent from the website's contact
  and property forms is saved here. Staff call, WhatsApp or email the person,
  mark the enquiry as contacted, inspection booked or closed, and keep office
  notes. The bell in the header shows when new enquiries arrive. When
  `NOTIFY_TO_EMAIL` and a sender (Gmail or Resend, above) are set, the office
  also gets an email for each new enquiry.
- **Access** and **Profile**: allow realtors or staff, set posting limits, and
  update your own details and password.
- **Rent Management** (staff only): landlords, their tenants, rent due dates
  and payments, with reminders by email and WhatsApp and an optional Google
  Sheet import. Nothing is sent until email, WhatsApp and Google are set up;
  until then the workspace says delivery is not configured. See
  [docs/RENT_MANAGEMENT.md](docs/RENT_MANAGEMENT.md) for the environment
  variables, Google Sheet, email and WhatsApp setup, and how to enable
  scheduled reminders.
