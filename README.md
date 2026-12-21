# Dakbaksho — Next.js + Drizzle + Better Auth + PostgreSQL

Production-grade modular build of **Dakbaksho** (formerly The 1886 Postal Desk), preserving 100% of its flat-editorial zero-shadow 1886 visual identity, bespoke transparent illustrations, paginated page-turn letter reader, persistent Red Pillar Post Box stack, and 60fps D3 2D/3D Route Atlas.

## Stack
- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict)
- **UI & Design System:** Custom zero-shadow 1886 flat-editorial CSS + unified 20x20 1.5px SVG icon kit + Vercel AI SDK (`@ai-sdk/react`) optional period-quill assistant
- **Auth:** Better Auth (`drizzleAdapter`, email/password + Google OAuth, automatic immutable `poBoxCode` & blind `emailLookupHash`)
- **Database:** PostgreSQL 16 + PostGIS + Drizzle ORM (`countries`, `cities`, `gpo_offices`, `users`, `letters`, `letter_route_legs`, `user_mailbox_counters`, `user_blocked_senders`, `user_philatelist_ledger`, `contacts`, `notifications`, `outbox_events`)
- **Security & Scale:** Strict security headers (`src/middleware.ts`), Zod input validation, Redis Lua token-bucket rate limiting, constant-time anti-enumeration for anonymous mail, `clientDispatchId` idempotency, Optimistic Concurrency Control (`version`), and `FOR UPDATE SKIP LOCKED` arrival sweeper.

## Quick Start
```bash
cp .env.example .env.local
npm install
npm run db:push
npm run db:seed
npm run dev
```
