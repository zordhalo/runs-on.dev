# Architecture

## From request to rendered card

1. A browser requests `you.runs-on.dev`.
2. DNS resolves it via the wildcard `*.runs-on.dev` record (see below),
   landing on the same Vercel project as `runs-on.dev` itself.
3. `proxy.js` (Next's middleware) reads the `Host` header, strips the
   `.runs-on.dev` suffix, validates the remaining label with
   `lib/name.js`'s `validateName`, and rewrites the request internally to
   `/sites/<name>`.
4. `app/sites/[name]/page.jsx` reads `domains/<name>.json` from this repo
   via the GitHub Contents API (`lib/registry.js`'s `getRecord`), then
   fetches the owner's public GitHub profile, and renders the card.

If the name fails `validateName` (bad characters, wrong length, punycode),
`proxy.js` returns 404 before any GitHub request happens. If the name is
valid but has no record, `getRecord` returns `null` and the page renders a
claim page instead: the name is available, a claim button, and up to three
"did you mean" suggestions for claimed names within two edits
(`lib/similar-names.js`, read off disk; see
[Reading the whole registry](#reading-the-whole-registry)).

`/sites/*` is also a real Next.js route, so `proxy.js` explicitly 404s any
direct external request to it. The rewrite target must only be reachable
through the internal rewrite, not from the outside on any host.

## The wildcard

One DNS record, `*.runs-on.dev` pointed at the Vercel project, is enough
for every grammar-valid subdomain to resolve with a valid HTTPS certificate
the moment it's requested: Vercel issues wildcard TLS for domains it
manages. That means claiming a name is a git commit against this repo, not
a DNS write: nothing has to be provisioned in DNS at all for the default
profile-card behavior. This single record, set up once outside this repo's
automation, is what the whole "no DNS to configure" claim in the README
rests on.

When a record does carry a `CNAME`, `A`, or `TXT` entry, `scripts/sync-dns.mjs`
creates an exact-name DNS record for that one subdomain. Vercel's resolver
prefers an exact match over the wildcard, so that specific name now routes
to the owner's own hosting instead of the app, while every other name keeps
falling through to the wildcard and the profile card. See
[docs/records.md](./records.md#how-a-record-reaches-dns) for the sync
mechanics.

## The three write paths into `domains/`

There are exactly three ways a `domains/<name>.json` file gets created or
changed. All three end in a commit to this repository, because the file is
the registry; they differ in what they check first.

- **Claiming a new name** goes through `POST /api/claim`
  (`app/api/claim/route.js`), which checks a live GitHub session,
  eligibility (`lib/eligibility.js`), the reserved-name lists
  (`lib/blocklist.js`), and the per-account claim limit (`lib/claim.js`'s
  `evaluateClaim`, backed by the `owners/<login>.json` index in
  `lib/owners.js`) before writing with `lib/registry.js`'s `putRecord`.
- **Changing an existing record from the site or an agent** goes through
  `lib/record-edit.js`'s `editRecord`, which reads the record with its blob
  `sha`, applies `lib/edit.js`'s `validateEdit`, and writes with
  `putRecordUpdate`. Two front doors call it: `POST /api/records`
  (`app/api/records/route.js`, the session cookie, what `/manage` posts to)
  and the MCP server's `update_records` tool (a `manage`-scoped bearer token;
  see [mcp.md](mcp.md)). Only who `login` is differs between them.
- **Changing or removing a record by pull request**, which is also a
  first-class way to claim a new name, is validated by `lib/pr.js`'s
  `validateChangeset` in
  [`.github/workflows/validate.yml`](../.github/workflows/validate.yml).
  That workflow checks out the PR's *base* branch before running the
  validator, so a PR cannot rewrite `lib/pr.js` to approve itself. The
  same consequence is worth knowing when you change a validation rule: an
  open PR only picks the new rule up on its next push, because a re-run
  replays the original event payload and with it the original `base.sha`.

The second and third paths reach the same files with the same consequences,
so they must not enforce different rules: whichever front door checks less
is the only one anyone would use. Both call `validateEdit`, which is the
single definition of what an edit may do — only the recorded owner may
change a record, and `owner`, `claimedAt`, and `name` are immutable once
set. A pull request that *creates* a record instead runs `validateNewClaim`,
which re-applies the same gates `evaluateClaim` applies on the site.

### Rationing the site's write path

`POST /api/records` is the one write path a signed-in visitor can call in a
loop, and every call spends `REGISTRY_TOKEN` quota — the same pool claiming
draws on — while every successful one is a commit, a `sync-dns` run, and a
DNS API write. Two limits apply, in `app/api/records/route.js`:

- A save that would produce a file identical to the one already committed
  returns without writing (`lib/edit.js`'s `isUnchanged`). This is the
  deterministic half: a no-op has nothing to commit, so it cannot be
  evaded by spreading requests around.
- A per-account window (`lib/throttle.js`) caps the rest at 12 writes per
  10 minutes, checked *ahead of the registry read* rather than just the
  write, because reads spend the same quota.

The window is held in memory. Instances are not shared, so a caller
spreading requests across cold starts gets a fresh allowance: it is not an
authorization boundary and is not the only thing guarding anything. What it
reliably stops is one client looping against one warm instance, which is
what a stuck retry or a leaned-on button actually looks like. Ownership
checks, schema validation, and the `sha` compare-and-swap are the durable
protections.

### Why `putRecord` and `putRecordUpdate` treat `sha` oppositely

Both write through the GitHub contents API, and the difference between them
is one field. `putRecord` omits `sha`, so GitHub refuses a write over a path
that already exists — that refusal is what makes claiming safe against two
people racing for the same name. `putRecordUpdate` must send the `sha` it
read, so GitHub refuses a write over a file that has changed since — which
is what stops a stale editor tab clobbering an edit made somewhere else.
Same field, inverted guarantee, and getting it backwards in either direction
is silent data loss rather than a visible error.

## Reading the whole registry

Reading one record goes through the GitHub contents API (`getRecord`), so it
is never more than a few seconds stale. Anything that needs **every** name
must not list `domains/` through that API: the contents API returns at most
1,000 entries for a directory, with no paging, and says nothing when it
truncates. With more than 1,000 claims, a listing like that quietly covers
only the names sorting first (up to about `florinlab` at 3,352 claims).

Read the directory off disk instead:

| Reader | Used by | Freshness |
|---|---|---|
| `readRegistry()` (`lib/registry-files.js`) | home page claim map, `/stats`, banner and card serials | last deploy |
| `claimedNames()` (`lib/similar-names.js`) | claim page suggestions | last deploy |
| `countOwnedNames()` (`lib/pr.js`), via `scripts/validate-pr.mjs` | one-name check on pull requests | base branch tip (the validate job checks it out) |

A dynamically rendered page that reads `domains/` at run time must list it in
`outputFileTracingIncludes` in `next.config.mjs`, or the files never reach the
function and the read comes up empty in production.

"Last deploy" is a real limit: `deploy.yml` ignores pushes that only touch
`domains/**`, so the deployed copy is refreshed by the daily 04:00 UTC deploy
or by any code push. That is fine for counts, maps and suggestions. Where a
same-minute answer matters (whether a name is taken, who owns it), read the
single record through the API, or use the owners index, which `sync-owners`
rebuilds after every merge. If a future feature needs a complete *and* fresh
name list, the Git Trees API (`/git/trees/main:domains`) returns up to about
100,000 entries in one call and flags truncation.

History: until December 2026 two places listed `domains/` through the
contents API. The pull-request one-name check (fixed in #547) undercounted
any account whose earlier name sorted past the cutoff, and the claim page
suggestions (fixed in #552) never suggested those names. The web claim flow
was never affected, since it counts from the owners index. A replay of the
full `domains/` history found no contributor had ever held two names at
once, so the gap was never used.

## Why `CARD_TOKEN` is separate from `REGISTRY_TOKEN`

`REGISTRY_TOKEN` has `contents:write` on this repo and is what `/api/claim`
and `/api/check` use to read and write records. It's the token the whole
claim flow's rate-limit budget depends on. But `*.runs-on.dev` is a
wildcard: every grammar-valid hostname resolves and triggers a GitHub read
in `app/sites/[name]/page.jsx`, on every request, from anyone. An anonymous
curl loop over a few thousand candidate names would burn through
`REGISTRY_TOKEN`'s quota just rendering cards, and push real claims into
the `503 busy` path (`lib/registry.js` treats `403`/`429` from GitHub as
`ratelimited`, and `app/claim-form.jsx` retries those with backoff, but
only up to a point).

`CARD_TOKEN` is a separate, read-only token used only for profile-card
renders (`app/sites/[name]/page.jsx` and, indirectly, every
`<name>.runs-on.dev` request). It falls back to `REGISTRY_TOKEN` if unset,
but setting it means the two workloads draw from different rate-limit
budgets, so enumerating hostnames can't starve the claim flow.

## Search engine indexing for runs-on.dev itself

`public/` serves two IndexNow key files at the site root. Each key
authorises URL pushes that name it in `keyLocation`, and keeping both is
harmless:

- `76bf0a05ac9af75b9a30530deb0f4944.txt` (#352), the original key, served so
  Bing accepts URL pushes that name it.
- `f4bc57ce102c4a3ad71ff6f04652c897.txt` (#550), for the AEO Toolkit's daily
  auto-submit (project "Runs On"). Without it, the toolkit ran every day and
  submitted nothing, because IndexNow rejects a push whose key file 404s.

A key file must contain exactly its own key, with nothing else. Renaming or
deleting either one silently stops the submissions that use it, so check the
AEO Toolkit indexing page before removing one.

## Static site hosting: deploy tokens and the Blob store

`/manage`'s "Deploy token" panel and `POST /api/sites/deploy`
(`app/api/sites/deploy/route.js`) let an owner publish a static site to
their name without a browser, using a signed bearer token instead of a
session cookie. Three pieces have to be configured together for this to
work at all, and as of this writing none of them are covered by
`.env.example`'s comments beyond naming the variable:

- **`SITE_TOKEN_SECRET`** signs the deploy token itself. `POST /api/tokens`
  (`app/api/tokens/route.js`) answers `503 not_configured` if it's unset —
  this is a stateless HMAC secret, not a credential issued by anything
  external, so it can be generated locally (`openssl rand -hex 32`) and
  set directly.
- **Blob storage**, checked by `lib/store.js`'s `storeConfigured()`, is
  where the uploaded files actually live (`putDeployment`, `deletePrefixes`
  in the same file). `@vercel/blob`'s `put`/`list`/`del` accept two
  unrelated auth shapes, and `storeConfigured()` must recognize both:
  - a legacy static `BLOB_READ_WRITE_TOKEN`, which a **public** Blob store
    still gets when connected to the project, or
  - the newer OIDC shape, which needs only `BLOB_STORE_ID` in the
    project's env — `@vercel/blob` resolves the actual credential itself
    from the `VERCEL_OIDC_TOKEN` Vercel injects into every invocation, no
    static secret involved. A store connected this way sets `BLOB_STORE_ID`
    and `BLOB_WEBHOOK_PUBLIC_KEY` but never `BLOB_READ_WRITE_TOKEN`, so a
    `storeConfigured()` that only checked the legacy variable read a fully
    working store as unconfigured and 503'd every deploy
    (`storage_not_configured`) — the bug fixed in `73c4c89`.
- **The store's access level is public-or-private, fixed at creation, and
  there is no CLI or dashboard action to change it afterward** (the
  Vercel CLI's `blob create-store` takes `--access`; there is no
  corresponding `update-store`). `putDeployment` uploads with
  `{ access: 'public' }`, because a hosted site has to be reachable
  without auth — a **private** store rejects that call outright with
  `Vercel Blob: Cannot use public access on a private store`, which
  `putDeployment` previously discarded via `Promise.allSettled` before
  reporting a bare `storage_error`, with nothing in runtime logs to say
  why (`330da89` added the `console.error` that surfaces the real reason).
  If a deploy 503s with `storage_error` after `storeConfigured()` passes,
  check the store's access level first — recreating it as public (it's
  fine to delete-and-recreate an empty store; deployed files only start
  landing in it once a deploy has succeeded) is the fix, not a code change.

None of this touches DNS or the record itself — `applyDeployment`
(`lib/sites.js`) writes to a separate `sites/<name>.json` history
(`active` deployment id, pruned to the last five), independent of
`domains/<name>.json`. A working deploy through this whole chain still
does not make `<name>.runs-on.dev` serve the uploaded files:
`app/sites/[name]/page.jsx` (the handler `proxy.js` rewrites every
wildcard hostname to) only ever reads `domains/<name>.json` and renders a
redirect, custom-domain notice, or profile card from it — nothing in the
request path calls `getSite` or reads from Blob storage. The deploy
endpoints (`deploy`, `deployments`, `rollback`) are fully functional and
`getSite`/`applyDeployment` correctly track what's "active," but there is
currently no code path that serves it to a visitor. The runbook text
embedded in `/manage`'s "hand this to your AI agent" prompt already warns
that a URL still showing a profile card after a successful deploy doesn't
mean the deploy failed — the more complete statement is that today it
never means anything else, for any name, until the render path grows a
branch that checks `getSite` before falling through to the existing
record-based dispatch.
