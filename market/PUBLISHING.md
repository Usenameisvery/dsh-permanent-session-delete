# Publishing runbook

Everything here is prepared; the remaining steps need the account credentials
listed at the end. Paths are relative to this directory.

## 1. Create the GitHub repository

The marketplace listing is keyed by `owner/repo`, and the entry file is named
`<owner>__<repo>.yml`. Default repo name: `dsh-permanent-session-delete`.

- Create a public repo `<owner>/dsh-permanent-session-delete` and put this
  directory at its root (files at the root, no extra nesting).
- Add the `dsh-plugin` topic.
- The repo must be **at least 1 day old** before the awesome-dsh-plugin CI
  accepts the listing PR. A repository created today can be pushed to and is
  installable from source immediately, but the PR has to wait.

After the repo exists, fill the metadata npm reads:

```sh
npm pkg set repository.type=git \
  repository.url=git+https://github.com/<owner>/dsh-permanent-session-delete.git \
  homepage=https://github.com/<owner>/dsh-permanent-session-delete#readme
```

and replace `OWNER` in `market/index.json`, `market/awesome-entry.yml` and
`market/PR.md`.

## 2. Publish to npm

The package is `dsh-permanent-session-delete@1.0.0` (name verified free on
2026-12-09). The machine's npm registry is currently the China mirror, which is
read-only for publishing; publish to the origin registry explicitly:

```sh
cd dsh-permanent-session-delete
npm publish --registry https://registry.npmjs.org/
```

`private` is already removed, `files` lists every runtime file, and
`npm pack --dry-run` reports 10 files / ~15.5 kB.

First-publish caveat (from the registry's contribution guide): a brand-new
package can appear with a `0.0.0-stage` placeholder or a tarball that 404s for a
few minutes. Verify the artifact itself:

```sh
curl -s https://registry.npmjs.org/dsh-permanent-session-delete \
  | python3 -c "import json,sys;d=json.load(sys.stdin);v=d['dist-tags']['latest'];print(v, d['versions'][v]['dist']['tarball'])"
curl -sI "$(…tarball URL…)" | head -1   # expect 200
```

If the mirror is stale, ask it to refetch:

```sh
curl -X PUT https://registry.npmmirror.com/dsh-permanent-session-delete/sync
```

Then verify a clean install (uses the mirror by default):

```sh
DSH_HOME=$(mktemp -d) dsh plugin --profile pubtest add dsh-permanent-session-delete
```

## 3. Custom plugin index (Discover) — available once npm is live

`market/` is a format-1 index (validated with
`@deepseek-ai/dsh-plugin-market-index`). Host it anywhere static:

- GitHub Pages from the repository root: `market/index.json` becomes
  `https://<owner>.github.io/dsh-permanent-session-delete/market/index.json`
  and the card icon resolves to `…/market/icons/icon.svg`.
- Any other static host works the same way; keep `icons/` beside `index.json`.

Then in DSH: **Plugins → Custom plugin indexes** (experimental; enable it
once) → **Discover → Add index source** → paste the `index.json` URL.

The index's `versions[0].publishTimestamp` is a placeholder; replace it with
the real npm publish time (Unix seconds) so "Publish date" sorting is correct.

## 4. awesome-dsh-plugin listing (dshmarket.com)

One PR, one file, at most 3 entries:

```sh
git clone https://github.com/awesome-dsh-plugin/awesome-dsh-plugin
cd awesome-dsh-plugin
cp ../market/awesome-entry.yml data/plugins/<owner>__dsh-permanent-session-delete.yml
git checkout -b add-dsh-permanent-session-delete
git add data/plugins/<owner>__dsh-permanent-session-delete.yml
git commit -m "Add dsh-permanent-session-delete"
# push from your fork, open a PR with market/PR.md as the body
```

CI checks: filename slug matches `url`, `url` is a `https://github.com/owner/repo`
link, `category` is valid, `description.en` is a single non-empty line, and the
repo is ≥1 day old with a `dsh.bundle` manifest. A maintainer then reads the
code against the description. Keep the description to what the plugin does —
the entry above names the official slot and the removed state, and claims no
numbers.

A note on overlap: the registry already lists many forks of
`dsh-session-delete` (the npm name is taken and 40+ entries carry it). This
plugin differs in implementation — official menu slot, Host route, no DOM
injection or shell commands — and the PR body says so; the reviewer decides
whether that is a distinct entry or a duplicate.

## What is still needed

1. GitHub owner name and the final repo name.
2. Credentials, without pasting a token into chat:
   - GitHub: install `gh` and run `gh auth login` (recommended), or create a
     token file locally and tell me its path;
   - npm: run `npm login --registry https://registry.npmjs.org` (recommended),
     or store a publish token in `~/.npmrc` yourself.
3. Confirmation of the author name for `package.json`/`LICENSE` (currently
   `sunzheng`) and the license (MIT).
