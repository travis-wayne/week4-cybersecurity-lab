# Week 4 Cybersecurity Lab

This repository contains two classroom exercises in the Meridian Desk learning environment:

- **Monday — Authentication:** learners inspect JWT sessions and investigate a weak signing
  secret and a client-controlled SSO role. A fictional admin-only incident record demonstrates
  the impact.
- **Tuesday — SQL injection:** learners use the browser DevTools Console to search a fictional
  e-commerce catalog and work through three stages: bypass the published-product filter, expose
  synthetic customer records, and retrieve a restricted fulfillment case from the same in-memory
  SQLite database. The individual case flag is unique to each learner's local server instance.

The Tuesday lab is a separate module. It does not replace or change the Monday authentication
exercises.

> **Teaching simulation only:** This project intentionally contains vulnerable training routes.
> It is not suitable for real users or production. Keep it on localhost and use only the fake data
> included in this repository. Do not expose it to a network or test real systems.

## Repository layout

```text
week4-cybersecurity-lab/
|-- package.json / pnpm-lock.yaml # one install and command entry point
|-- monday-auth-lab/              # Monday app and existing authentication exercises
`-- tuesday-SQL-injection-lab/    # Tuesday routes, fake store database, console lesson, tests, guides
```

Both day modules run through one Express server. The Tuesday folder does not create a second
server or require a second checkout.

## Requirements

- Node.js 20 or newer
- Corepack and pnpm 11.21.0
- A modern browser

## Clone and install

```bash
git clone https://github.com/travis-wayne/week4-cybersecurity-lab.git
cd week4-cybersecurity-lab
node --version
corepack pnpm install --frozen-lockfile
```

In PowerShell, from the repository root:

```powershell
node --version
corepack pnpm install --frozen-lockfile
```

## Start the lab

Run checks and tests before class:

```bash
corepack pnpm check
corepack pnpm test
```

Start the single local server:

```bash
corepack pnpm start
```

The server binds to **127.0.0.1 only** on port **3001**. Open the Tuesday exercise at
[`http://127.0.0.1:3001/tuesday`](http://127.0.0.1:3001/tuesday). Monday's sign-in page is at
[`http://127.0.0.1:3001/`](http://127.0.0.1:3001/). Stop the server with `Ctrl+C`.

If port 3001 is already in use, choose a different local port; the host remains fixed:

```bash
PORT=3003 corepack pnpm start
```

```powershell
$env:PORT = "3003"
corepack pnpm start
```

The terminal prints the actual loopback URL. Do not add a host override or expose the service to
the LAN.

## Tuesday: SQL injection exercise

1. Each learner starts their own local server, browses to `/tuesday`, and confirms the address
   begins with `http://127.0.0.1:`.
2. Open browser DevTools with **F12**, select **Console**, and run the normal `notebook` search
   shown on the page.
3. Run Payload 1 to observe Boolean logic exposing the three draft products.
4. Run Payload 2, the guided customer-disclosure demonstration. Do not change the guided command
   or test any other site.
5. Optionally enter the same local search values in the page's visible input field and compare its
   results; it calls the same fixed local search route.
6. Individually complete Payload 3: investigate fictional order `ORD-9005`, retrieve its
   restricted case note and unique flag, then verify it in the Console.
7. Submit evidence of all three stages and the flag for Thursday's patch and retest. Keep the
   server running until evidence is captured; restarting creates a new flag.

The local database contains 13 fictional products, 8 synthetic customer profiles, 8 fictional
orders, and one restricted synthetic case file. Payload 1 returns all 13 products, including 3
drafts; Payload 2 returns 10 published products and all 8 fake customer records; Payload 3 returns
the case record and a different random flag for each local server process. Every customer email uses the reserved
`.test` domain; no real user, password, payment data, or address is stored. The results demonstrate
data disclosure through this one local search route.

See [the Tuesday student notes](./tuesday-SQL-injection-lab/README.md) for the short walkthrough
and [the facilitator guide](./tuesday-SQL-injection-lab/FACILITATOR_GUIDE.md) for rehearsal details,
expected results, and troubleshooting.

### Why the route is vulnerable

The isolated training function is
[`searchCatalogVulnerable`](./tuesday-SQL-injection-lab/search-handler.js), which inserts the
bounded search value into a fixed SQL statement. The database is a real `sql.js` SQLite database
held in memory; no database file is written. The defensive follow-up is to use a prepared,
parameterized statement so SQL instructions and user data remain separate. Input length limits
alone do not prevent SQL injection.

The lesson maps to **OWASP Top 10:2025 A05 — Injection**. It is intentionally narrow and does not
cover all injection types or demonstrate a complete production security review.

## Monday: authentication exercises

The Monday playground remains available at `/`. Learners use the demo account `learner` /
`learner`, inspect the session on **My Session**, and follow the browser exercises in **Lab
Console**. The SSO role flaw can be used to retrieve the fictional case `IR-204` and evidence
marker `LAB-IR-204-ORCHID`.

The app also supports local account registration. Account records are stored under `monday-auth-lab/data/users.json` and are ignored by Git. From
the repository root, clear registrations, activity, and sessions while retaining the demo
accounts by running:

```bash
corepack pnpm reset
```

The reset endpoint is limited to loopback requests.

## Routes

| Route | Purpose |
|---|---|
| `/` | Monday sign-in page |
| `/dashboard` | Monday learner workspace |
| `/my-session` | Monday session claims |
| `/lab` | Monday browser exercises |
| `/admin` | Monday admin exercise |
| `/tuesday` | Tuesday SQL injection lesson |
| `/api/tuesday/search?q=...` | Fixed local catalog search; GET only |
| `/api/tuesday/verify-flag` | Local per-instance flag verifier; POST only |
| `/api/sso/validate` | Intentionally flawed Monday SSO exercise |
| `/api/admin/case` | Admin-only fictional Monday incident case |
| `/api/reset` | Loopback-only Monday classroom reset |

The Tuesday search endpoint accepts one bounded `q` value, returns at most 20 fake rows, and does
not return SQL text or echo the search value. The separate flag verifier reports only whether the
submitted flag matches the current local instance. Neither route accepts a target selector or
connects to an external service. Browser-console helpers call only these fixed local routes.

## Package scripts and offline behavior

- `corepack pnpm start` — start the single local app.
- `corepack pnpm test` — run the offline Node test suite.
- `corepack pnpm check` — check JavaScript syntax and confirm the local SQL.js WASM asset exists.
- `corepack pnpm reset` — reset Monday demo accounts and activity while the server is running.

After the locked dependencies are installed, the Tuesday page loads its CSS, JavaScript, and
SQLite WASM from local files. The exercise makes no analytics, telemetry, external API, CDN, or
remote-font requests. The in-memory catalog is recreated at server startup and is lost when the
process stops.

## Repository notes

`monday-auth-lab/docs/` and `monday-auth-lab/scripts/` are intentionally Git-ignored as previously
requested. The distributed Tuesday student notes and facilitator guide are outside those ignored
folders. The optional Monday terminal helper under `scripts/`, if present locally, will not be
included in a Git checkout.

## Safety and scope

- Use only on the student's own computer with the bundled fictional data.
- The production listener explicitly binds to `127.0.0.1`; `PORT` may change the port only.
- Do not deploy, tunnel, port-forward, or expose this intentionally vulnerable application.
- Do not test any real service or enter real personal data, credentials, or secrets.
- Treat all results and evidence markers as disposable classroom evidence, not production data.
