# Permanent session delete

Adds a **Delete session permanently** row to every session's sidebar menu, next
to the built-in Archive action. It contributes through the official
`sidebar.workspaces.session.menu.item` slot and opens its confirmation dialog
from `shell.overlay`; it does not inject DOM or run shell commands.

## What it removes

After one confirmation, the Host deletes the session for real:

- the session log directory under `sessions/<project>/<session-id>` (the JSONL
  artifact and its lock file);
- the session's entries in the archive and pin sets;
- its slot in every Workspace that lists it, including membership the sidebar
  view hides;
- its cached projection rows.

It then announces `api-session/removed`, so the row leaves the sidebar without
a page reload.

## How to use it

Open the `…` menu on a session row in the sidebar, choose
**Delete session permanently**, and confirm in the dialog. The row is marked as
destructive, sits after other plugin-contributed rows and before Archive, and
opens a confirmation dialog titled with the session's title (or a short id for
an untitled session). Escape, the close button, or a click beside the dialog
dismisses it while no request is in flight.

## Feedback

- The delete request is bounded to 15 seconds; a timeout is shown as an error
  that can be retried or dismissed.
- A successful delete closes the dialog. If the Host reports leftover cleanup
  warnings (a bookkeeping step failed after the log was removed), the dialog
  stays open listing them and suggests refreshing the page if the row remains.
- Failures are shown in the dialog in the user's language; the Host's raw error
  text is not surfaced.

## Limits

- The dialog is the only confirmation; there is no undo and nothing is moved to
  a trash folder.
- A session that is still flowing is stopped first, then deleted. Deleting the
  session that is currently on screen is allowed but the open conversation can
  no longer be extended.
- Subagent child sessions that this session created are not deleted; they are
  not listed in the sidebar.
- The Host route answers only same-origin (or origin-less) POSTs and requires
  the plugin's own write header, so another page cannot drive it.
