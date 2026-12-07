# Monday Lab Flaws

## 1. Weak JWT signing secret

The Meridian Desk session is signed with the hardcoded value `meridian-week4`. An attacker
who obtains a valid token can decode it, forge a new payload, and sign it with the secret.

Suggested defensive control: use a sufficiently strong secret stored outside source control,
prefer an asymmetric signing key, validate issuer and audience, and keep token lifetimes short.

## 2. Client-controlled SSO role

`POST /api/sso/validate` accepts `role` and `isAdmin` from the request body and grants the
submitted role. A caller can request `isAdmin: true` or `role: "admin"` without a password.

Suggested defensive control: validate a signed SSO assertion or issuer response, derive the
role from trusted server-side directory data, and reject role fields supplied by the client.

## Learning objective

The admin-only route `/api/admin/case` contains a fictional incident report, case ID `IR-204`,
and evidence marker `LAB-IR-204-ORCHID`. Learners should show that a normal session receives
403, then retrieve the marker with the lab-issued or locally forged admin token. The report
contains no real people, credentials, or operational secrets.
