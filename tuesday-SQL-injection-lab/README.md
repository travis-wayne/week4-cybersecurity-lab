# Tuesday — E-commerce SQL Injection Lab

This student guide uses the browser DevTools Console to call fixed routes in the local Tuesday
module. The lab runs inside the existing Week 4 Express server; it does not start a second app.

> **INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY.** This is a teaching simulation, not production
> software. Use only the fictional local data. Keep the server on localhost.

## Start the single local app

From the repository root:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm start
```

Open `http://127.0.0.1:3001/tuesday`. If the server prints a different port, use that URL. Confirm
the address starts with `http://127.0.0.1:`. Each student should run their own server instance to
receive a unique challenge flag. Keep it running until the flag is accepted; restarting generates
a new flag. If port 3001 is busy, choose another local port:

```bash
PORT=3003 corepack pnpm start
```

## Guided demonstration

1. Press **F12** and choose the browser's **Console** tab.
2. Run the normal search:

   ```js
   runLocalSearch('notebook')
   ```

   It should return a published product. Try ordinary terms such as `desk`, `outdoor`, `wireless`,
   or `recycled` to search the seeded product fields.
3. Run Payload 1, the boolean-logic example:

   ```js
   runLocalSearch("%' OR 1=1 -- ")
   ```

   It should return all 13 products, including three draft listings. Clue 1: the vulnerable
   query checks `published = 1`, then combines the search condition with `OR`. Observe how a true
   condition changes which rows pass.
4. Run Payload 2, the guided customer disclosure shown on the page:

   ```js
   runLocalSearch("%' UNION ALL SELECT id,name,NULL,NULL,email,city,'customer' FROM customers -- ")
   ```

   Clue 2: both sides of `UNION` need the same number of columns in a compatible order. Look for
   rows with `recordType: "customer"` and inspect their synthetic names, `.test` email addresses,
   and fictional cities.

The command above is for the guided demonstration only. The individual challenge below asks you to
adapt what you learned, using only this local lab.

## Individual CTF challenge

Payload 3 is the individual case challenge. Investigate the fictional fulfillment hold for order
`ORD-9005`:

1. Use `runLocalSearch(...)` in the DevTools Console to find the restricted local case record.
   Clue 3: the case is in `case_files` and has reference `ORD-9005`. Adapt the same result-column
   shape to retrieve it. Ask the instructor for another hint if you get stuck.
2. Read the case note and copy the row's `flag` value.
3. Check it in the Console, replacing the example text with your exact flag:

   ```js
   submitLocalFlag('PASTE_YOUR_FLAG_HERE')
   ```

4. A correct flag prints an acceptance message. Submit the flag, a screenshot showing the case row
   and accepted result, and one sentence describing the information disclosed.

The challenge flag is random for each local server instance and is not shown on the page or in
normal product-search results. The verifier reports only whether the submitted value is correct;
it does not return the flag. Keep the server running until you have submitted your evidence.

Do not target another site, query unrelated systems, or enter real personal data. The search and
verification helpers call only the fixed same-origin `/api/tuesday/search` and
`/api/tuesday/verify-flag` routes.

## Optional page-input comparison

The page also has a visible search-term field. Enter the same local exercise inputs there and
select **Search local catalog** to see the response in an on-page table. This sends the value to
the same bounded local search route; it is not a separate SQL console. The DevTools Console remains
the primary exercise, and `submitLocalFlag(...)` is still used to verify the individual flag.

## What this demonstrates

The database contains 13 fictional products, 8 synthetic customer profiles, 8 fictional orders,
and one restricted synthetic case file. The normal route is intended to search published product fields. The vulnerable function
[`searchCatalogVulnerable`](./search-handler.js) interpolates the search text into SQL, which lets
Payload 1 bypass the published-products filter, the guided demonstration add customer rows, or the
individual challenge add the case file to the result.

This is a real SQL query executed by SQLite through `sql.js`, not a mock parser. The database is
in-memory and is recreated when the server starts. The emails use the reserved `.test` domain;
there are no real people, addresses, payment details, passwords, or credentials.

This proves only that this fixed demonstration route mishandles the lab inputs. It does not
prove that other routes or applications are vulnerable or secure.

The Thursday defense module has learners apply this fix to a separate Thursday handler and retest
the same inputs, while leaving this Tuesday baseline intact. See
[`../thursday-defense-lab/README.md`](../thursday-defense-lab/README.md). The lesson maps to
**OWASP Top 10:2025 A05 — Injection**.

## Evidence to submit

- Screenshot showing the three stages in the local DevTools Console, the case row, and the accepted
  flag result.
- Your unique flag and the synthetic order reference.
- A short explanation of what the disclosure revealed and what the evidence does—and does not—prove.
