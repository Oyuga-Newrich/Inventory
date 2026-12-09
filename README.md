# Kodi Stock

Multi-tenant inventory for ISP equipment. Each company has its own workspace. Stock moves from a warehouse onto a vehicle, can be moved to another vehicle, and is recorded against the person who loaded it or used it at a customer site.

## Run locally

```bash
npm run db:setup
npm run dev
```

Open http://localhost:3000.

Demo company: `admin@demo.local` / `DemoAdmin123!`

Create another company from the sign-up page. Its stock, customers, and team stay separate.

Copy `.env.example` to `.env` if you do not already have one. `SESSION_SECRET` must be at least 32 characters. SQLite is for local development; the schema can move to Postgres later.
