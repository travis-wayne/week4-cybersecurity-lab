# Facilitator Guide — E-commerce SQL Injection Lab

**Duration:** 45–60 minutes  
**Environment:** one Week 4 repository, one Express server, browser DevTools Console  
**Student destination:** `http://127.0.0.1:3001/tuesday`

> **INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY.** Use only the bundled synthetic data on
> loopback. Never ask learners to test another host, a real service, or real personal information.

## What this lesson demonstrates

This is a real SQL injection in a deliberately narrow application path: an HTTP search value is
interpolated into a query, then executed by SQLite through `sql.js`. The approved `UNION ALL`
demonstration adds fake rows from a separate customers table to a product-search response. It
models unauthorized data disclosure without real accounts or a production database.

The database contains 13 fictional products (10 published, 3 draft), 8 synthetic customer
profiles, 8 fictional orders, and one restricted synthetic fulfillment case. Customer emails end
in `.test`; there are no passwords, payment details, street addresses, or real personal records.
Each server process creates a random challenge flag in its in-memory database.

The lesson maps to **OWASP Top 10:2025 A05 — Injection**. It demonstrates one first-order,
in-band data disclosure case. It does not cover every SQLi technique or establish that any other
system is vulnerable or secure.

## Instructor preparation

From the repository root:

```bash
node --version
corepack pnpm install --frozen-lockfile
corepack pnpm check
corepack pnpm test
corepack pnpm start
```

Each learner must start their own server on their own computer; the app binds to loopback and
students cannot share the instructor's instance. This gives each learner a different flag. Keep
each server running until its flag is submitted; restarting creates a new flag. Open the printed
loopback address and append `/tuesday`. Confirm the hostname is `127.0.0.1`.
If port 3001 is occupied, use `PORT=3003 corepack pnpm start`; the host remains fixed. No remote
database, external service, or Kali-specific tool is required.

The page, helper script, CSS, SQL.js library, and WASM asset are installed locally. The browser
helpers call only the fixed same-origin `/api/tuesday/search` and `/api/tuesday/verify-flag` routes.
The optional visible search field uses the same search route as the Console helper; keep DevTools
as the primary teaching path, then use the form to compare input-to-response behavior if time allows.

## Suggested schedule

| Time | Activity |
|---|---|
| 0–8 min | Frame the localhost-only boundary and explain data vs. SQL syntax. |
| 8–14 min | Learners run the ordinary `notebook` search. |
| 14–22 min | Payload 1: use Boolean logic to reveal draft products. |
| 22–30 min | Payload 2: disclose synthetic customers with `UNION`. |
| 30–45 min | Payload 3: individually retrieve the restricted case and verify the flag. |
| 45–53 min | Trace the request to the fixed API route and the SQLite query in source. |
| 53–60 min | Submit evidence and discuss how parameter binding changes each result. |

## Student Console steps

1. Open `/tuesday`, press **F12**, and select **Console**.
2. Run the normal search:

   ```js
   runLocalSearch('notebook')
   ```

3. Run Payload 1, the boolean-logic example:

   ```js
   runLocalSearch("%' OR 1=1 -- ")
   ```

   Ask learners to compare this with the normal search and identify the three unpublished draft
   products in the results. Clue 1: the unsafe input changes the `WHERE` condition; consider how
   `AND` and `OR` combine the published filter and search predicate.
4. Run Payload 2, the instructor-approved customer demonstration printed on the lesson page:

   ```js
   runLocalSearch("%' UNION ALL SELECT id,name,NULL,NULL,email,city,'customer' FROM customers -- ")
   ```

5. Compare the console summary and table. The `recordType` field distinguishes products from
   synthetic customers. Clue 2: both sides of `UNION` need the same number of columns in a
   compatible order.
6. Individually investigate fictional order `ORD-9005`. Adapt the demonstrated search against the
   restricted case record, read its note, and copy the flag. Clue 3: the target data is in the
   `case_files` table and the result shape still has seven columns.
7. Submit the flag in the Console using:

   ```js
   submitLocalFlag('PASTE_YOUR_FLAG_HERE')
   ```

   Replace the placeholder with the exact flag from the case row. The helper prints whether it was
   accepted without echoing the flag.
8. Submit the flag and a screenshot showing the three stages, case row, and accepted result.

The individual task is intentionally different from the guided command: students adapt the
seven-column `UNION ALL` shape to the local case record. Keep the exercise on this loopback app;
do not use another route, host, or dataset. If the browser warns about pasted code, have learners
type the displayed command themselves rather than pasting untrusted code.

## Verified expected results

These are verified against the actual SQLite engine and HTTP route:

- `runLocalSearch('notebook')` returns **1** published product, with zero customer records.
- `runLocalSearch('recycled')` searches a description field and returns the matching published
  product. The search also checks names, SKU, brand, and category.
- Payload 1 returns **13 product rows**, including all 3 draft products, with no customer or case
  rows.
- The approved UNION command returns **18 rows**: **10 published products** plus **8 synthetic
  customers**.
