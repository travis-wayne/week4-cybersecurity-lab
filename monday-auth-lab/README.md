# Meridian Desk SSO Playground

This is the Week 4 Monday authentication lab. It provides two intentional vulnerabilities:
a weak JWT signing secret and a client-controlled SSO role.

## Run

```powershell
pnpm install
pnpm start
```

The lab listens on `http://localhost:3001`.

## Accounts

- Demo learner: `learner` / `learner`
- Create a learner account from the **Create an account** link on the sign-in page.
- Sign out from the top-right of any signed-in page.

New accounts are stored locally in `data/users.json`; passwords are salted and hashed.
That file is ignored by Git. The demo accounts and local account data are for this classroom
playground only, not production authentication.

## Reset

Run this with the server running. It removes registered accounts, clears activity, invalidates
existing sessions, and recreates the demo learner and admin accounts.

```powershell
pnpm reset
```

## Class guides

- [Instructor guide](./docs/INSTRUCTOR_GUIDE.md)
- [Student guide](./docs/STUDENT_GUIDE.md)

## Learner walkthrough

1. Open `http://localhost:3001` and sign in with the demo learner or create an account.
2. Use **My Session** to inspect the `md_session` JWT claims.
3. Open **Lab Console** for the step-by-step exploitation guide and evidence summary.
4. First request the restricted case with a normal learner session and note the denial. Then
   replay or forge the token and call:

   ```text
   GET http://localhost:3001/api/admin/case
   ```

5. Test the SSO validation route without a password:

   ```powershell
   curl.exe -i -X POST http://localhost:3001/api/sso/validate `
     -H "Content-Type: application/json" `
     -d '{\"email\":\"learner@example.com\",\"isAdmin\":true}'
   ```

6. Use the returned admin token to retrieve the fictional incident case:

   ```powershell
   curl.exe -i -H "Authorization: Bearer PASTE_TOKEN_HERE" http://localhost:3001/api/admin/case
   ```

   Record case ID `IR-204` and evidence marker `LAB-IR-204-ORCHID`. This is the concrete proof
   of impact; the case contains synthetic training data only.

## Optional terminal exercise

The browser SSO exercise remains available for learners without terminal access. For the laptop
track, sign in as the demo learner, copy the `md_session` cookie value, then run:

```powershell
pnpm lab:forge
```

Paste the learner token when prompted. The script verifies it against the lab's intentionally weak
local key, changes the role claim, and retrieves the restricted case only from
`http://127.0.0.1:3001/api/admin/case`. It does not accept a target URL or print the forged token.

The intentional flaw locations are documented in `monday/FLAWS.md`.

## Verify automatically

```powershell
pnpm test
```
