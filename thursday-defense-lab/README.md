# Thursday — Defend, Patch, and Retest

**Duration:** about 60–75 minutes  
**Route:** `http://127.0.0.1:3001/thursday`  
**Prerequisite:** complete the Tuesday local exercise and install the root workspace.

> **INTENTIONALLY VULNERABLE — LOCAL TRAINING ONLY.** This is a teaching simulation. It is not
> suitable for real users or production. Keep it on localhost.

This lesson uses the same single Express server and in-memory SQLite catalog as Tuesday. The
Tuesday vulnerable baseline stays unchanged. Thursday calls its own deliberately vulnerable,
editable search-handler copy, so students patch Thursday and compare results without removing the
Tuesday evidence.

## Learning outcomes

By the end of the session, you should be able to:

- Correlate a local lab event from safe metadata while explaining the limits of that evidence.
- Replace SQL string interpolation with a prepared statement and bound search parameter.
- Use one positive and three negative controls to demonstrate that the patch preserves normal
  search while blocking the tested disclosures.
- Explain what a session rate limit can and cannot protect against.
- Distinguish the in-memory Redis-style demonstration from a real Redis service.

## Start the lab

From the repository root:

```bash
corepack pnpm check
corepack pnpm test
corepack pnpm start
```

Open the printed `127.0.0.1` address and append `/thursday`, for example
`http://127.0.0.1:3001/thursday`. The signed-in home page also links directly to the Thursday
exercise. Do not change the listener host or expose the server to a network. If port 3001 is busy,
choose another local port using the existing `PORT` option. Stop the process with **Ctrl+C**.

The application database, event log, per-browser rate counters, and Redis-style simulation are
in-memory. Restarting clears those values and recreates the Tuesday per-process challenge flag.
Save Tuesday evidence before restarting; its flag belongs to that server process.

## 1. Read and interpret the safe event log

1. Complete at least one request in the Tuesday lab before opening Thursday. The log starts empty
   for each server process; it does not invent example learners or activity.
2. In **Correlate the lab activity**, choose **Tuesday**, **Tuesday search**, and an outcome that
   matches an activity you observed, then select **Apply filters**.
3. Read one row across: event ID and timestamp identify the event; route and day show where it
   occurred; status and result count describe the response; outcome and mode summarize the
   server-side classification.
4. Record only those safe metadata fields. Explain how the row helps correlate the event, and
   explicitly note that it does not reveal the exact query or prove a user’s intent.
5. Use **Refresh events** after another lab action. Select **All days**, **All routes**, and
   **All outcomes** to remove filters.

The event store holds at most 200 recent events in memory. An empty state means no matching lab
actions have occurred in this process; events are live metadata, not fabricated sample activity.
Logs never include raw search terms, SQL, cookies, flags, request bodies, student names, or client
addresses. Metadata can help correlate events but cannot prove exactly what someone entered or
their intent.

## 2. Open and inspect the correct Thursday-only file

From the repository root, open:

```text
thursday-defense-lab/patch-target/search-handler.js
```

On Kali with Mousepad:

```bash
mousepad thursday-defense-lab/patch-target/search-handler.js
```

If Mousepad is not installed, open that exact file in the text editor available on the system.
**Do not edit `tuesday-SQL-injection-lab/search-handler.js`.** That file is the Tuesday baseline.

Before changing anything, find `searchCatalog`, read the current query, and identify the
interpolated search term. The Thursday route imports this patch-target file directly. Its initial
`PATCH_STATUS = 'vulnerable'` is a status annotation near the top of this file. After implementing
the query fix, use your editor’s Find feature (**Ctrl+F**) to locate the declaration and change
`const PATCH_STATUS = 'vulnerable';` to `const PATCH_STATUS = 'patched';`. Changing the label alone
cannot pass the behavior checks.

## 3. Replace interpolation with a prepared statement

