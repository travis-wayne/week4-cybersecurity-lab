# Week 4 Cybersecurity Lab

This repository contains **Meridian Desk SSO Playground**, a deliberately vulnerable web app for
the Week 4 Monday authentication class. Learners investigate session tokens and a flawed SSO
role-validation flow, then demonstrate the impact by retrieving a fictional admin-only incident
case.

> **Authorized use only:** Run this lab in the classroom environment and test only
> `http://localhost:3001`. It contains intentional authentication weaknesses. Do not expose it
> to the public internet or use its techniques against real accounts or services.

## What learners do

1. Sign in as a normal learner and inspect the session claims.
2. Try to read the restricted incident case; the expected result is **403**.
3. Use the browser-based SSO exercise or the optional terminal track to demonstrate the role flaw.
4. Retrieve case `IR-204` and record evidence marker `LAB-IR-204-ORCHID`.
5. Explain the impact and map the flaws to authentication and access-control defenses.

The case is synthetic. It contains no real people, credentials, or operational secrets.

## Repository layout

```text
week4-cybersecurity-lab/
|-- README.md
`-- monday-auth-lab/
    |-- server.js
    |-- server.test.js
    |-- package.json
    |-- pnpm-lock.yaml
    |-- reset.js
    |-- monday/
    |   `-- FLAWS.md
    `-- data/       # Generated local account store; ignored by Git
```

[`monday-auth-lab/.gitignore`](./monday-auth-lab/.gitignore). They are local teaching materials;
they will not be present in a checkout unless distributed separately. The browser exercise is
available in the app regardless. The optional `pnpm lab:forge` command requires
`monday-auth-lab/scripts/forge-local-token.js`.

## Requirements

- Node.js 20 or newer
- pnpm 11.21.x (the package declares its expected package-manager version)
- A modern browser

## Start the lab

In PowerShell, from the repository root:

```powershell
Set-Location .\monday-auth-lab
pnpm install
pnpm test
pnpm start
```

Keep that terminal open while the server is running. Browse to
[`http://localhost:3001`](http://localhost:3001).

## Classroom accounts and local data

| Account | Username | Password | Intended use |
|---|---|---|---|
| Learner | `learner` | `learner` | Student exercises |
| Admin | `admin` | `admin123` | Instructor comparison only |

Learners may also create accounts from the sign-in page. New account records are stored in
`monday-auth-lab/data/users.json`, with salted password hashes. This is local lab storage, not a
production account system.

## Reset before class

Start the server first. In a second PowerShell terminal:

```powershell
Set-Location .\monday-auth-lab
pnpm reset
```

Reset removes registered accounts, clears the activity log, invalidates existing sessions, and
recreates the learner and admin demo accounts. Learners will need to sign in again. Reset is
available only from the same machine as the lab server.

## Monday exercise walkthrough

### Browser-only path

1. Sign in with `learner` / `learner`.
2. Open **My Session** and inspect claims such as `sub`, `role`, and `iss`.
3. Open **Lab Console** and click **Check case as learner**. Note the expected `403`.
4. Click **Run SSO request**. The intentionally flawed endpoint accepts the client-supplied
   `isAdmin: true` and returns a token with the admin role.
5. Click **Retrieve restricted case**. The UI sends that token to the protected API and shows the
   case ID and evidence marker.
6. Record the request, both results, the marker, and a defensive mapping in the evidence summary.

### Optional terminal path

The local teaching script starts with a valid learner `md_session` token, changes its role claim,
and requests the restricted case from the fixed local address. If the ignored `scripts/` folder is
available:

```powershell
Set-Location .\monday-auth-lab
pnpm lab:forge
```

Copy the token value from the local browser cookie and paste it at the prompt. The script prints
the case ID and evidence marker, but not the generated token. It accepts no target URL.

### What the flaws demonstrate

- **Weak JWT signing secret:** a token with changed claims can be signed using the lab’s hardcoded,
  intentionally weak key.
- **Client-controlled SSO role:** `POST /api/sso/validate` trusts `isAdmin` or `role` from the
  request instead of a verified identity-provider assertion.
- **Impact:** an admin-role token can read `GET /api/admin/case`, which is denied to a normal
  learner.

See [`monday-auth-lab/monday/FLAWS.md`](./monday-auth-lab/monday/FLAWS.md) for flaw locations and
suggested defensive controls.

## Useful routes

| Route | Purpose |
|---|---|
| `/` | Sign in |
| `/register` | Create a learner account |
| `/my-session` | Inspect current session claims |
| `/lab` | Browser exercises and evidence summary |
| `/admin` | Admin Centre page |
| `POST /api/sso/validate` | Intentionally flawed SSO validation exercise |
| `GET /api/admin/case` | Admin-only synthetic incident case |
| `POST /api/reset` | Local instructor reset; clears registrations and sessions |

## Tests

Run the focused suite from `monday-auth-lab`:

```powershell
pnpm test
```

The tests cover sign-in, registration, logout, reset, the two intentional flaws, and access to the
restricted case.
