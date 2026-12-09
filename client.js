/**
 * Client half of dsh-permanent-session-delete.
 *
 * Adds one destructive row to the sidebar Session menu and the confirmation
 * dialog it opens. The dialog portals to `document.body` so it paints above the
 * shell overlay layer (and above the sidebar drawer) exactly like the host's own
 * modals, and every destructive gesture goes through the Host route in
 * index.js — the browser never touches session files.
 */

window.__ModuleLoader__.load({
  id: 'dsh-permanent-session-delete',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { Fragment, useCallback, useEffect, useRef, useState } = React

    const NS = 'session-delete'
    const ROUTE = '/dsh-permanent-session-delete/delete'
    const WRITE_HEADER = 'x-dsh-permanent-session-delete'
    const REQUEST_TIMEOUT_MS = 15000

    const EN = {
      'menu.delete': 'Delete session permanently',
      'dialog.title': 'Delete this session?',
      'dialog.body': '“{title}” will be removed from disk: its conversation log, archive and pin state, and cached projections. This cannot be undone. A running session is stopped first.',
      'dialog.untitled': 'Untitled session',
      'dialog.warning': 'Subagent child sessions created by this session are not removed.',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Delete permanently',
      'dialog.deleting': 'Deleting…',
      'dialog.pending': 'Removing the session log…',
      'dialog.close': 'Close',
      'result.title': 'Session deleted',
      'result.done': 'The session log and its cached state were removed.',
      'result.warnings': 'Some cleanup steps did not finish:',
      'result.rowHint': 'If the row is still listed, refresh the page.',
      'error.not-found': 'The session no longer exists on this host.',
      'error.no-log': 'The session log was not found on disk.',
      'error.remove-failed': 'The session log could not be removed. Close the session and try again.',
      'error.origin': 'The request was rejected because it did not come from this app.',
      'error.timeout': 'The request timed out. Check the session list to see whether the session was removed.',
      'error.network': 'Could not reach the host.',
      'error.generic': 'Could not delete the session.',
    }

    const ZH = {
      'menu.delete': '彻底删除会话',
      'dialog.title': '删除这个会话？',
      'dialog.body': '「{title}」将从磁盘移除：对话日志、归档与置顶状态、缓存投影都会删除，无法恢复。正在运行的会话会先被停止。',
      'dialog.untitled': '未命名会话',
      'dialog.warning': '该会话派生的子代理会话不会被删除。',
      'dialog.cancel': '取消',
      'dialog.confirm': '彻底删除',
      'dialog.deleting': '删除中…',
      'dialog.pending': '正在移除会话日志…',
      'dialog.close': '关闭',
      'result.title': '会话已删除',
      'result.done': '会话日志与其缓存状态已移除。',
      'result.warnings': '以下清理步骤未完成：',
      'result.rowHint': '如果侧栏仍显示这一行，请刷新页面。',
      'error.not-found': '这个会话在主机上已不存在。',
      'error.no-log': '磁盘上没有找到这个会话的日志。',
      'error.remove-failed': '无法移除会话日志，请关闭该会话后重试。',
      'error.origin': '请求被拒绝：它不是从这个应用发出的。',
      'error.timeout': '请求超时。请检查会话列表确认是否已删除。',
      'error.network': '无法连接主机。',
      'error.generic': '删除会话失败。',
    }

    const CSS = `
.dsh-session-delete-menu{display:flex;align-items:center;gap:6px;width:100%;min-height:34px;padding:6px 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-state-error-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}
.dsh-session-delete-menu-icon{display:inline-flex;flex:none;width:14px;height:14px;align-items:center;justify-content:center;color:var(--dsw-alias-state-error-primary)}
.dsh-session-delete-menu-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(hover:hover){.dsh-session-delete-menu:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}}
.dsh-session-delete-menu:focus-visible{background:var(--dsw-alias-interactive-bg-hover-danger);outline:none}
.dsh-session-delete-root{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px;pointer-events:auto}
.dsh-session-delete-mask{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;background:var(--dsw-alias-bg-mask-1);-webkit-backdrop-filter:var(--dsw-mask-blur);backdrop-filter:var(--dsw-mask-blur)}
.dsh-session-delete-dialog{position:relative;z-index:1;display:flex;flex-direction:column;gap:20px;box-sizing:border-box;width:min(440px,100%);max-height:100%;padding:0 0 24px;overflow:hidden;border:0;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary)}
.dsh-session-delete-dialog:focus{outline:none}
.dsh-session-delete-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 12px 24px}
.dsh-session-delete-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary)}
.dsh-session-delete-close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:18px;line-height:1;cursor:pointer}
@media(hover:hover){.dsh-session-delete-close:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dsh-session-delete-close:disabled{opacity:.4;cursor:not-allowed}
.dsh-session-delete-scroll{display:flex;flex-direction:column;gap:12px;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 24px}
.dsh-session-delete-description{margin:0;font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-session-delete-warning{display:flex;align-items:flex-start;gap:8px;margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dsh-session-delete-warning-icon{flex:none;margin-top:3px;color:var(--dsw-alias-state-warn-primary)}
.dsh-session-delete-error{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.dsh-session-delete-status{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dsh-session-delete-warnings{margin:0;padding-left:18px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-session-delete-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 24px}
.dsh-session-delete-button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 14px;border:0;border-radius:var(--dsw-radius-md);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px;cursor:pointer}
@media(hover:hover){.dsh-session-delete-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dsh-session-delete-button:disabled{cursor:not-allowed;opacity:.4}
.dsh-session-delete-button-danger{color:var(--dsw-alias-state-error-primary)}
@media(hover:hover){.dsh-session-delete-button-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}}
`

    /** Small observable holding the pending delete request. */
    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set(next) {
          value = next
          for (const listener of [...listeners]) {
            try { listener() } catch { /* a dead component */ }
          }
        },
      }
    }

    /** Trash glyph for the menu row. */
    function TrashIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('path', { d: 'M2.5 4.5h11' }),
        h('path', { d: 'M6 4.5V3.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7v1.3' }),
        h('path', { d: 'M4 4.5l.6 8.1c0 .5.4.9.9.9h5c.5 0 .9-.4.9-.9l.6-8.1' }),
        h('path', { d: 'M6.7 7v4' }),
        h('path', { d: 'M9.3 7v4' }),
      )
    }

    /** Warning glyph beside the limitation line. */
    function WarningIcon() {
      return h('svg', {
        className: 'dsh-session-delete-warning-icon',
        viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('path', { d: 'M8 2.2 14 13H2z' }),
        h('path', { d: 'M8 6.2v3.1' }),
        h('path', { d: 'M8 11.4v.1' }),
      )
    }

    /** Localized message for one Host failure code. */
    function errorText(t, code) {
      const key = `error.${typeof code === 'string' ? code : 'generic'}`
      const text = t(key)
      return typeof text === 'string' && text !== key ? text : t('error.generic')
    }

    /** Short stable suffix for a session without a title. */
    function shortId(sessionId) {
      const raw = String(sessionId ?? '')
      return raw.length > 14 ? raw.slice(-8) : raw
    }

    /** One destructive sidebar session menu row. */
    function DeleteMenuItem(props) {
      const t = props.t
      const setOpen = props.useMenuOpenState()[1]
      const sessionId = props.sessionId
      const title = props.displayTitle
      const onSelect = useCallback((event) => {
        if (event !== undefined && event !== null) {
          event.preventDefault()
          event.stopPropagation()
        }
        setOpen(false)
        props.requestDelete({
          sessionId,
          title: typeof title === 'string' ? title : '',
          opener: document.activeElement,
          seq: Date.now(),
        })
      }, [setOpen, sessionId, title, props])
      return h('button', {
        type: 'button',
        role: 'menuitem',
        tabIndex: -1,
        className: 'dsh-session-delete-menu',
        onClick: onSelect,
      },
      h('span', { className: 'dsh-session-delete-menu-icon' }, h(TrashIcon)),
      h('span', { className: 'dsh-session-delete-menu-label' }, t('menu.delete')))
    }

    /** Frame-wide confirmation dialog, portaled to the document body. */
    function DeleteDialog(props) {
      const t = props.t
      const request = props.useRequest(current => current)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [result, setResult] = useState(null)
      const dialogRef = useRef(null)
      const cancelRef = useRef(null)
      const activeFlag = request === null ? '' : request.seq

      useEffect(() => {
        if (request === null) {
          setBusy(false)
          setError(null)
          setResult(null)
          return undefined
        }
        setBusy(false)
        setError(null)
        setResult(null)
        const opener = request.opener
        const focusTimer = setTimeout(() => { dialogRef.current?.focus() }, 0)
        return () => {
          clearTimeout(focusTimer)
          if (opener instanceof HTMLElement && opener.isConnected) {
            try { opener.focus() } catch { /* the opener is gone */ }
          }
        }
      }, [activeFlag])

      useEffect(() => {
        if (request === null) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          if (!busy) props.close()
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => { window.removeEventListener('keydown', onKeyDown, true) }
      }, [activeFlag, busy, props])

      useEffect(() => {
        if (request === null) return undefined
        const onFocusIn = (event) => {
          const dialog = dialogRef.current
          if (dialog === null || dialog.contains(event.target)) return
          dialog.focus()
        }
        document.addEventListener('focusin', onFocusIn, true)
        return () => { document.removeEventListener('focusin', onFocusIn, true) }
      }, [activeFlag])

      if (request === null) return h(Fragment, null, h('style', { key: 'style' }, CSS))

      const confirm = () => {
        if (busy) return
        setBusy(true)
        setError(null)
        props.remove(request.sessionId).then((payload) => {
          setBusy(false)
          const warnings = payload !== null && Array.isArray(payload.warnings) ? payload.warnings : []
          if (warnings.length === 0) props.close()
          else setResult({ warnings })
        }).catch((reason) => {
          setBusy(false)
          setError(reason instanceof Error ? reason.message : String(reason))
        })
      }

      const title = request.title !== '' ? request.title : `${t('dialog.untitled')} (${shortId(request.sessionId)})`
      const closeLabel = t('dialog.close')
      const body = result !== null
        ? h(Fragment, null,
          h('p', { className: 'dsh-session-delete-description' }, t('result.done')),
          h('p', { className: 'dsh-session-delete-status' }, t('result.warnings')),
          h('ul', { className: 'dsh-session-delete-warnings' },
            result.warnings.map((warning, index) => h('li', { key: String(index) }, String(warning)))),
          h('p', { className: 'dsh-session-delete-status' }, t('result.rowHint')),
        )
        : h(Fragment, null,
          h('p', { className: 'dsh-session-delete-description', id: 'dsh-session-delete-description' }, t('dialog.body', { title })),
          h('p', { className: 'dsh-session-delete-warning', id: 'dsh-session-delete-warning' },
            h(WarningIcon),
            h('span', null, t('dialog.warning'))),
        )

      const dialog = h('div', { className: 'dsh-session-delete-root', key: 'root' },
        h('div', {
          className: 'dsh-session-delete-mask',
          onMouseDown: () => { if (!busy) props.close() },
        }),
        h('div', {
          ref: dialogRef,
          className: 'dsh-session-delete-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsh-session-delete-title',
          'aria-describedby': result === null ? 'dsh-session-delete-description dsh-session-delete-warning' : undefined,
          tabIndex: -1,
        },
        h('div', { className: 'dsh-session-delete-header' },
          h('h2', { id: 'dsh-session-delete-title', className: 'dsh-session-delete-title' }, result === null ? t('dialog.title') : t('result.title')),
          h('button', {
            type: 'button',
            className: 'dsh-session-delete-close',
            'aria-label': closeLabel,
            disabled: busy,
            onClick: () => { props.close() },
          }, '×')),
        h('div', { className: 'dsh-session-delete-scroll' },
          body,
          error !== null ? h('p', { className: 'dsh-session-delete-error', role: 'alert' }, error) : null,
          busy ? h('p', { className: 'dsh-session-delete-status', role: 'status' }, t('dialog.pending')) : null),
        h('div', { className: 'dsh-session-delete-footer' },
          result === null
            ? h(Fragment, null,
              h('button', {
                ref: cancelRef,
                type: 'button',
                className: 'dsh-session-delete-button',
                disabled: busy,
                onClick: () => { props.close() },
              }, t('dialog.cancel')),
              h('button', {
                type: 'button',
                className: 'dsh-session-delete-button dsh-session-delete-button-danger',
                disabled: busy,
                onClick: confirm,
              }, busy ? t('dialog.deleting') : t('dialog.confirm')))
            : h('button', {
              type: 'button',
              className: 'dsh-session-delete-button',
              onClick: () => { props.close() },
            }, t('dialog.close'))),
        ),
      )

      return h(Fragment, null, h('style', { key: 'style' }, CSS), ReactDOM.createPortal(dialog, document.body))
    }

    /** Ask the Host to remove one session. */
    async function removeSession(sessionId) {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        : undefined
      let response
      try {
        response = await fetch(ROUTE, {
          method: 'POST',
          headers: { 'content-type': 'application/json', [WRITE_HEADER]: '1' },
          body: JSON.stringify({ sessionId }),
          signal,
        })
      } catch (reason) {
        const timedOut = reason !== null && reason !== undefined
          && (reason.name === 'AbortError' || reason.name === 'TimeoutError')
        const error = new Error(timedOut ? 'timeout' : 'network')
        error.code = timedOut ? 'timeout' : 'network'
        error.localized = true
        throw error
      }
      let payload = null
      try { payload = await response.json() } catch { payload = null }
      if (!response.ok || payload === null || payload.ok !== true) {
        const error = new Error(payload !== null && typeof payload.code === 'string' ? payload.code : 'generic')
        error.code = payload !== null && typeof payload.code === 'string' ? payload.code : 'generic'
        error.detail = payload !== null && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`
        error.localized = true
        throw error
      }
      return payload
    }

    /** Register the menu row and the overlay dialog. */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'session-delete: dictionaries')
      const t = ctx.locale.bind(NS)
      const store = createStore(null)
      const requestDelete = (request) => { store.set(request) }
      const close = () => { store.set(null) }

      // Translate Host failure codes once, where the dictionary is bound.
      const remove = async (sessionId) => {
        try {
          return await removeSession(sessionId)
        } catch (reason) {
          const code = reason !== null && reason !== undefined && typeof reason.code === 'string' ? reason.code : 'generic'
          throw new Error(errorText(t, code))
        }
      }

      ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
        name: 'sidebar.workspaces.session.menu.item',
        id: 'session-delete.menu',
        order: 700,
        locale: NS,
        inject: () => ({ requestDelete }),
      }, DeleteMenuItem))

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'session-delete.dialog',
        order: 900,
        inject: () => ({ hooks: { request: store }, t, close, remove }),
      }, DeleteDialog))
    }

    return { name: 'dsh-permanent-session-delete', inject: ['slots', 'locale'], apply }
  },
})
