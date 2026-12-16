# Turning on the events system and My Impact Hub

The events system (RSVPs, the team building planner, deposits, reminders, check-in, impact reports and the dashboard)
is built and deployed. It switches on when these three services are connected. Until then:

- The **planner** still works: requests arrive as Netlify form emails, so no lead is lost.
- The **events lists** on Home, Community and Kids show the "coming soon" sign-up instead of events.

Keys never go in this repository or in a chat. They go only into Netlify (step 4).

## 1. Supabase (database and dashboard sign-in)

1. Create the project at https://supabase.com/dashboard/new: name `thatsjustgood`, region **East US**.
2. Create the tables: open https://supabase.com/dashboard/project/_/sql/new, paste everything from
   [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
   Run it again any time the site gets new features (like the Hub's projects and photos). It's safe to rerun and keeps your data.
3. Set the sign-in links: https://supabase.com/dashboard/project/_/auth/url-configuration
   - Site URL: `https://thatsjustgood.com`
   - Redirect URLs: add `https://thatsjustgood.com/admin`, `https://hub.thatsjustgood.com/**` and `https://thatsjustgood.com/hub/**`
4. Let people create Hub accounts: https://supabase.com/dashboard/project/_/auth/providers, open **Email**, and make sure
   **Allow new users to sign up** is **on**. The dashboard stays private: only people on your Team list can open it.
5. Copy the keys from https://supabase.com/dashboard/project/_/settings/api-keys: the **Project URL**,
   the **publishable (anon) key** and the **secret (service_role) key**.
6. **Send sign-in emails through Brevo (required before launch).** Supabase's built-in email only sends to your own
   team's addresses, a few an hour, so the public can't sign in without this.
   - In Brevo, get the SMTP login and create an SMTP key: https://app.brevo.com/settings/keys/smtp
   - In Supabase, open https://supabase.com/dashboard/project/_/auth/smtp, turn on **Enable custom SMTP**, and enter:
     sender email `dogood@thatsjustgood.com`, sender name `That's Just Good`, host `smtp-relay.brevo.com`, port `587`,
     username = your Brevo SMTP login, password = the SMTP key. Save.
   - Raise the email limit to 100 an hour at https://supabase.com/dashboard/project/_/auth/rate-limits
7. Free Supabase projects pause after a week with no activity. Once the site's keys are in Netlify, the Hub's daily
   reminder job keeps it awake. If it ever pauses, click **Restore** at https://supabase.com/dashboard/projects

## 2. Stripe (deposits, balance invoices, supply chip-ins, My Impact Hub Pro)

1. Secret key: https://dashboard.stripe.com/apikeys (starts with `sk_live_`).
2. Webhook: https://dashboard.stripe.com/webhooks, **Add endpoint**
   - URL: `https://thatsjustgood.com/api/stripe/webhook`
   - Events: `checkout.session.completed`, `invoice.paid` and `customer.subscription.deleted` (the last one turns Pro off when someone cancels)
   - Copy the **signing secret** (starts with `whsec_`).
3. Turn on the customer billing page so Pro members can change or cancel on their own: https://dashboard.stripe.com/settings/billing/portal, click **Activate**.

## 3. Brevo (emails and texts)

1. API key: https://app.brevo.com/settings/keys/api
2. Verify the sending domain: https://app.brevo.com/senders/domain/list, add `thatsjustgood.com`, then add the DNS
   records it shows in GoDaddy (https://dcc.godaddy.com/control/portfolio/thatsjustgood.com/settings?subtab=dns).
3. Optional: the list ID for pop-up sign-ups, from https://app.brevo.com/contact/list
4. Texts (later): register for US texting in Brevo, then set `BREVO_SMS_SENDER`.

## 4. Netlify environment variables

Add each at https://app.netlify.com/projects/thatsjustgoodwebsite/configuration/env

| Name | Value |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Supabase publishable (anon) key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret (service_role) key. Mark as secret. |
| `ADMIN_EMAILS` | Your email; you become the dashboard owner on first sign-in |
| `STRIPE_SECRET_KEY` | Stripe secret key. Mark as secret. |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret. Mark as secret. |
| `BREVO_API_KEY` | Brevo API key. Mark as secret. |
| `EMAIL_FROM` | `dogood@thatsjustgood.com` |
| `NOTIFY_EMAIL` | Where new booking alerts go, e.g. `dogood@thatsjustgood.com` |
| `BREVO_LIST_ID` | Optional: Brevo list for pop-up sign-ups |
| `BREVO_SMS_SENDER` | Later, once texting is approved |
| `HUB_OPEN` | Leave this out until launch day. Set it to `true` to open My Impact Hub to everyone (see step 7). |

Then redeploy: https://app.netlify.com/projects/thatsjustgoodwebsite/deploys, **Trigger deploy → Deploy site**.

## 5. Point hub.thatsjustgood.com at the site

1. In Netlify, add the address: https://app.netlify.com/projects/thatsjustgoodwebsite/domain-management, click
   **Add a domain alias**, enter `hub.thatsjustgood.com`, and save.
2. In GoDaddy, add one DNS record: https://dcc.godaddy.com/control/portfolio/thatsjustgood.com/settings?subtab=dns,
   click **Add New Record**, choose **CNAME**, Name `hub`, Value `thatsjustgoodwebsite.netlify.app`, and save.
3. Back in Netlify's domain page, wait for the HTTPS certificate to show as active (usually under an hour).

Until then, the Hub also works at https://thatsjustgood.com/hub.

## 6. Sign in

Go to https://thatsjustgood.com/admin, enter the email from `ADMIN_EMAILS`, and click the link in your inbox.

## 7. Launch My Impact Hub

Before launch, the Hub is private: the website says "Join the waitlist" and the Hub's sign-in page sends people to the waitlist.

1. **Test it yourself first.** Open https://thatsjustgood.com/hub?preview=1 (or https://hub.thatsjustgood.com?preview=1) and sign in.
   The preview link only unlocks the browser you open it in, so you can share it with a few testers.
2. **Open it to everyone.** At https://app.netlify.com/projects/thatsjustgoodwebsite/configuration/env click **Add a variable**,
   name `HUB_OPEN`, value `true`, then redeploy at https://app.netlify.com/projects/thatsjustgoodwebsite/deploys
   (**Trigger deploy → Deploy site**). Every "Join the waitlist" button on the site turns into "Start free" and goes straight to the Hub.
3. **Invite the waitlist.** In the dashboard at https://thatsjustgood.com/admin#leads?kind=hub_waitlist, click **Invite to the Hub** on each person.

To close sign-ups again, delete `HUB_OPEN` and redeploy.

## Group and company leads from inside the Hub

Members tap **Bring your group** in the Hub. They get a recommended plan with prices by email, you get an alert at `NOTIFY_EMAIL`,
and their leader gets one short note if they added one. The lead shows up at https://thatsjustgood.com/admin#leads?kind=hub_group
with stages New, Contacted, Meeting set, Proposal sent, Won and Lost. The Hub follows up automatically on day 3 and day 10
while a lead is New or Contacted, and a lead is marked Won when you move that person's group to a paid plan.

## Where things live

| What | Where |
|---|---|
| Prices, deposit %, lead time, group sizes, causes | `netlify/lib/pricing.mjs` (shared by the site and server) |
| Every email's wording | `netlify/lib/emails.mjs` |
| Database tables | `supabase/schema.sql` |
| API | `netlify/functions/api.mjs` and `netlify/lib/` |
| Hourly reminders | `netlify/functions/reminders.mjs` |
| Public pages | `src/app.js`, `src/pages/` |
| Dashboard | `src/admin.html`, `src/admin.js` |
| Impact Hub app | `src/hub/` (screens), `netlify/lib/hub.mjs` (server), `netlify/lib/badges.mjs` (badges) |
| Group and company sales path, plan recommendations, follow-ups | `netlify/lib/sales.mjs` |
| Tests | `npm test` (all flows, no outside services needed) and `node tests/dev-server.mjs 8888 --seed` for a local copy |
