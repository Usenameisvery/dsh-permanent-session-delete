# Add dsh-permanent-session-delete

Adds one entry:

- `url`: https://github.com/Usenameisvery/dsh-permanent-session-delete
- `name`: Usenameisvery/dsh-permanent-session-delete
- `category`: session

## What the plugin does

Permanently deletes a DSH session from its sidebar `…` menu through the
official `sidebar.workspaces.session.menu.item` slot: one confirmation removes
the conversation log, archive/pin state and cached projections, then announces
`api-session/removed`.

The description in the entry names exactly what is removed and how the action
is contributed; it claims no counts or APIs beyond that.

## Why it is not just another fork of `dsh-session-delete`

The registry already carries many forks of `dsh-session-delete`. This plugin
differs in implementation:

- The menu row is a real slot contribution; no `MutationObserver`, no cloning
  of existing menu DOM.
- The confirmation dialog is a React portal to `document.body`, using the
  shell's theme tokens and modal metrics.
- Deletion runs in a Host route (`POST /dsh-permanent-session-delete/delete`)
  that validates the session id and the stored header before touching a path;
  it does not shell out to `rm`/`Remove-Item`.
- The route is same-origin only and requires the plugin's own write header.

## Checks

- `package.json` declares `dsh.bundle` (patch) and `dsh.client`, with
  `engines.dsh` matching the supported range.
- The repository is public and carries the `dsh-plugin` topic.
- The package is also published on npm: `dsh-permanent-session-delete@1.0.0`
  (delete this line if the PR lands before the npm release).
- Only `data/plugins/Usenameisvery__dsh-permanent-session-delete.yml` is added; no other
  entry is touched.
