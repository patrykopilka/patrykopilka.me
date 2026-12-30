# Deployment and rollback

## Existing hosting

- **Production:** [patrykopilka.me](https://patrykopilka.me)
- **Web host:** Cloudflare Pages project `patrykopilka-me`, connected to this GitHub repository.
- **Production branch:** `main`; branch/PR builds receive Pages previews through the existing integration.
- **Cloudflare Pages** runs `npm install` and `npm run build` in `apps/web` and publishes `dist/`. Declare build dependencies in `apps/web/package.json` because this install skips root-only dependencies.
- **Node.js** is pinned in [apps/web/.node-version](../apps/web/.node-version) for CI. The Pages project sets `NODE_VERSION` separately for Preview and Production, which overrides the file. When upgrading Node, match the Preview setting to the file, verify a branch build, then set Production to the same version before merging.
- **Local and CI builds** run `npm run build:web` from the repository root and produce the same `apps/web/dist/` directory.

The GitHub `ci` workflow validates the code. Cloudflare Pages deploys the site. Check the build and root directory settings in the existing Pages dashboard before changing hosting. An ordinary release reuses the same project and DNS settings.

## Release a web change

1. Work on a branch, run the [validation checks](validation.md), and open a PR.
2. Check `build-web` and `Cloudflare Pages` for the exact PR commit. Review the Pages preview linked by the Cloudflare check/comment.
3. Record the current production commit and known-good Pages deployment before release.
4. After review and approval, merge to `main`. This triggers production publishing through the existing integration, including for documentation-only merges unless hosting build filters say otherwise.
5. Verify the checks for the merged commit, then smoke-test the live domain, navigation, Journal, motion controls, assets, and license notice. Do not rely only on a green build.

The private-article integration needs the approved production-only read credential described in [private article publishing](private-articles.md). Do not merge its first release before verifying that configuration. Public PR previews intentionally omit private manuscripts; review the full article locally or in an owner-private review site.

## Roll back

Choose the previous **verified production deployment**, not an arbitrary old commit.

**Restore service:** in the existing Cloudflare Pages project, open the known-good production deployment and use its rollback control. Confirm the selected deployment and any warning before applying it, then verify the live domain. See [Cloudflare's rollback guide](https://developers.cloudflare.com/pages/configuration/rollbacks/).

**Repair the source:** a dashboard rollback does not revert Git. A subsequent `main` build can reintroduce the problem, so prepare a revert PR as well:

```bash
git switch main
git pull --ff-only
git switch -c revert/site-release
git revert <release-commit-sha>
# Run the README checks, then push the branch and open a PR.
```

Use a clean working tree and replace the placeholder with the confirmed release commit. The command above is for a single-parent or squash commit. A true merge commit requires an explicitly selected mainline, usually `git revert -m 1 <merge-commit-sha>`; inspect its parents first. Resolve conflicts without discarding later work. Review and merge the revert, then verify the resulting production deployment.

Do not force-push `main` or reset away unrelated changes. Test a revert in a disposable local worktree if uncertain. A local revert rehearsal verifies Git recovery only, not Cloudflare's dashboard rollback or live service recovery.
