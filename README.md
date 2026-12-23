# Dakbaksho

Dakbaksho is a slow-correspondence platform that reimagines digital mail as an 1886 postal ritual. Users compose illustrated letters, choose postage and stationery, dispatch them to PO Boxes or public handles, and follow each letter through a distance-based transit network.

The product is a full-screen correspondence desk with separate views for writing, letterbox, transit, contacts, keepsakes, collection, the route atlas, profile, and settings. The visual system preserves flat editorial styling, period typography, parchment textures, stamps, wax seals, and a persistent red post-box motif without drop shadows.

**Production:** [dakbaksho.org](https://dakbaksho.org)  
**Cloudflare backup:** [1886post.himelz.studio](https://1886post.himelz.studio)

## Highlights

- **Post office identity** — Every account receives an immutable, city-based PO Box code. Public handles are also available for calling cards and readable postal addresses.
- **Dispatch and transit** — Letters are routed through 64 Bangladesh districts, upazila post offices, and 15 global hubs. Transit time is calculated from geographic distance and carrier mode.
- **Period stationery** — Choose paper stock, frame, ink, font, stamp, wax seal, postmarks, and bilingual letter formatting.
- **Letterbox workflow** — Read, collect, archive, quarantine, recall, and reply to delivered correspondence with optimistic state updates.
- **Anonymous mail** — Guest senders can dispatch letters through a session and fingerprint system without exposing a permanent account identity.
- **Mutual contacts** — Add contacts by PO Box or postal handle, manage contact requests, and apply individual receiving policies.
- **Keepsakes and collection** — Preserve notable letters and collect stamps and city postmarks in a philatelist ledger.
- **Route Atlas** — Explore a D3-based 2D/3D postal map with sender, receiver, route, world, country, and city views.
- **Optional end-to-end encryption** — Registered users can opt into a client-side vault with RSA-OAEP key wrapping, AES-GCM letter payloads, passphrase recovery, and key rotation.
- **PWA support** — Installable manifest, offline service worker assets, web push notifications, and responsive desktop/mobile layouts.
- **Bilingual interface** — English and Bangla typography, copy, postal prompts, and stationery rendering.

## Stack

- **Application:** Next.js 15 App Router, React 19, TypeScript
- **Data:** PostgreSQL through Supabase, Drizzle ORM and Drizzle Kit
- **Authentication:** Better Auth with email/password and optional Google OAuth
- **State and data:** TanStack Query, Zustand, React server/API routes
- **Security:** Zod validation, Web Crypto, HMAC email lookup, strict security headers, Turnstile hooks, Redis token buckets, and idempotent dispatch
- **Postal engine:** Haversine distance, historical carrier estimates, arrival sweeps, postal leg records, and optimistic concurrency control
- **Visualization:** D3 Geo, TopoJSON, world-atlas data, custom SVG stamps and route illustrations
- **AI:** Optional AI SDK integrations for postal prompts and quill assistance
- **Deployment:** OpenNext for Cloudflare Workers; primary hosting on Altare.gg

## Project structure

```text
src/app/          App Router pages and API routes
src/components/   Desk shell, mail views, profile, settings, postal art, and PWA UI
src/db/           Drizzle schema, database client, and seed data
src/lib/          Auth, postal rules, transit engine, security, Atlas, stores, and queries
src/types/        Shared desk and postal domain types
public/           PWA assets, illustrations, fonts, stamps, and service worker
Patch/            Deployment and environment-specific patches
drizzle/          SQL migrations and Drizzle metadata
scripts/          Repository lint utilities
```

## Local development

### Prerequisites

- Node.js 20 or newer
- npm
- A PostgreSQL database, preferably Supabase
- Optional Redis, Google OAuth, Cloudflare Turnstile, Web Push VAPID credentials, and Google AI credentials

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Update `.env.local` with real database and application values. The example file documents the required and optional variables:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL/Supabase pooled connection URI |
| `NEXT_PUBLIC_APP_URL` | Public application origin |
| `BETTER_AUTH_URL` | Better Auth base URL |
| `BETTER_AUTH_SECRET` | Better Auth signing secret |
| `EMAIL_LOOKUP_HMAC_PEPPER` | HMAC pepper for blind email lookup |
| `ANON_FINGERPRINT_SALT` | Salt for anonymous sender fingerprints |
| `GUEST_SESSION_SECRET` | Guest session signing secret |
| `CRON_SECRET` | Authorization secret for arrival sweeper requests |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google OAuth provider |
| `TURNSTILE_SECRET_KEY` | Optional Cloudflare Turnstile verification |
| `REDIS_URL` | Optional Redis-backed security rate limits |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional web push notifications |

Never commit `.env.local`, credentials, database passwords, private keys, or VAPID private keys.

### 3. Prepare the database

```bash
npm run db:push
npm run db:seed
```

For migration-based workflows:

```bash
npm run db:generate
npm run db:migrate
```

### 4. Start the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production Next.js build |
| `npm run start` | Serve a production Next.js build |
| `npm run lint` | Check comment policy and run oxlint |
| `npm run typecheck` | Run strict TypeScript checking |
| `npm test` | Run the Node test suite with `tsx --test` |
| `npm run db:push` | Push the Drizzle schema to PostgreSQL |
| `npm run db:generate` | Generate SQL migrations |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:seed` | Seed postal geography and prompts |
| `npm run preview` | Build and preview the Cloudflare Worker locally |
| `npm run deploy` | Build and deploy the Cloudflare Worker |

## Database and postal model

The database is organized around postal users, letters, route legs, geographies, and operational state:

- `users`, `sessions`, `accounts`, and `verifications` for Better Auth and postal profiles
- `letters` and `letter_route_legs` for dispatch, transit, delivery, and route history
- `countries`, `cities`, and `gpo_offices` for location and distance calculations
- `contacts`, `contact_requests`, and `user_blocked_senders` for correspondence relationships
- `user_mailbox_counters` for mailbox aggregates
- `user_philatelist_ledger` for stamps and postmarks
- `notifications`, `push_subscriptions`, and `outbox_events` for delivery updates
- `postal_prompts` for bilingual writing prompts
- `postal_handles` and `user_po_box_aliases` for public identities and address migration

Dispatch uses idempotency keys, postal distance calculations, recipient receiving policies, and optimistic concurrency control. The arrival sweeper processes queued letters and advances transit state, while route legs preserve the journey for the Atlas and letter tracking views.

## Security notes

- Email addresses used for postal lookup are HMAC-hashed.
- Anonymous senders are rate-limited and can be blocked or quarantined.
- Letter dispatch uses Zod schemas and server-side validation.
- The optional E2EE vault keeps private keys in IndexedDB and encrypts letter bodies in the browser.
- The PWA and push notification implementation is designed to degrade cleanly when VAPID credentials are not configured.
- Redis-backed rate limiting is optional; the application can also use database-backed security controls.

## Deployment

The project supports OpenNext deployment to Cloudflare Workers:

```bash
npm run preview
npm run deploy
```

Deployment configuration is stored in `wrangler.jsonc`. Review the Worker name, routes, public variables, compatibility flags, assets binding, and secrets before deploying.

For a normal production database deployment:

1. Configure the Supabase/PostgreSQL connection in `DATABASE_URL`.
2. Apply migrations with `npm run db:migrate` or synchronize with `npm run db:push`.
3. Seed geography and prompts with `npm run db:seed` when initializing an environment.
4. Configure all required Better Auth and security secrets outside source control.
5. Build and deploy only after verifying the target environment and account.

## Legacy name

Dakbaksho is the rebranded successor to **The 1886 Postal Desk**. Legacy `@1886post.org` postal addresses remain supported through the application's legacy-domain configuration.

## License

Add a license file before publishing or redistributing this repository.
