---
title: 'Fix Git Push Rejected (Non-Fast-Forward) Without Losing Commits'
date: '2026-12-30'
lang: 'en'
category: 'troubleshooting'
tags: ['git', 'github', 'non-fast-forward', 'rebase', 'merge']
summary: 'Diagnose a rejected Git push, compare local and remote commits, integrate safely with merge or rebase, and avoid overwriting teammates’ work.'
draft: false
---

You finished a change, committed it, and ran `git push`. Instead of updating the branch, Git reports `[rejected] ... (non-fast-forward)` followed by `error: failed to push some refs`. The tempting solution is `git push --force`. On a shared branch that can erase someone else's work from the branch tip. Most non-fast-forward errors can be resolved without any forced update.

This guide explains how to inspect divergence before editing history, choose between a normal merge and a carefully scoped rebase, recover from conflicts, and verify that the remote includes both contributions. It covers Git CLI workflows on Windows, macOS, and Linux; the illustrated commands use Git 2.x and a branch named `main`. Substitute your actual branch name. The walkthrough is designed for a normal branch with a shared commit ancestor. A branch with unrelated histories, a protected-branch policy failure, or an authentication error needs a different diagnosis.

## 1. Recognize the rejection and understand the safety check

A representative push failure looks like this (illustrative wording, not a copied log from your repository):

```text
! [rejected]        main -> main (non-fast-forward)
error: failed to push some refs to 'origin'
hint: Updates were rejected because the tip of your current branch is behind
hint: its remote counterpart.
```

Some Git versions instead mention `fetch first`, or say a remote contains work not present locally. The common point is that your proposed update cannot advance the remote branch pointer without discarding commits reachable from its current tip. Git refuses that update by default. It is not asking you to delete your local commit.

Imagine both developers began at commit `A`. You made local commit `L`; another person pushed remote commit `R`. Neither `L` nor `R` contains the other, so the histories diverge:

```text
      L  (your local main)
     /
A ---
     \
      R  (origin/main)
```

