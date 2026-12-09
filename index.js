/**
 * Host half of dsh-permanent-session-delete.
 *
 * DSH ships archive (a registry flag) but no delete, so the log directory, the
 * archive/pin entries, and the cached projections stay on disk forever. This
 * plugin adds one same-origin POST route that removes a Session for real:
 *
 *   1. resolve the Session header (live Session first, stored header otherwise)
 *   2. locate its JSONL directory (stat location, then a scan of <home>/sessions)
 *   3. stop whatever the Session is running
 *   4. rename the directory aside and delete it
 *   5. unpin it, detach it from every Workspace, drop it from the archive set,
 *      and delete its projection-cache row
 *   6. emit `api-session/removed` so the browser drops the row
 *
 * The route only answers same-origin or origin-less requests and only accepts
 * POST with the plugin's own write header, so a foreign page cannot drive it.
 */

import { readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Loader/plugin name. */
export const name = 'permanent-session-delete'

/** Services this plugin needs before its route can mount. */
export const inject = ['webServer', 'sessionPersistence', 'workspaceRegistry', 'sessions']

/** Exact path the Client half posts to. */
const ROUTE_PATH = '/dsh-permanent-session-delete/delete'
const MAX_BODY_BYTES = 8 * 1024
const STOP_SETTLE_MS = 400
const SAFE_ID = /^[A-Za-z0-9._~-]{1,200}$/

/** Mount the Host route. */
export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    handler: (req, res) => { void handleRequest(ctx, req, res) },
  }), 'permanent-session-delete: delete route')
}

/**
 * Answer one delete request.
 * @param ctx - Host context carrying the Session, workspace, and web services.
 * @param req - incoming HTTP request.
 * @param res - response the handler owns.
 */