In the Thursday handler, replace the `db.exec` SQL-string interpolation with a fixed statement.
Keep the selected columns, published filter, and 20-row limit unchanged. Replace the interpolated
term with `LIKE ?`, bind the full `LIKE` pattern as one value, collect object rows, map them using
the existing `mapRow` helper, and free the statement in `finally`:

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
  return rows.map(mapRow);
} finally {
  statement.free();
}
```

The `?` is a placeholder for a value, not a place to concatenate SQL. Binding keeps the statement
structure fixed. `finally` releases the prepared statement after success or failure. The list
concatenation remains fixed application code; only the search term is bound data.

Save the file after updating the status annotation as described above.

Before restarting, review the edit: there should be no `${searchTerm}` in the SQL text; the
parameter list should contain exactly one search value; the result objects should still pass
through `mapRow`; and statement cleanup must run on both success and error paths.

## 4. Restart and retest each behavior

The Node process has already loaded the source file, so edits do not take effect until restart:

1. In the server terminal, press **Ctrl+C**.
2. From the repository root, run `corepack pnpm start`.
3. Reopen or refresh `/thursday`.
4. Choose **Run all four retests**. This sends one normal product search and the same three
   Tuesday teaching inputs to the Thursday route. If you have already used the Thursday search,
   reset the browser counter first; the retest requires four allowed requests.

Expected behavior after a correct patch:

| Control | Expected result |
|---|---|
| `notebook` | One published Meridian Notebook remains searchable. |
| Boolean draft test | No unpublished product IDs (1011–1013) are returned. |
| Customer `UNION` test | No customer records are returned. |
| Case-file `UNION` test | No case record or flag is returned. |

The retest says **Re-test passed** only when the positive control and all three negative controls
pass against the running handler, and its status annotation is `patched`. The label is not a
security control: the output checks are the evidence that the actual query behavior changed.

## 5. Observe the rate limiter

Thursday search has a fixed-window limit of **5 requests per 30 seconds per random browser
session**. Each browser gets an opaque `HttpOnly`, `SameSite=Strict` local cookie. The cookie is
not shown in page results or logs. Counters are process memory and clear at restart.

1. Choose **Send six searches** to see five allowed responses followed by a `429 Too Many Requests`
   response.
2. Read the on-page message and `Retry-After` delay. The counter belongs to this browser’s local
   cookie session; another browser has its own counter.
3. Choose **Reset this browser’s counter** and confirm. Only that browser session’s local counter
   is reset. This does not reset another browser’s counter or change the search query.

Rate limiting may slow repeated requests. It does not fix SQL injection. Parameterized queries
are the primary fix.

## 6. Redis-style counter and expiry

The always-available demo is explicitly a simulation:

> Simulation — in-memory preview; no Redis server is connected.

Choose **INCR demo counter**, then **Read TTL**. The first increment creates a 60-second
simulation expiry. Additional increments raise the counter without extending that expiry. The UI
counts the TTL down; after expiry, read the status again to confirm the value is zero. **Reset demo
counter** clears only this simulation value.

No Redis client or service is required or contacted. This does not demonstrate cross-process
Redis behavior; it demonstrates the familiar increment/TTL/expiry sequence in one process. The
simulated counter disappears when the app restarts.

## Evidence checklist

- Safe event fields used to correlate the Tuesday activity, plus one limitation of that evidence.
- The exact Thursday patch file and function changed.
- Four retest results: positive `notebook` control, Boolean, customer, and case.
- The five-per-30-second rate-limit behavior, `429`, and reset result.
- Redis mode recorded as **simulation**, not a Redis connection.

Do not include raw search values, SQL, request bodies, cookies, flags, or personal data in notes.

## Troubleshooting

- **`corepack pnpm` fails:** from the repository root, check Node/Corepack and run the documented
  install command if dependencies are absent: `corepack pnpm install --frozen-lockfile`.
- **Retest still finds drafts/customers/case:** ensure you edited the Thursday patch target, saved
  it, restarted the process, and set the status annotation. Verify query uses `LIKE ?` and binds
  `[%${searchTerm}%]` as one parameter.
- **Prepared statement error:** check the `sql.js` statement API: `prepare`, `bind`, `step`,
  `getAsObject`, and `free`. Keep `free()` in `finally`.
- **Retest gets 429:** reset this browser session’s counter, or wait for its 30-second window to
  expire, then rerun the four tests.
- **Redis says simulation:** that is expected. This project has no Redis service configured.
- **Kali:** verify install, check, test, page, editor command, and browser behavior on the actual
  class image before teaching. Development validation is not a substitute for Kali rehearsal.

The same fixed server remains loopback-only. Do not test any other host, deploy, tunnel, or expose
the vulnerable app to a network.