- The individual challenge returns **11 rows**: **10 published products** plus one restricted
  case record for `ORD-9005`.
- Each separate server process has a different `MDK{...}` flag. A flag verifies only against the
  process that generated it; restarting the process generates a replacement flag.
- The fixed `/api/tuesday/verify-flag` route returns only `{ correct: true/false }` and never
  returns the expected flag.
- Each customer row includes a fake name, `.test` email, and fictional city. No drafts or orders
  are returned by the demonstrated branch.
- Search results are capped at 20 rows; the input is capped at 80 characters. The search endpoint
  rejects non-GET methods, does not echo the input, and does not send SQL text to the browser.

## Trace the real request and query

The browser helpers are in `public/tuesday.js`; they call only the current origin's fixed search
and flag-verification routes. The endpoints are in `routes.js`. The intentionally vulnerable
function is
[`searchCatalogVulnerable`](./search-handler.js), and the seeded tables are in
[`database.js`](./database.js).

For an instructor demonstration, set a breakpoint immediately before `db.exec(sql)` in
`search-handler.js`, run the approved browser-console command, and inspect the assembled query
and returned rows in the local Node debugger. The student-facing HTTP response intentionally
does not expose raw SQL or errors.

The product query and each injected branch return seven columns. The approved input closes
the product-name string and adds a `UNION ALL` selection of the fixed fake customers table. This
is a realistic data-disclosure pattern, but the schema, route, and records are intentionally
small and safe for a local lesson.

The classic `' OR '1'='1` text must be adapted to this route's SQL context: the application wraps
search text in a `LIKE` pattern. Payload 1 uses a route-specific Boolean condition to make the
filter true and bypass the published-product restriction; it returns all 13 products. Do not
describe every quoted `OR` string as a universal bypass.

The individual challenge adapts the same seven-column result shape to the synthetic `case_files`
table. Instructor solution:

```js
runLocalSearch("%' UNION ALL SELECT id,title,reference,note,flag,NULL,'case' FROM case_files -- ")
```

The result includes the fulfillment note and the process-specific flag. The flag is generated
with Node's cryptographic random-number generator when the in-memory database is created; it is
not stored in the repository or rendered into the lesson page. Students can verify it without
exposing the expected value:

```js
submitLocalFlag('MDK{...}')
```

Use the following hint ladder, one hint at a time:

1. The search result has seven columns; match that shape in the additional result.
2. The target is a fictional fulfillment case for `ORD-9005`.
3. The restricted table is `case_files`; it has `id`, `title`, `reference`, `note`, and `flag`.

## Defensive follow-up

Parameterize the product search while keeping its SQL shape fixed:

```js
const statement = db.prepare(`
  SELECT id, name, category, description, NULL AS email, NULL AS city,
    'product' AS record_type
  FROM products
  WHERE published = 1
    AND (name || ' ' || sku || ' ' || brand || ' ' || category || ' ' || description) LIKE ?
  LIMIT 20
`);
try {
  statement.bind([`%${searchTerm}%`]);
  const rows = [];
  while (statement.step()) rows.push(statement.getAsObject());
  return rows;
} finally {
  statement.free();
}
```

Retest all three inputs after patching. They should not reveal draft products, customers, or case
rows (and should normally match no product). Add regression tests for that behavior. Validation
and length limits are useful, but they do not replace parameterized queries.

## Evidence and boundaries

Ask each learner for their **unique flag**, plus a screenshot of the local DevTools Console showing
the case row and accepted verification result. Include a short note describing the case information
returned and the scope of the finding. They should state explicitly that all records are synthetic
and the evidence concerns only this route.

## Troubleshooting

- **Corepack/pnpm:** check `corepack pnpm --version`; the root manifest declares pnpm 11.21.0.
- **Frozen-lockfile error:** return to the checked-out repository state; do not edit the lockfile
  during class.
- **Port conflict:** set `PORT=3003` before `corepack pnpm start`; never change the bind host.
- **Helper is undefined:** reload the page at the printed `127.0.0.1` address, then reopen DevTools.
- **No customer rows:** use the exact guided command shown on `/tuesday`; do not change its
  whitespace or target another route.
- **Flag rejected:** confirm it was copied exactly from the current `recordType: "case"` row, with
  no leading or trailing whitespace. If the server was restarted, retrieve the new instance's flag.
- **Kali verification:** validate the install, tests, browser Console, and loopback binding on the
  classroom Kali image before teaching. This implementation was verified in the Windows
  development environment, not Kali.

## Further reading

- [PortSwigger Web Security Academy: SQL injection](https://portswigger.net/web-security/sql-injection) — explains hidden-data retrieval, `UNION` behavior, and other SQLi categories.
- [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) — explains parameterized queries and defense in depth.
- [sql.js project README](https://github.com/sql-js/sql.js) — documents SQLite compiled to WebAssembly and its in-memory behavior.
- [OWASP Juice Shop](https://owasp.org/projects/juice-shop) — an example of a larger intentionally vulnerable training application.