async function handleRequest(ctx, req, res) {
  if ((req.method ?? '').toUpperCase() !== 'POST') {
    sendJson(res, 405, { ok: false, code: 'method', error: 'method not allowed' })
    return
  }
  if (!sameOrigin(req)) {
    sendJson(res, 403, { ok: false, code: 'origin', error: 'origin not trusted' })
    return
  }
  if (req.headers['x-dsh-permanent-session-delete'] !== '1') {
    sendJson(res, 403, { ok: false, code: 'header', error: 'missing plugin write header' })
    return
  }
  let body
  try {
    body = await readJsonBody(req)
  } catch (error) {
    sendJson(res, error?.code === 'too-large' ? 413 : 400, {
      ok: false,
      code: error?.code ?? 'invalid-body',
      error: error instanceof Error ? error.message : String(error),
    })
    return
  }
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
  if (!SAFE_ID.test(sessionId) || sessionId === '.' || sessionId === '..') {
    sendJson(res, 400, { ok: false, code: 'invalid-session-id', error: 'invalid sessionId' })
    return
  }
  try {
    const result = await deleteSession(ctx, sessionId)
    sendJson(res, result.ok ? 200 : (result.status ?? 500), result)
  } catch (error) {
    sendJson(res, 500, {
      ok: false,
      code: 'failed',
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

/**
 * Remove one Session from disk and from the Host's bookkeeping.
 * @param ctx - Host context.
 * @param sessionId - exact Session id from the sidebar row.
 * @returns a result with removed directories and best-effort warnings.
 */
async function deleteSession(ctx, sessionId) {
  const persistence = ctx.get('sessionPersistence')
  const registry = ctx.get('workspaceRegistry')
  let meta
  let snapshot
  let live
  try { live = typeof ctx.sessions?.get === 'function' ? ctx.sessions.get(sessionId) : undefined } catch { live = undefined }
  if (live !== undefined && live !== null) meta = live.header
  if (meta === undefined || meta === null) {
    snapshot = await persistence.stat(sessionId)
    if (snapshot === undefined || snapshot === null) {
      return { ok: false, code: 'not-found', status: 404, error: 'session not found' }
    }
    meta = snapshot.header
  }
  if (meta === undefined || meta === null) {
    return { ok: false, code: 'not-found', status: 404, error: 'session header unavailable' }
  }
  // Never remove a directory named after a different Session than the requested one.
  if (String(meta.id) !== sessionId) {
    return { ok: false, code: 'identity', status: 409, error: 'stored session identity mismatch' }
  }

  const dirs = await locateSessionDirs(meta, snapshot)
  const warnings = []

  if (dirs.length > 0) {
    try {
      await ctx.parallel('workspace/session-stop', { sessionId })
    } catch (error) {
      warnings.push(`stop: ${messageOf(error)}`)
    }
    await delay(STOP_SETTLE_MS)
  }

  const removed = []
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  for (const dir of dirs) {
    let target = dir
    try {
      const parked = `${dir}.deleting-${stamp}`
      await rename(dir, parked)
      target = parked
    } catch (error) {
      if (error?.code === 'ENOENT') { removed.push(dir); continue }
      warnings.push(`rename: ${messageOf(error)}`)
    }
    try {
      await rm(target, { recursive: true, force: true })
      removed.push(dir)
    } catch (error) {
      warnings.push(`remove ${dir}: ${messageOf(error)}`)
    }
  }
  if (dirs.length > 0 && removed.length === 0) {
    return { ok: false, code: 'remove-failed', status: 500, error: 'could not remove the session log', warnings }
  }

  await cleanBookkeeping(ctx, sessionId, registry, warnings)

  try {
    ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    warnings.push(`announce: ${messageOf(error)}`)
  }

  return {
    ok: true,
    sessionId,
    removed,
    warnings: dirs.length === 0 ? [...warnings, 'no session log on disk'] : warnings,
  }
}

/**
 * Every directory that holds this Session's log. The stat location is exact;
 * the scan repairs older Hosts and a location whose directory moved.
 * @param meta - Session header.
 * @param snapshot - stored snapshot from `sessionPersistence.stat`, when present.
 * @returns absolute session directories, de-duplicated.
 */
async function locateSessionDirs(meta, snapshot) {
  const dirs = new Set()
  const fromPath = snapshot?.location?.path
  if (typeof fromPath === 'string' && fromPath !== '') dirs.add(dirname(fromPath))
  let projects
  try {
    projects = await readdir(join(dshHome(), 'sessions'), { withFileTypes: true })
  } catch {
    projects = []
  }
  for (const project of projects) {
    if (!project.isDirectory()) continue
    const candidate = join(dshHome(), 'sessions', project.name, meta.id)
    try {
      if ((await stat(candidate)).isDirectory()) dirs.add(candidate)
    } catch {
      /* not this project */
    }
  }
  return [...dirs]
}

/**
 * Drop the Session's registry state: pin, Workspace membership, archive flag,
 * and its projection-cache row. Every failure is a warning, never a rollback:
 * the log is already gone and stale ids stay invisible without a summary.
 * @param ctx - Host context.
 * @param sessionId - deleted Session id.
 * @param registry - Workspace registry, when mounted.
 * @param warnings - collector for best-effort failures.
 */
async function cleanBookkeeping(ctx, sessionId, registry, warnings) {
  if (registry !== undefined && registry !== null) {
    try { await registry.unpinSession(sessionId) } catch (error) { warnings.push(`unpin: ${messageOf(error)}`) }
    const raw = await rawWorkspaceMembership()
    let workspaces = []
    try { workspaces = registry.list() } catch (error) { warnings.push(`list workspaces: ${messageOf(error)}`) }
    for (const workspace of workspaces) {
      const rawIds = raw?.get(workspace.id)
      const listed = (rawIds !== undefined && rawIds.includes(sessionId))
        || (Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(sessionId))
      if (!listed) continue
      try { await workspace.detachSession(sessionId) } catch (error) { warnings.push(`detach ${workspace.id}: ${messageOf(error)}`) }
    }
    try { await registry.unarchiveSession(sessionId) } catch (error) { warnings.push(`unarchive: ${messageOf(error)}`) }
  }
  try {
    const domain = typeof ctx.get === 'function' ? ctx.get('storageDomain') : undefined
    const cache = typeof domain?.get === 'function' ? domain.get('session_projcache') : undefined
    if (cache !== undefined && cache !== null) await cache.table('sessions').delete(sessionId)
  } catch (error) {
    warnings.push(`projection cache: ${messageOf(error)}`)
  }
}

/**
 * Raw Workspace membership from the storage file.
 *
 * `workspace.sessionIds` is filtered by whether the Session is still a
 * candidate, so a membership the registry hides from that view must be read
 * from the stored record before it can be detached.
 * @returns workspace id to its stored session ids, or null when unreadable.
 */
async function rawWorkspaceMembership() {
  try {
    const raw = JSON.parse(await readFile(join(dshHome(), 'storages', 'workspace.json'), 'utf8'))
    const table = raw?.tables?.workspaces
    if (table === undefined || table === null || typeof table !== 'object') return null
    const map = new Map()
    for (const [id, record] of Object.entries(table)) {
      map.set(id, record !== null && Array.isArray(record.sessionIds) ? record.sessionIds : [])
    }
    return map
  } catch {
    return null
  }
}

/** DSH home directory: the environment when the Host sets it, else `~/.dsh`. */
function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim()
  return join(homedir(), '.dsh')
}

/** Whether a request comes from the page the app serves, or from no browser origin at all. */
function sameOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined || origin === null || origin === '') return true
  let originHost = ''
  let originName = ''
  try {
    const parsed = new URL(String(origin))
    originHost = parsed.host.toLowerCase()
    originName = parsed.hostname.toLowerCase()
  } catch {
    return false
  }
  const candidates = [req.headers.host, req.headers['x-forwarded-host']]
    .filter(value => typeof value === 'string' && value !== '')
    .flatMap(value => value.split(','))
    .map(value => value.trim().toLowerCase())
    .filter(value => value !== '')
  if (candidates.length === 0) return isLoopbackName(originName)
  for (const candidate of candidates) {
    if (candidate === originHost) return true
    if (candidate.replace(/:\d+$/, '') === originName) return true
  }
  return isLoopbackName(originName) && candidates.some(value => isLoopbackName(value.replace(/:\d+$/, '')))
}

/** Whether a hostname names this machine (any loopback spelling). */
function isLoopbackName(hostname) {
  const name = String(hostname ?? '').toLowerCase().replace(/^\[|\]$/g, '')
  return name === 'localhost' || name === '127.0.0.1' || name === '::1' || name.endsWith('.localhost')
}

/** Read one small JSON body. */
async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      const error = new Error('request body too large')
      error.code = 'too-large'
      throw error
    }
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    const error = new Error('invalid JSON body')
    error.code = 'invalid-json'
    throw error
  }
}

/** Send one JSON response. */
function sendJson(res, status, value) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  })
  res.end(JSON.stringify(value))
}

/** Message of an unknown thrown value. */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Wait. */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
