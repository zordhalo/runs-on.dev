# Reviewing

How maintainers review pull requests and answer support issues. Levels and
roles are in [MAINTAINERS.md](../MAINTAINERS.md).

Triage is open to anyone. You don't have to have claimed a name, or hold
any GitHub role, to answer a `dns-stuck` issue or review an open `domains/`
pull request in a comment: the registrant labels, merges and closes from
what you post. A claim only matters for the registry itself.

## Registry pull requests (`domains/<name>.json`)

A green `validate` check means the file is well formed and the author owns
the name. It does not mean the change is safe: a passing PR can take a
working site offline, or change nothing at all. Before approving:

1. **Compare against main.** `git show origin/main:domains/<name>.json`.
   Owners often fix things through `/manage` while their PR waits, so main
   may already match the PR or be ahead of it.
2. **Curl the name.** `curl -sI https://<name>.runs-on.dev`. If it already
   serves the owner's site, ask what the PR is for before merging it.
3. **Check the records do what the owner wants.** The usual traps:
   - Replacing a project-specific Vercel CNAME (`…vercel-dns-0xx.com`) with
     the generic `cname.vercel-dns.com`.
   - A `vc-domain-verify=` TXT on the name itself. It belongs under
     `subdomains._vercel`.
   - Deleting the only record that makes the site work.
4. **Look at the site against [POLICY.md](../POLICY.md).** Impersonation,
   phishing, malware or illegal content: don't merge, flag it to
   abuse@runs-on.dev. Anything else is allowed; taste is not a reason to refuse.

Then decide:

- **Correct and needed:** approve and squash-merge.
- **Already on main, or the site already serves:** close with a link to the
  current file and one sentence on why.
- **Harmful as written:** request changes, saying which record breaks what.
- **Conflicted (DIRTY):** almost always superseded by a `/manage` edit.
  Compare with main first; rebase only if the PR still adds something main lacks.

Never run `scripts/validate-pr.mjs` locally. It makes many GitHub API calls
and burns the token's rate limit; let CI run it.

## `dns-stuck` issues

The health check opens one when a claim has records but the name doesn't
serve. The issue body names the cause it found. To answer one:

1. Re-check: `curl -sI https://<name>.runs-on.dev` and `dig +short <name>.runs-on.dev`.
   If it serves now, close the issue with a thank-you.
2. Otherwise compare the issue's advice with the record on main. If the
   owner changed their record since, the advice may be out of date; post
   what's wrong now, in plain steps.
3. Closing an issue doesn't reopen it; the health check only opens one per
   name. Close when it's fixed or the owner asks.

Deciding to reclaim a dormant name is the registrant's call, not a reviewer's.

## Code pull requests

- `test` must pass. Read the diff, not only the description.
- Paths in [.github/CODEOWNERS](../.github/CODEOWNERS) need the registrant's
  review; don't approve those on your own.
- Prefer the smallest change that fixes the root cause. Ask for a test when
  the change adds a branch or a parser.
