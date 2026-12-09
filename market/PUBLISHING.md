# Publishing runbook

## Done

- GitHub repository: <https://github.com/Usenameisvery/dsh-permanent-session-delete>
  — public, `dsh-plugin` topic, files at the root.
- First release commit: `36c874d9ff9c280643ed797c4fb2d654786f6a8e`
  (the market index pins this commit).
- GitHub Pages serves the custom plugin index:
  <https://usenameisvery.github.io/dsh-permanent-session-delete/market/index.json>
  — validated with `@deepseek-ai/dsh-plugin-market-index`; the icon resolves to
  `…/market/icons/icon.svg`.
- The git install spec was verified in a clean DSH home:
  `dsh plugin --profile gittest add "git+https://github.com/Usenameisvery/dsh-permanent-session-delete.git#36c874d9…"`
  installed `dsh-permanent-session-delete@1.0.0`.

## Using the custom index (available now)

In DSH enable **Custom plugin indexes** (experimental) once, then:
**Plugins → Discover → Add index source** and paste the `index.json` URL above.
The card installs the pinned commit.

## awesome-dsh-plugin listing (dshmarket.com)

One PR, one file, at most 3 entries. The repository must be **at least 1 day
old** for CI: this repo was created `2026-12-09T04:32:19Z`, so the PR can be
opened after `2026-12-10T04:32:19Z`.

```sh
git clone https://github.com/awesome-dsh-plugin/awesome-dsh-plugin
cd awesome-dsh-plugin
cp ../market/awesome-entry.yml data/plugins/Usenameisvery__dsh-permanent-session-delete.yml
git checkout -b add-dsh-permanent-session-delete
git add data/plugins/Usenameisvery__dsh-permanent-session-delete.yml
git commit -m "Add dsh-permanent-session-delete"
# push to a fork and open a PR with market/PR.md as the body
```

CI checks the filename slug, the `https://github.com/owner/repo` URL, the
category, that `description.en` is one non-empty line, that the repo declares
`dsh.bundle`, and the repo age. A maintainer then reads the code against the
description.

Overlap note: the registry already lists many forks of `dsh-session-delete`
(the npm name is taken and 40+ entries carry it). This plugin differs in
implementation — official menu slot, Host route, no DOM injection or shell
commands — and the PR body says so; the reviewer decides whether that is a
distinct entry.

## Optional: npm

The package is not on npm yet; the git source installs fine without it. npm is
recommended by the registry guide because prebuilt installs skip the
`allowBuilds` step, and the China mirror carries npm packages. To publish,
log in to the origin registry (the machine's configured registry is the
read-only mirror) and run:

```sh
npm login --registry https://registry.npmjs.org
cd dsh-permanent-session-delete
npm publish --registry https://registry.npmjs.org/
```

After a successful publish, change the index version's source to
`{ "type": "npm" }`, bump `publishTimestamp` to the publish time, republish the
index, and add the npm repo field to the awesome entry if desired.

First-publish caveat: a new package can appear with a `0.0.0-stage` placeholder
or a tarball that 404s for a few minutes. Verify `dist-tags.latest` and that the
tarball downloads before announcing it, and ask the mirror to refetch with
`curl -X PUT https://registry.npmmirror.com/dsh-permanent-session-delete/sync`.

## Repository history

The remote history was created through the GitHub API because this network could
not reach `github.com` for a push. A local checkout that predates this runbook
may not share that history; re-clone before making further commits.
