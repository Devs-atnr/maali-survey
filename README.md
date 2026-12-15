# MAALI Survey Management

Embedded Shopify app for MAALI landscaping and plant maintenance surveys, plus a mobile technician portal.

The sample report used for PDF work is `docs/MAALI-Sample-Report.pdf`.

## What works now

**Shopify admin app (`/app`)**

- Shopify admin authentication through the React Router app template. The first Shopify user to open the app becomes `SUPER_ADMIN`; later Shopify admin users become `ADMIN`.
- Dashboard counts by survey status and WhatsApp delivery, with filters for search text, date range, customer, technician, status and order.
- All Surveys list with the same search and filters. Search matches the reference, service location, customer name, email, phone and order number.
- Create Survey. Each visit is its own record, and one Shopify order can have many surveys. Pick an existing customer, look one up by Shopify customer ID or order number, or type details manually. Pick the checklist template when there is more than one.
- Survey editor with sections A to F:
  - A: visit details, a customer-visible admin comment, a private review note, and technician assignments.
  - B: checklist status per item, a customer-visible comment, a private note, and who completed it and when. Admins can add, remove and reorder items on a survey.
  - C: plant observations (add, edit, delete).
  - D: photographs in four categories (affected plant, before, after, additional inspection), with captions, recategorising and deleting.
  - E: actions taken and follow-up, including the next visit date.
  - F: drawn signatures for the technician, authorized signatory and customer. A missing signature is shown as **Signature pending** and never as a placeholder signature.
- Workflow: draft → in progress → awaiting admin review → changes requested or approved → published. Publishing saves an immutable snapshot as a numbered version. A published report is locked; reopening it and publishing again creates the next version and keeps the earlier ones.
- Checklist templates: several templates, create from scratch or copy, rename, add, rename, reorder, deactivate and reactivate items, set the default, and delete non-default templates. Existing surveys never change when a template changes.
- Customers: sync from Shopify, search, and record or remove WhatsApp consent (with a timestamp and who recorded it).
- Technicians: add, deactivate and reactivate. Copy a one-time login link, or email it when SMTP is configured.
- Settings: company details, report footer, brand colour, PDF paper size, WhatsApp template name and language, technician permissions (photo upload, observations), and the customer portal toggle.
- Every change is written to the audit log.

**Technician portal (`/tech`)**, which works on phones and outside Shopify:

- Sign in with a one-time email link, or with a link the admin copies from the Technicians page. Links expire (30 minutes by email, 24 hours when copied), work once, and are limited to 5 per hour per technician. Deactivating a technician signs them out.
- A technician sees only surveys assigned to them and can search them by reference, customer, location or order.
- A technician can fill in the checklist, observations, photos, follow-up and their own or the customer's signature, save drafts, and submit for review.
- A technician cannot edit while a survey is awaiting review or after approval, and cannot approve, publish, reopen, sign as authorized signatory, or send WhatsApp messages.

**Files**

- Photos and signatures are stored on disk (`STORAGE_DRIVER=local`) or in Cloudflare R2 (`STORAGE_DRIVER=r2`).
- File types are checked from the file's bytes (JPEG, PNG, WebP only), with a size limit set by `MAX_UPLOAD_MB`.
- Files are only reachable through signed links that expire after 15 minutes.

## Not built yet

These are the next phases, and the app does not pretend they exist:

- the customer account extension "My Service Reports";
- Playwright PDF generation;
- WhatsApp sending through BullMQ and Redis;
- Meta webhooks.

## Requirements

- Node.js 22.12 or newer
- Shopify CLI 3.80 or newer
- Docker, for local PostgreSQL and Redis

## Setup

1. Link this folder to the Shopify app in the Dev Dashboard.

   ```shell
   cd maali-survey
   shopify app config link
   ```

2. Start PostgreSQL and Redis with `docker compose up -d`.
3. Run `cp .env.example .env`. Never commit real secrets.
4. Run `npm install` and then `npm run setup`. This generates the Prisma client and applies the migrations.
5. Run `npm run dev` and open the app from Shopify Admin. The shop, the default checklist template and your admin user are created on that first request.

## Commands

```shell
npm run dev        # Shopify CLI dev server
npm test           # unit tests: validation, workflow rules, file checks, filters
npm run typecheck
npm run lint
npm run build
npx prisma studio
```

## Environment variables

Names only. Values belong in `.env` locally or in Coolify, and never in git.

| Variable | Used for |
| --- | --- |
| `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` | Shopify app client ID and secret |
| `SCOPES` | `read_customers,read_orders` |
| `SHOPIFY_APP_URL` | Public app URL. Also used to build technician login links and file links. |
| `DATABASE_URL` | PostgreSQL connection string |
| `STORAGE_DRIVER` | `local` (default) or `r2` |
| `STORAGE_DIR` | Folder for local files. `/data/uploads` in Docker; mount a persistent volume there. |
| `MAX_UPLOAD_MB` | Photo size limit (default 10) |
| `FILE_SIGNING_SECRET` | Signs expiring file links. Falls back to `SHOPIFY_API_SECRET`. |
| `TECH_SESSION_SECRET` | Signs the technician login cookie. Falls back to `SHOPIFY_API_SECRET`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Emails technician login links. Optional. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2, when `STORAGE_DRIVER=r2` |
| `REDIS_URL` | Background jobs (Phase 4) |
| `META_*` | WhatsApp Cloud API (Phase 4) |

## Roles

| Role | Access |
| --- | --- |
| `SUPER_ADMIN` | Everything. Assigned to the first Shopify user who opens the app. |
| `ADMIN` | Customers, surveys, workflow and publishing, technicians, templates, settings and logs. |
| `TECHNICIAN` | The `/tech` portal only, for assigned surveys. Admin pages reject this role. |

Private checklist notes and the review note are internal. They are excluded from the published snapshot, which is what the PDF and the customer will see.

## Deployment (Coolify on the VPS)

The app runs from this repo's `Dockerfile` in the **MAALI Survey** Coolify project, next to its own PostgreSQL. Each deploy runs `prisma migrate deploy` on start-up.

For uploaded files to survive redeploys, the application needs a persistent volume mounted at `/data/uploads`. In Coolify, open the application, go to Persistent Storage, and add a volume with destination path `/data/uploads`.

## External configuration still required

- **SMTP:** set it to email technician login links. Until then, admins copy links from the Technicians page.
- **Cloudflare R2:** set `STORAGE_DRIVER=r2` and the `R2_*` variables to move file storage off the VPS.
- **Protected customer data:** the Shopify Dev Dashboard may require approval before customer sync and lookups work.
- **Phases 3 and 4:** Meta WhatsApp, Redis and the customer account extension.
