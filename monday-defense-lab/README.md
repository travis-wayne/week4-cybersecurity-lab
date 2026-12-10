# Monday Authentication Defense Lab

**Local teaching simulation only.** The original Monday attack routes remain intentionally
vulnerable. This defense lesson calls a separate target and does not change `/api/sso/validate`
or `/admin`.

## Start

From the repository root, start the shared loopback-only server:

```bash
corepack pnpm start
```

Open `http://127.0.0.1:3001/monday-defense`. The page links to the editable target:

```text
monday-defense-lab/patch-target/auth-handler.js
```

## Patch and retest

1. Replace the weak signing key in both `issueSession` and `verifySession` with the server-side
   `signingKey` argument. Keep the allowed algorithm, issuer, and audience explicit.
2. In `issueSession`, reject client-provided `role` and `isAdmin`. Verify the local signed
   assertion with `idpKey`, check its issuer and audience, require the submitted email to match
   its subject, and derive the role from `roleForSubject`.
3. Use **Run four browser checks** on the page. A valid learner stays a user; a role escalation,
   identity mismatch, and altered assertion are rejected.
4. Optionally run the page’s DevTools Console request to see a client-supplied admin claim rejected.
   The snippet prints only status/role/token-presence metadata, not the token.
5. Run the signature regression test:

   ```bash
   node --test monday-defense-lab/test/monday-defense.test.js
   ```

6. After implementing the code fix, set `PATCH_STATUS` to `'patched'`, save, restart the server,
   and repeat the checks. The status label alone does not pass the behavior tests.

The route creates a fresh 32-byte signing key for this local process; restarting invalidates its
session tokens. A fixed learner-only assertion represents a trusted issuer for the classroom
exercise. It is not a real identity provider. Production deployments should use a secret manager
or key service and validate assertions according to the real IdP’s signing, issuer, audience,
expiry, and rotation requirements.

The original Monday lab and its tests remain available for the attack/defense comparison. Keep all
activity on localhost and use only the fictional identities and case data in the repository.
