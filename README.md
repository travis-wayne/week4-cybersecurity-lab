# Week 4 Cybersecurity Lab

This repository contains Monday, Tuesday, and Thursday classroom exercises in the Meridian Desk
learning environment, including separate Monday and Thursday defense paths:

- **Monday — Authentication:** learners inspect JWT sessions and investigate a weak signing
  secret and a client-controlled SSO role. A fictional admin-only incident record demonstrates
  the impact.
- **Monday defense — Authentication:** learners patch a separate target to verify a local signed
  identity assertion, derive roles from trusted data, and reject tokens signed with the weak
  training key. The original Monday attack routes remain unchanged.
- **Tuesday — SQL injection:** learners use the browser DevTools Console to search a fictional
  e-commerce catalog and work through three stages: bypass the published-product filter, expose
  synthetic customer records, and retrieve a restricted fulfillment case from the same in-memory
  SQLite database. The individual case flag is unique to each learner's local server instance.
- **Thursday — Defense:** learners correlate safe event metadata, patch a separate copy of the
  vulnerable search using a bound SQL parameter, retest the Tuesday controls, observe a per-browser
  rate limit, and use an explicitly in-memory Redis-style counter simulation.

The Monday defense and Thursday patch targets are separate from their attack baselines. They
preserve the Monday authentication attacks and Tuesday SQL injection exercise for comparison.

> **Teaching simulation only:** This project intentionally contains vulnerable training routes.
> This is a teaching simulation. It is not suitable for real users or production. Keep it on
> localhost and use only the fake data included in this repository. Do not expose it to a network
> or test real systems.

## Repository layout

```text
week4-cybersecurity-lab/
|-- package.json / pnpm-lock.yaml # one install and command entry point
|-- monday-auth-lab/              # Monday app and existing authentication exercises
|-- monday-defense-lab/           # Monday hardened comparison target, walkthrough, and tests
|-- tuesday-SQL-injection-lab/    # Tuesday routes, fake store database, console lesson, tests, guides
`-- thursday-defense-lab/         # Thursday patch target, safe logs, rate limit, simulation, tests
```

All modules run through one Express server. Monday and Thursday defense targets are separate
editable copies; they do not patch their deliberately vulnerable baselines.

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

## Thursday: defense, patch, and retest

Open `/thursday` on the same local server. Students review safe event metadata, then patch only:

```text
thursday-defense-lab/patch-target/search-handler.js
```

The Thursday route calls this separate copy; the Tuesday vulnerable baseline remains unchanged.
After replacing string interpolation with a prepared statement and bound `LIKE` parameter, save
the file, restart the server with `Ctrl+C` and `corepack pnpm start`, then run all four Thursday
retests: ordinary `notebook`, Boolean draft-filter test, customer disclosure test, and case-file
test. The positive product control must still work while the three unauthorized disclosures are
blocked.

Thursday search is limited to **5 requests per 30 seconds per random browser session**. Rate
limiting may slow repeated requests; it does not fix SQL injection. Parameterized queries are the
primary fix. Event logs retain up to 200 safe metadata-only records in memory and exclude inputs,
SQL, cookies, flags, and request bodies. The Redis segment is an **in-memory simulation only**;
no Redis server is connected.

See the [Thursday student guide](./thursday-defense-lab/README.md) and
[facilitator guide](./thursday-defense-lab/FACILITATOR_GUIDE.md) for exact steps, expected results,
and troubleshooting.

## Monday: authentication exercises

The Monday playground remains available at `/`. Learners use the demo account `learner` /
`learner`, inspect the session on **My Session**, and follow the browser exercises in **Lab
Console**. The SSO role flaw can be used to retrieve the fictional case `IR-204` and evidence
marker `LAB-IR-204-ORCHID`.

The separate defense walkthrough is at `/monday-defense`. Students patch
`monday-defense-lab/patch-target/auth-handler.js`, run four browser checks, and use a Node test to
verify that a token signed with the known weak training key is rejected. The original Monday
attack routes remain unchanged. See the [Monday defense student guide](./monday-defense-lab/README.md).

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
| `/monday-defense` | Monday authentication patch and browser retest lesson |
| `/api/monday-defense/status` | Read the separate Monday target's patch status |
| `/api/monday-defense/demo/learner-assertion` | Fixed local learner-only IdP fixture for the lesson |
| `/api/monday-defense/sso/validate` | Separate Monday defense target |
| `/api/monday-defense/admin/case` | Protected case used by the Monday defense target |
| `/tuesday` | Tuesday SQL injection lesson |
| `/api/tuesday/search?q=...` | Fixed local catalog search; GET only |
| `/api/tuesday/verify-flag` | Local per-instance flag verifier; POST only |
| `/thursday` | Thursday safe-log, patch, rate-limit, and counter simulation lesson |
| `/api/thursday/logs` | Read bounded safe event metadata |
| `/api/thursday/search?q=...` | Thursday editable patch target with per-session rate limiting |
| `/api/thursday/rate-limit/reset` | Reset only the current browser's in-memory counter |
| `/api/thursday/redis-demo/*` | In-memory Redis-style counter simulation; no Redis connection |
| `/api/sso/validate` | Intentionally flawed Monday SSO exercise |
| `/api/admin/case` | Admin-only fictional Monday incident case |
| `/api/reset` | Loopback-only Monday classroom reset |

The Monday defense routes verify only the separate learning target; they do not harden the original
Monday attack endpoints.

The Tuesday and Thursday search endpoints accept one bounded `q` value and return at most 20
rows. Thursday's safe event log never records the search value or SQL. The separate flag verifier
reports only whether the submitted flag matches the current local instance. No route accepts a
target selector or connects to an external service. Browser helpers use only fixed local routes.

## Package scripts and offline behavior

- `corepack pnpm start` — start the single local app.
- `corepack pnpm test` — run the offline Node test suite.
- `corepack pnpm check` — check JavaScript syntax and confirm the local SQL.js WASM asset exists.
- `corepack pnpm reset` — reset Monday demo accounts and activity while the server is running.

After the locked dependencies are installed, the lesson pages load CSS, JavaScript, and SQLite WASM
from local files. The exercises make no analytics, external API, CDN, or remote-font requests. The
in-memory catalog, safe event store, rate-limit counters, and Redis-style simulation are recreated
at server startup. Restarting also generates a new Tuesday case flag.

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
