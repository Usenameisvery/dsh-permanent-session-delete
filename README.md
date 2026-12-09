# dsh-permanent-session-delete

English | [中文](#中文)

Adds **Delete session permanently** to every session's `…` menu in the DSH
sidebar. The built-in Archive action only hides a session and keeps its log on
disk; this plugin removes the session after one confirmation.

It contributes through the official `sidebar.workspaces.session.menu.item` slot
and the `shell.overlay` slot — no DOM injection, no MutationObserver, and no
shell commands.

## Features

- One destructive row in the session menu, placed after other contributed rows
  and before Archive.
- A confirmation dialog that names the session, states that the log, archive
  and pin state, and cached projections are removed, and cannot be undone.
- The dialog is dismissed by Escape, the close button, or a click beside it
  while no request is in flight; it traps focus, restores it on close, and is
  announced with a title and description.
- A running session is stopped before its files are removed.
- The request is bounded to 15 seconds. Timeouts and Host failures are shown as
  localized, retryable errors.
- If a bookkeeping step fails after the log is gone, the dialog stays open with
  the Host's cleanup warnings and suggests refreshing the list.

## Install

From npm:

```sh
dsh plugin --profile <profile> add dsh-permanent-session-delete
```

Or from this directory: **Plugins → Add plugin** and pick the folder. Restart
DSH if the GUI does not reload the bundle.

## Usage

1. Open the `…` menu on a session row in the sidebar.
2. Choose **Delete session permanently** / **彻底删除会话**.
3. Confirm. The row disappears when the Host announces the removal.

## What is removed

- `<DSH_HOME>/sessions/<project>/<session-id>/` — the session log and its lock.
- The session's entry in the archive set and the pin set.
- Its slot in every Workspace that lists it, including membership the sidebar
  view hides.
- Its cached projection row.

The Host then emits `api-session/removed`, so the sidebar drops the row without
a reload.

## Safety design

- The Host route `POST /dsh-permanent-session-delete/delete` accepts only
  same-origin (or origin-less) requests and requires the
  `x-dsh-permanent-session-delete: 1` header, so a foreign page cannot drive it.
- The session id is validated before it is used as a path segment; the plugin
  never deletes a directory whose stored header names a different session.
- The log directory is renamed aside and then removed, so a partially deleted
  copy never sits where the Host would list it.
- Registry cleanup runs after the log is removed; failures are reported instead
  of silently leaving a session that looks deleted but is still listed.

## Limits

- There is no undo and nothing is moved to a trash folder.
- Subagent child sessions created by the deleted session are not removed; they
  are not listed in the sidebar.
- Deleting the session currently on screen is allowed, but that open
  conversation can no longer be extended.
- A session that is still running is stopped first; stopping is best effort and
  a hung stop delays the deletion up to the 15-second request limit.

## Compatibility

- DSH `>=0.2.2-rc.1 <0.3.0` (`engines.dsh`), Web GUI profile.
- Uses the Host services `webServer`, `sessionPersistence`, `workspaceRegistry`
  and `sessions`; if a future release changes those contracts the Host route
  fails loudly in its response instead of deleting the wrong path.

## License

MIT

---

## 中文

在 DSH 侧栏每个会话的 `…` 菜单里加入 **彻底删除会话**。内置的「归档」只是把
会话隐藏起来、日志仍留在磁盘上；这个插件在确认后真正删除会话。

它通过官方的 `sidebar.workspaces.session.menu.item` 与 `shell.overlay` Slot
扩展，不做 DOM 注入、不使用 MutationObserver，也不通过 shell 命令删除文件。

### 功能

- 会话菜单里的一行危险操作，排在其他插件贡献的行之后、归档之前。
- 确认对话框会写明会话标题，并说明日志、归档/置顶状态与缓存投影都会被删除、
  无法恢复。
- 未发出请求时，可用 Esc、关闭按钮或点击对话框外关闭；对话框会限制并恢复焦点，
  带有标题与描述供读屏软件朗读。
- 正在运行的会话会先被停止，再删除文件。
- 请求有 15 秒上限；超时与 Host 失败都会以本地化、可重试的错误显示。
- 日志删除后若某项簿记清理失败，对话框会保留并列出 Host 返回的清理告警，提示
  刷新列表。

### 安装

```sh
dsh plugin --profile <profile> add dsh-permanent-session-delete
```

或在 **插件 → 添加插件** 里选择本目录。界面没有自动加载时重启 DSH。

### 使用

1. 在侧栏会话行上打开 `…` 菜单。
2. 选择 **彻底删除会话**。
3. 确认。Host 广播移除后，这一行会从侧栏消失。

### 删除的内容

- `<DSH_HOME>/sessions/<项目>/<会话 id>/`：会话日志与锁文件。
- 归档集与置顶集里的该会话。
- 所有工作区里它的槽位（包括侧栏视图隐藏的成员关系）。
- 该会话的缓存投影行。

随后 Host 发出 `api-session/removed`，侧栏无需刷新即会移除该行。

### 安全设计

- Host 路由 `POST /dsh-permanent-session-delete/delete` 只接受同源（或无 Origin）
  的请求，并要求 `x-dsh-permanent-session-delete: 1` 头，其他页面无法驱动。
- 会话 id 在作为路径片段使用前会校验；若磁盘上存储的 header 指向另一个会话，
  插件不会删除该目录。
- 日志目录先改名再删除，避免留下一个「半删但仍会被 Host 列出」的目录。
- 日志删除后才做注册表清理；清理失败会回报，而不是留下「看着已删、列表还在」
  的状态。

### 限制

- 没有撤销，也不会移入回收站。
- 被删除会话派生的子代理会话不会删除（它们本来不出现在侧栏）。
- 允许删除当前打开的会话，但该对话无法继续。
- 正在运行的会话会先停止；停止是尽力而为，卡住时最长会占满 15 秒请求上限。

### 兼容性

- DSH `>=0.2.2-rc.1 <0.3.0`（`engines.dsh`），Web GUI profile。
- 依赖 Host 服务 `webServer`、`sessionPersistence`、`workspaceRegistry` 与
  `sessions`；若未来版本改动这些契约，路由会在响应里明确失败，而不是删错路径。

### 许可证

MIT