A normal push cannot replace `R` with `L`. To keep both, create a history that includes both contributions: either a merge commit with two parents or a rebase that replays your local changes after `R`. See the [official Git push documentation](https://git-scm.com/docs/git-push) and [GitHub's non-fast-forward troubleshooting guide](https://docs.github.com/en/get-started/using-git/dealing-with-non-fast-forward-errors).

## 2. Collect evidence without changing your work

Use these commands from the repository root. First check for uncommitted changes, which may complicate a merge or rebase:

```bash
git status --short --branch
git branch --show-current
git remote -v
git branch -vv
```

Confirm that `origin` is the intended remote and that the current branch is the branch you meant to publish. Do not paste private remote URLs containing credentials into a public issue. If your branch is `feature/login`, use that branch instead of `main` in every command below.

Next, fetch remote references without merging them into your current working branch:

```bash
git fetch origin
git status --short --branch
git log --oneline --decorate --graph --max-count=20 HEAD origin/main
```

To list commits unique to each side:

```bash
git log --oneline origin/main..HEAD
git log --oneline HEAD..origin/main
```

The first command lists commits reachable locally but not from the fetched remote branch; the second lists remote commits absent locally. The order of those two ranges matters. For a compact ahead/behind count, use:

```bash
git rev-list --left-right --count HEAD...origin/main
```

Here the left count is commits exclusive to `HEAD` and the right count is commits exclusive to `origin/main`. These are commit counts, not a measure of code correctness. A fetch does not promise that the remote will remain unchanged after it completes: someone can push again before you finish integrating.

If `origin/main` does not exist, inspect `git branch -r` and `git remote show origin`; perhaps the default branch is `master`, the upstream tracks a fork, or a branch was deleted. A rejected push to a different remote/branch needs its actual refnames, not a guessed `origin/main`.

## 3. Protect uncommitted work and preserve a recovery pointer

Before combining histories, commit your intended work or stash it. On an untrusted or unfamiliar repository, inspect `git status` and avoid blindly staging secret files. If you need to preserve currently tracked or untracked working files, `git stash push -u -m "before non-fast-forward repair"` can save them, but ignored files are not included. Confirm the stash exists using `git stash list`; record its identity. Reapply only when the integration completes, and resolve any resulting conflicts. For valuable work, an external backup is still wise.

For committed work, create a local rescue branch at the current tip:

```bash
git branch rescue/before-non-fast-forward
```

This command creates a pointer without switching branches, and does not push anything. Use a unique backup branch name if the suggested name already exists. A rescue pointer is particularly helpful before a rebase because rebasing creates new commit IDs. You can inspect the old work later using `git log rescue/before-non-fast-forward`.

Do not use `git reset --hard` or `git clean -fd` as generic remedies. Both can destroy local work. Likewise, do not use `git push --force` to make the immediate error disappear.

## 4. Choose the safest integration strategy

| Current situation | Recommended action | Why |
| --- | --- | --- |
| Only the remote advanced; your branch has no exclusive commits | `git merge --ff-only origin/main` | Advances the local pointer without a merge commit. |
| Local and remote both have unique commits; branch history is shared | `git merge origin/main` | Preserves original commits and their IDs. |
| Only your own unpublished local commits need to move after remote changes | `git rebase origin/main` | Produces a linear history while rewriting those local commits. |
| Your already-published branch was rewritten | Stop and coordinate | Another person's work or references may depend on old commits. |
| Protected-branch, permission, or required-check rejection | Follow repository policy | History integration does not bypass permissions. |

The explicit commands avoid depending on configured `pull.rebase`, `pull.ff`, or branch upstream settings. `git pull` is essentially a fetch followed by an integration step; `git pull --ff-only` refuses divergence, and `git pull --rebase` has different implications from a merge. The [Git pull manual](https://git-scm.com/docs/git-pull) documents the available policies.

### Option A: Merge divergent histories without rewriting local commits

Make sure the worktree is clean, the fetched remote reference is correct, and you are on the intended branch. Then run:

```bash
git merge origin/main
```

If both sides have exclusive commits and no conflicts, Git normally creates a merge commit joining both histories. If your branch is only behind, Git may fast-forward instead. A merge preserves the identity of your existing local commits and the remote commits. It is therefore the conservative default for a branch whose published history must not be rewritten.

If an editor opens for the merge message, review the message and finish normally. If Git reports conflicts, do not push a half-resolved tree. Follow section 6. After a successful merge, check the final graph and push:

```bash
git log --oneline --graph --decorate --max-count=12
git push origin main
```

If another developer pushes between your fetch and push, you may see the same rejection again. Fetch again, inspect the new commits and repeat the integration; never assume the earlier fetched reference is still current.

### Option B: Rebase only your unpublished changes

A rebase is useful when you own the local commits and your team prefers linear history. Rebase changes the commit IDs of replayed commits, even when file content is identical. Avoid rebasing commits teammates already fetched or based work on.

```bash
git rebase origin/main
```

Git finds your local commits not present upstream, then attempts to replay their changes after the fetched remote tip. When it completes, your local branch normally contains `R` followed by replayed `L'`. Review the result and push without force:

```bash
git log --oneline --graph --decorate --max-count=12
git push origin main
```

For a feature branch, substitute that branch in `git push origin feature/login`. If you need to move a branch's already-published commits, stop and coordinate with its owners rather than treating `--force-with-lease` as automatically safe. The [Git rebase manual](https://git-scm.com/docs/git-rebase) documents the replay and abort behavior.

## 5. Walk through an isolated example

Consider a local repository whose `main` tip is `A`. A remote collaborator creates `R` by adding `docs/remote-note.md`. You independently create `L` by adding `docs/local-note.md`. After `git fetch origin`, both paths exist only on their respective tips. This is the conflict-free case: a merge produces a new merge commit `M` with parents `L` and `R`; a rebase produces a new local commit `L'` whose parent is `R`.

The two histories differ, but both should contain the content of both added files. To check ancestry after merge or rebase:

```bash
git merge-base --is-ancestor origin/main HEAD
```

Exit code `0` means the fetched `origin/main` tip is an ancestor of your current `HEAD`; a nonzero status means it is not. After a successful push and fresh fetch, verify the remote has your integrated tip:

```bash
git fetch origin
git rev-parse HEAD
git rev-parse origin/main
```

For a push to `main`, the IDs should match if no other writer has updated the remote since your push. If they do not match, inspect the new graph before taking further action. The above demonstrates a proposed expected condition, not a guarantee on a busy remote.

## 6. Resolve conflicts, abort safely, or recover

A conflict happens when Git cannot automatically combine edits. During a merge, inspect:

```bash
git status
git diff --name-only --diff-filter=U
```

Open the listed files and resolve each conflict according to the intended application behavior. Conflict marker blocks contain alternatives separated by `=======`; choosing one side blindly can silently discard required behavior. After reviewing the final content and running relevant tests:

```bash
git add path/to/resolved-file
git commit
```

The final `git commit` concludes the merge when Git has not already made its merge commit. If you cannot resolve the conflict and want to restore the pre-merge state:

```bash
git merge --abort
```

During rebase, the corresponding sequence differs:

```bash
git status
git diff --name-only --diff-filter=U
# Edit and verify the conflicting files.
git add path/to/resolved-file
git rebase --continue
```

Repeat for each paused commit. To abandon the rebase and return to its earlier branch tip:

```bash
git rebase --abort
```

These abort commands are meant for an active merge/rebase. They may not restore unrelated changes made after the operation began, so preserve your work separately first. If you accidentally rebased and need the old commit IDs, inspect `git reflog` and the rescue branch. Recover by creating a new branch from a verified old SHA rather than immediately resetting the current working tree.

## 7. Diagnose similar errors that need different fixes

**Push rejected even though your local branch is ahead.** Your `origin/main` tracking ref may be stale. Run `git fetch origin`, compare the unique commits again, and confirm the push target in `git remote -v`. `git status` reports divergence relative to the last fetch, not a guaranteed live server view.

**`fatal: Need to specify how to reconcile divergent branches`.** This is often a `git pull` policy issue rather than a push issue. Pick the intended operation explicitly: merge with `git fetch origin` then `git merge origin/main`, or rebase with `git fetch origin` then `git rebase origin/main`. Avoid setting a global integration policy just to fix one repository without understanding its effects.

**`fatal: refusing to merge unrelated histories`.** The branches have no shared ancestor, perhaps because two repositories were initialized independently. Do not blindly add `--allow-unrelated-histories`. Verify that the remote is correct, inspect both histories, and decide whether a deliberate repository migration or new clone is safer.

**`rejected (fetch first)` after your own amend or rebase.** If you rewrote commits already pushed, the remote may point to the previous history. A normal integration is not always what you want; coordinate before any history rewrite. The `--force-with-lease` option checks an expected remote ref, but it can still disrupt collaborators and is not a substitute for branch protection and team agreement.

**`remote: error: GH006` or a ruleset error.** A protected branch may require a PR, checks or signed commits. Fix the reported policy violation. Rebase, merge and push are not permission bypasses.

**`Permission denied (publickey)` or HTTP 403.** That is an authentication or authorization problem. Check credentials and repository access; rewriting history will not help.

**`non-fast-forward` on a tag or branch with an unexpected name.** Explicit refspecs and tags follow their own update rules. Check the actual refs and the command you ran instead of assuming the problem involves `main`.

## 8. Prevention and team-safe habits

Fetch before starting a large change and again before pushing. Prefer isolated feature branches and pull requests for review. Configure required CI and branch protection on shared branches, and agree on merge versus rebase policy in your team. Never paste credentials into diagnostic output. A clean working tree, a recorded local recovery branch and a reviewed commit graph make recovery far easier.

After resolving any divergence, verify three separate things: your change still exists in the integrated files, the remote contains both contributors' commits or equivalent rebased changes, and project tests still pass. A successful `git push` proves the remote accepted a ref update; it does not prove application correctness. If an integration causes a regression, revert the problematic integration or new commit through the team's usual review process rather than rewriting published history.

## Official references and related guides

- [Git documentation: push](https://git-scm.com/docs/git-push) — non-fast-forward update rules and force-related risks.
- [Git documentation: pull](https://git-scm.com/docs/git-pull) — fetching and integration strategies.
- [Git documentation: rebase](https://git-scm.com/docs/git-rebase) — replaying commits, conflicts and abort.
- [GitHub Docs: Dealing with non-fast-forward errors](https://docs.github.com/en/get-started/using-git/dealing-with-non-fast-forward-errors) — GitHub-specific explanation.

See the [Hub da Web troubleshooting collection](/en/troubleshooting/) for other developer-environment problems, or explore [Git-related development guides](/en/tutorials/).
