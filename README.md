# MAALI Survey Management

Embedded Shopify app for MAALI landscaping and plant maintenance surveys. Phase 1 covers the app foundation, PostgreSQL schema, admin roles, the admin dashboard, and survey creation.

The sample report used for later PDF work is `docs/MAALI-Sample-Report.pdf`.

## What works now

- Shopify admin authentication through the current React Router app template.
- The first Shopify user to open the app becomes `SUPER_ADMIN`. Later Shopify admin users become `ADMIN`. A `TECHNICIAN` staff record cannot open the admin dashboard.
- Dashboard counts for survey status and WhatsApp delivery, with filters for date, customer, technician, status, and order.
- Survey creation. Each visit is its own record. Repeating the same Shopify order number attaches another survey to that order.
- When a Shopify customer ID or order number is entered, the app looks it up with the Admin GraphQL API. If Shopify does not return a match, the survey can still be saved from the typed details.
- New surveys copy the five default checklist tasks. Later template edits do not change surveys that already exist.
- Technician, customer, checklist template, settings, PDF version, and WhatsApp log pages. PDF generation and WhatsApp sending are not built yet, and those pages do not pretend that they are.

## Not built yet

Technician login, the survey editor, photo upload, the customer account extension, Playwright PDFs, Cloudflare R2, and WhatsApp delivery are later phases.

## Requirements

- Node.js 22.12 or newer
- Shopify CLI 3.80 or newer
- Docker, for local PostgreSQL and Redis

## Setup

1. Link this folder to a Shopify app in the Dev Dashboard. This creates the app and writes the API credentials used by `shopify app dev`.

   ```shell
   cd maali-survey
   shopify app config link
   ```

2. Start PostgreSQL and Redis.

   ```shell
   docker compose up -d
   ```

3. Copy the environment file and keep the database URL. Do not put real secrets in git.

   ```shell
   cp .env.example .env
   ```

4. Install dependencies, generate the Prisma client, and apply migrations.

   ```shell
   npm install
   npm run setup
   ```

5. Start the app and install it on a development store.

   ```shell
   npm run dev
   ```

The app requests `read_customers` and `read_orders`. Open it from Shopify Admin. The shop, default checklist template, and your admin user are created on that first request.

## Commands

```shell
npm run dev
npm test
npm run typecheck
npm run lint
npx prisma studio
```

`npm test` checks survey validation, role rules, visit dates, and the default checklist. It does not call Shopify.

## Environment variables

Names only. Values belong in `.env`, which is not committed.

| Variable | Used for |
| --- | --- |
| `SHOPIFY_API_KEY` | Shopify app client ID |
| `SHOPIFY_API_SECRET` | Shopify app secret and webhook HMAC |
| `SCOPES` | `read_customers,read_orders` |
| `SHOPIFY_APP_URL` | App URL provided by the Shopify CLI tunnel |
| `SHOP_CUSTOM_DOMAIN` | Optional custom shop domain |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis, reserved for background jobs |
| `R2_ACCOUNT_ID` | Cloudflare R2, not connected yet |
| `R2_ACCESS_KEY_ID` | Cloudflare R2, not connected yet |
| `R2_SECRET_ACCESS_KEY` | Cloudflare R2, not connected yet |
| `R2_BUCKET` | Cloudflare R2, not connected yet |
| `R2_ENDPOINT` | Cloudflare R2, not connected yet |
| `META_WHATSAPP_TOKEN` | WhatsApp Cloud API, not connected yet |
| `META_PHONE_NUMBER_ID` | WhatsApp Cloud API, not connected yet |
| `META_WHATSAPP_BUSINESS_ACCOUNT_ID` | WhatsApp Cloud API, not connected yet |
| `META_GRAPH_API_VERSION` | Graph API version, default `v21.0` |
| `META_WEBHOOK_VERIFY_TOKEN` | WhatsApp webhook verification |
| `META_APP_SECRET` | WhatsApp webhook signature verification |

## Roles

| Role | Access |
| --- | --- |
| `SUPER_ADMIN` | Full admin access. Assigned to the first Shopify user who opens the app. |
| `ADMIN` | Customers, surveys, technicians, templates, settings, and logs. |
| `TECHNICIAN` | Assigned surveys only, once the technician portal exists. Admin pages reject this role. |

Customer access will use the Shopify customer account session in a later phase. The app does not trust a customer ID sent from the browser.

## Survey reference

The sample report is a two-page A4 sheet. Page 1 has the MAALI heading, client and visit table, a two-column checklist, plant observations, a before-and-after photo pair, and follow-up. Page 2 has technician details, the authorised signatory, the client representative, and the client signature. The sample marks the signature as pending and includes a clearly invalid sample signature. The app must not generate a signature that looks real.

Brand green used in the sample is `#247342` for headings and `#245c37` for table labels. The footer text is `MAALI | Making Spaces Greener`.

## Hostinger

Hostinger website hosting can run this Node app. It does not include PostgreSQL, so the database is a free Supabase project. Use the Supabase **session pooler** connection string (host contains `pooler.supabase.com`, port `5432`). Leave the transaction pooler on port `6543` unused.

In hPanel, when the deploy settings appear, set:

| Field | Value |
| --- | --- |
| Root directory | `maali-survey` if the archive or repo contains the theme as well. Leave empty if `package.json` is at the top of the upload. |
| Node.js version | 22 |
| Framework | React Router, or Other if it is not detected |
| Build command | `build` |
| Output directory | `build` |
| Entry file | `server.js` |

Set these environment variables in that same screen, with no quotes around the values:

- `DATABASE_URL`
- `SHOPIFY_API_KEY`
- `SHOPIFY_API_SECRET`
- `SCOPES` = `read_customers,read_orders`
- `SHOPIFY_APP_URL` = `https://` plus the domain Hostinger assigns

Do not set `PORT`. Hostinger assigns it.

## External configuration still required

- A Shopify Dev Dashboard app, linked with `shopify app config link`.
- A development store where the app is installed.
- PostgreSQL. Redis can stay unused until background jobs are added.
- Cloudflare R2 and Meta WhatsApp credentials are listed in `.env.example` and are not used yet.
