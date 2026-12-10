# Meridian Desk Week 4 Lab

This folder contains the Monday authentication exercises. Monday, Tuesday, and Thursday use one
Express server. The separate Monday defense module adds a hardened comparison target without
modifying the original Monday attack routes.

> **Teaching simulation only:** The app intentionally includes vulnerable training code. It is not
> suitable for real users or production. Keep it on localhost.

## Requirements and startup

Use Node.js 20 or newer and pnpm 11.21.0. From the repository root:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
corepack pnpm test
corepack pnpm start
```

The app listens on `127.0.0.1:3001`. Open the Tuesday lesson at
[`http://127.0.0.1:3001/tuesday`](http://127.0.0.1:3001/tuesday), or the Monday sign-in page at
[`http://127.0.0.1:3001/`](http://127.0.0.1:3001/). Stop the app with `Ctrl+C`.

To use another local port if 3001 is busy, set `PORT` without changing the host:

```bash
PORT=3003 corepack pnpm start
```

## Monday defense, Tuesday, and Thursday student exercises

The Monday defense lesson is at `/monday-defense`. It patches a separate copy of the authentication
handler and retests the SSO role boundary in the browser. The Node test also verifies rejection of
a token signed with the known weak training key. See
[`../monday-defense-lab/README.md`](../monday-defense-lab/README.md) for the walkthrough.

For Tuesday, each learner should start their own server to get a unique per-instance flag. Open `/tuesday`, press
**F12**, and select the browser DevTools **Console**. Run the normal product search and then the
page's three stages: Boolean logic exposes draft products, the instructor-approved demonstration
discloses synthetic customer records, then the individual challenge retrieves the case for
fictional order `ORD-9005`. Verify the unique flag in the Console. Keep the server running until
the evidence is submitted; restarting creates a new flag. Do not test another site. See
[`../tuesday-SQL-injection-lab/README.md`](../tuesday-SQL-injection-lab/README.md) for student
notes and [`../tuesday-SQL-injection-lab/FACILITATOR_GUIDE.md`](../tuesday-SQL-injection-lab/FACILITATOR_GUIDE.md)
for instructor rehearsal details.

Thursday is at `/thursday`. It has students review safe metadata logs and patch the separate
`thursday-defense-lab/patch-target/search-handler.js` copy with a parameterized query. The Thursday
route then retests normal search and the three Tuesday disclosure cases, demonstrates a five per
30-second local browser-session limiter, and provides an in-memory Redis-style counter simulation.
See [`../thursday-defense-lab/README.md`](../thursday-defense-lab/README.md) and its facilitator guide.

The query is intentionally vulnerable in
[`searchCatalogVulnerable`](../tuesday-SQL-injection-lab/search-handler.js). The Tuesday module is
in the repository's top-level `tuesday-SQL-injection-lab/` folder. Its in-memory SQLite database
contains fictional products, synthetic customers with `.test` emails, fictional orders, and one
restricted synthetic fulfillment case with a randomly generated flag. It does not persist to disk;
each local server instance receives a different flag. The three vulnerable stages demonstrate a
Boolean filter bypass, customer-record disclosure, and case-file disclosure. The defensive takeaway
is to use a parameterized query so input remains data. The exercise maps to OWASP Top 10:2025 A05 —
Injection.

## Monday authentication exercise

Use `learner` / `learner` to sign in, inspect **My Session**, and follow the steps in **Lab
Console**. The SSO role flaw can retrieve the fictional incident case `IR-204` and marker
`LAB-IR-204-ORCHID`.

The app stores registered learner accounts locally in `monday-auth-lab/data/users.json`. From the
repository root, clear registrations and activity, invalidate sessions, and recreate demo
accounts by running this while the server is running:

```bash
corepack pnpm reset
```

The reset route accepts loopback requests only.

## Verification

```bash
corepack pnpm check
corepack pnpm test
```

All records in the Tuesday store and the two Monday incident markers are fictional. Do not use
this app against real services or expose it beyond loopback.
