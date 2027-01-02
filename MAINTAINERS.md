# Maintainers

runs-on.dev is run by volunteers alongside its registrant, Advance Labs.
This page says who can do what, how to take on more, and how to step back.

## Current maintainers

- @zordhalo (Lucas Krawczak, Advance Labs): registrant. Holds the secrets,
  the DNS zone and the final say on [POLICY.md](./POLICY.md).

## Levels

Each level is earned by doing the one below it well.

1. **Triager.** Answers `dns-stuck` issues, reviews open PRs in comments,
   nudges contributors on stalled PRs and points out duplicates. No GitHub
   role needed: anyone can comment, and the registrant labels and closes.
   Claiming a name is not a requirement to start triaging.
2. **Registry reviewer.** Approves and merges `domains/` pull requests using
   [docs/reviewing.md](./docs/reviewing.md). GitHub role: Write.
3. **Code maintainer.** Also reviews changes to `app/`, `lib/` and
   `scripts/`, except the paths in [.github/CODEOWNERS](./.github/CODEOWNERS),
   which stay with the registrant.

## What stays with the registrant

- Every secret: the Vercel, registry and deploy tokens and the deploy key.
  Maintainers never receive them.
- The DNS zone itself.
- POLICY.md, abuse takedowns and reclaiming names. Advance Labs answers for
  what every subdomain serves, so these decisions are its own. Maintainers
  who see abuse flag it to abuse@runs-on.dev or on the issue; they don't
  remove names themselves.

## Moving up

Start by triaging: answer a few `dns-stuck` issues or review an open PR in
a comment. After about 30 days of steady triage, with review calls that
match the checklist, the registrant offers Write access as a registry
reviewer. (runs-on.dev is a personal repository, so GitHub offers no role
between read and write.) Nobody is expected to ask; we'll ask you.

## Time

A few hours a week is plenty. There is no on-call. If you're busy for a
month, say so on any issue and pick back up when you can.

## Stepping down

Say so in an issue or by email and your role is removed, no questions asked.
Roles unused for six months are removed quietly and returned on request.
