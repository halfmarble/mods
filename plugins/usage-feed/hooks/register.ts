// usage-feed: keeps each Claude Code session's state from its events and sends it, with the plan's usage, to
// devTopBars over a Unix socket inside devTopBars' own folder. Every hook observes: it records what it saw and returns
// what the hooks beneath returned; the one exception is classic.PermissionRequest, which may answer a main-thread
// AskUserQuestion with the option numbers devTopBars brings from the phone (the wait loop in that hook). The classic
// hooks carry a `.catch` that only passes the event on, so one that fails (or overruns its time) leaves the event as the
// hooks beneath made it; the others are not gating.
// `$` is used only as `$.noun.method(...)` at a call site in the answering code: Claude Code 2.1.337 refused a module that
// passed `$` on or read it as a value (the older helpers below that take `$` load as they are).
import type { Register, EngineInterface } from 'claude-code'
import type { UsageFeedSnap } from '../types'
import {
  ANSWER_FETCH_TIMEOUT_MS,
  HEARTBEAT_MS,
  SELECT_TIMEOUT_MS,
  SEND_TIMEOUT_MS,
  TABS_MS,
  TABS_READ_TIMEOUT_MS,
  TABS_SCRIPT,
  TABS_SLOW_MS,
  TTY_READ_TIMEOUT_MS,
  TTY_SCRIPT,
  UPDATE_MARKETPLACE_ARGV,
  UPDATE_PLUGIN_ARGV,
  UPDATE_TIMEOUT_MS,
  WAIT_RACE_MS,
  WIRE_ANSWERS,
  WIRE_FULL,
  WIRE_LEGACY,
  type Tabs,
  type UpdateResult,
  afterClear,
  answerWaitOver,
  answerableAsk,
  answersFrom,
  applyBackground,
  applyHandoff,
  applyWord,
  askIdOf,
  askKey,
  askOf,
  asksToSend,
  buildEnd,
  buildRecord,
  buildUpdate,
  candidateIds,
  classifyExit,
  classifyReject,
  emptySnap,
  hasBackground,
  hasLongQuestion,
  isHandoff,
  keepMonitorId,
  monitorTaskId,
  nextTabs,
  marketplaceFailure,
  parseAnswerReply,
  parseReply,
  parseTtyLine,
  parseWaitReply,
  parseUpdateJson,
  pruneAsks,
  selectScript,
  slowAfter,
  socketPath,
  surfaceOf,
  tabsKey,
  updateRejectCode,
  updateText,
  versionAtLeast,
  type Ask,
  type ReadOutcome,
  type Word,
} from './model'

const SNAP = { plugin: 'usage-feed', key: 'snap' } as const

type Step = (snap: UsageFeedSnap, nowS: number) => UsageFeedSnap | null
// ask: the app's 200 reply said {"tabs":true}. wait: it said {"wait":true}. update: its token, when the reply carried one.
// asks: it said {"asks":2} or more, so it takes full question text. answers: {"asks":3} or more, so it also serves answers
type Result = { status?: number; error?: string; ask?: boolean; wait?: boolean; update?: string; asks?: boolean; answers?: boolean }

const agentOf = (e: unknown): string | undefined => {
  const a = (e as { agent_id?: unknown }).agent_id
  return typeof a === 'string' && a !== '' ? a : undefined
}

// The main thread's effort level from an event that carries it
const effortStep = (e: unknown): Step => snap => {
  if (agentOf(e)) return null
  const level = (e as { effort?: { level?: unknown } }).effort?.level
  if (typeof level !== 'string' || level === snap.effort) return null
  return { ...snap, effort: level }
}

const wordStep = (agentId: string | undefined, word: Word | null): Step => (snap, nowS) => applyWord(snap, agentId, word, nowS)

const handoffStep = (flag: boolean): Step => snap => applyHandoff(snap, flag)

const backgroundStep = (flag: boolean): Step => snap => applyBackground(snap, flag)

// The ask of a classic.PermissionRequest (askOf), kept in ctx.asks, never in $.state. Run inside update's one-at-a-time
// section after the word step, so that the ask and its agent's waiting are set together; a changed ask gives a copy of
// the snapshot, so that a send follows even when the word was waiting already. id: the main thread's answerable question's
// id (askIdOf), kept with the ask; the text built for an app that does not serve answers leaves it out (updateText).
const askStep = (ctx: Ctx, agentId: string | undefined, e: unknown, id?: string): Step => snap => {
  const key = askKey(agentId)
  const found = askOf(e)
  const ask = id !== undefined && found?.kind === 'question' ? { ...found, id } : found
  const before = ctx.asks.get(key) ?? null
  if (ask === null) ctx.asks.delete(key)
  else ctx.asks.set(key, ask)
  return JSON.stringify(before) === JSON.stringify(ask) ? null : { ...snap }
}

// The main thread's question still stands but nothing waits for a phone answer to it any more (the app said gone, quit
// or refused, or the two hours ran out): its id is taken off the ask, so that the sends after this carry none and the app
// stops offering the question for an answer. An ask with another id, or with none, is left as it is.
const dropAskIdStep = (ctx: Ctx, id: string): Step => snap => {
  const key = askKey(undefined)
  const ask = ctx.asks.get(key)
  if (ask === undefined || ask.kind !== 'question' || ask.id !== id) return null
  const { id: _id, ...rest } = ask
  ctx.asks.set(key, rest)
  return { ...snap }
}

const titleStep = (title: unknown): Step => snap => (typeof title === 'string' && title !== '' && title !== snap.title ? { ...snap, title } : null)

// The first step that changes the snapshot carries on from its result; null when none changes it
const steps = (...all: Step[]): Step => (snap, nowS) => {
  let cur = snap
  let changed = false
  for (const s of all) {
    const n = s(cur, nowS)
    if (n !== null) {
      cur = n
      changed = true
    }
  }
  return changed ? cur : null
}

// One sender per Claude Code process. Its state is made by `register`, so a test that loads the mod twice has two.
type Ctx = {
  candidates: string[]
  inFlight: boolean
  pending: boolean
  closed: boolean
  timer: { cancel: () => void } | null
  tail: Promise<unknown>
  // Terminal's tab bar, read only while devTopBars asks; kept in module memory, never in $.state
  reader: { asked: boolean; busy: boolean; slow: boolean; lastMs: number; timer: { cancel: () => void } | null; tabs: Tabs | null }
  // Updates sent without tabs because they would pass a body limit (16,000 bytes, or 64,000 for an app that takes full text)
  tabsDropped: number
  // What each app takes (ctx.candidates' ids): full question text and a body of 64,000 bytes only while its latest 200 reply
  // said {"asks":2} or more; any other answer (no field, 413, an error, a timeout) and the app is back on the legacy wire
  // of 300 units and 16,000 bytes. failedAt: when a send of full text last got no such reply, so that no flip back to full
  // asks for an immediate send within HEARTBEAT_MS of it. Kept in module memory, never in $.state.
  // answers: the apps whose latest 200 reply said {"asks":3} or more: they take the id of a question and serve GET /v1/answer/<id>
  // (an app a wait for an answer polls stays on that wire while the wait goes on: answer.polled, wireKindOf)
  wire: { full: Set<string>; answers: Set<string>; failedAt: Map<string, number> }
  // The update devTopBars asks for: one run at a time, each token once, the outcome kept for every later message
  update: { busy: boolean; done: Set<string>; result: UpdateResult | null }
  // A click on this session's row in devTopBars' panel: its tty (a promise, started on the first send that needs it; null
  // where there is none to use), one wait loop per app, when each last failed, and whether a select runs. Kept in module memory, never in $.state.
  wait: { tty: Promise<string | null> | null; loops: Map<string, boolean>; failedAt: Map<string, number>; selecting: boolean }
  // The task ids the Monitor tool returned in this process (monitorTaskId), so a Stop counts those tasks and no plugin's
  // own monitors. Kept in module memory, never in $.state, never sent or logged; a reload of the mod forgets them.
  monitorIds: Set<string>
  // What each waiting agent asks ('' the main thread, else its agentKey), set by askStep and pruned by bump, both in the
  // one-at-a-time section. Kept in module memory, never in $.state; a reload of the mod forgets them.
  asks: Map<string, Ask>
  // Where the session runs and its Claude Code version, as the latest send read them (null before the first send)
  run: { surface: string | null; version: string } | null
  // The main thread's answerable question being waited for: its id, and whether the wait must end (the question was answered
  // or ended some other way, or a new one came). One at most. Kept in module memory, never in $.state, never logged.
  // polled: the apps the wait asks for the answer, those that served answers when it began or since; an app leaves when
  // its 200 reply to a send no longer says so (learnWire), and all leave when the wait ends. Empty while nothing waits.
  answer: { id: string; stopped: boolean; polled: Set<string> } | null
  // Raised by one for every id made, so that two asks of one session never share an id
  askCounter: number
}

// The wait for the main thread's question ends: answered at the terminal, ended, or replaced
const stopAnswer = (ctx: Ctx): void => {
  if (ctx.answer !== null) ctx.answer.stopped = true
}

// Read-modify-write of the snapshot one at a time: hooks run side by side
const serial = <T>(ctx: Ctx, fn: () => Promise<T>): Promise<T> => {
  const run = ctx.tail.then(fn)
  ctx.tail = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

const getSnap = async ($: EngineInterface): Promise<UsageFeedSnap> => (await $.state.get(SNAP)).value ?? emptySnap()

const update = ($: EngineInterface, ctx: Ctx, step: Step): Promise<boolean> =>
  serial(ctx, async () => {
    const next = step(await getSnap($), Math.floor((await $.clock.now()) / 1000))
    if (next === null) return false
    await $.state.set(SNAP, next)
    return true
  })

// One POST to one app, never rejecting. The host gives up on a listener that accepts and never answers only after
// 30 s and HttpInit has no timeout, so the fetch is raced against 2 s and the late answer dropped.
const post = async ($: EngineInterface, home: string, bundleId: string, text: string): Promise<Result> => {
  try {
    const fetched: Promise<Result> = $.http
      .fetch('http://localhost/v1/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: text,
        socketPath: socketPath(home, bundleId),
      })
      .then(
        r => {
          const reply = r.status === 200 ? parseReply(r.text) : null
          return {
            status: r.status,
            ask: reply?.tabs === true,
            wait: reply?.wait === true,
            asks: reply?.asks === true,
            answers: reply?.answers === true,
            ...(reply?.update != null ? { update: reply.update } : {}),
          }
        },
        (err: unknown) => ({ error: String(err).slice(0, 200) }),
      )
    return await new Promise<Result>(resolve => {
      const t = $.clock.after(SEND_TIMEOUT_MS, () => resolve({ error: 'timeout' }))
      void fetched.then(r => {
        t.cancel()
        resolve(r)
      })
    })
  } catch (err) {
    return { error: String(err).slice(0, 200) }
  }
}

// One GET /v1/wait to one app, never rejecting: the app holds it up to 25 s and the host aborts only at 30 s, so the
// fetch is raced against WAIT_RACE_MS and the late answer dropped.
const waitOnce = async ($: EngineInterface, home: string, bundleId: string): Promise<'select' | 'none' | 'bad'> => {
  try {
    const fetched: Promise<'select' | 'none' | 'bad'> = $.http
      .fetch('http://localhost/v1/wait', { method: 'GET', socketPath: socketPath(home, bundleId) })
      .then(
        r => (r.status === 200 ? parseWaitReply(r.text) : 'bad'),
        () => 'bad' as const,
      )
    return await new Promise<'select' | 'none' | 'bad'>(resolve => {
      const t = $.clock.after(WAIT_RACE_MS, () => resolve('bad'))
      void fetched.then(r => {
        t.cancel()
        resolve(r)
      })
    })
  } catch {
    return 'bad'
  }
}

// This process's tty, read once: Terminal's only (TERM_PROGRAM exactly Apple_Terminal), else null and no waiting.
// $.process.run is called as a method, as in readTabs (see READS_TABS). Nothing of it is logged or stored.
const readTty = async ($: EngineInterface): Promise<string | null> => {
  try {
    const res = await $.process.run(TTY_SCRIPT, { timeoutMs: TTY_READ_TIMEOUT_MS })
    return res.exitCode === 0 ? parseTtyLine(res.stdout) : null
  } catch {
    return null
  }
}

// Select this session's Terminal tab, one at a time; the outcome is dropped and nothing is logged
const runSelect = async ($: EngineInterface, ctx: Ctx, tty: string): Promise<void> => {
  const w = ctx.wait
  if (ctx.closed || w.selecting) return
  w.selecting = true
  try {
    await $.process.run(['/usr/bin/osascript', ...selectScript(tty)], { timeoutMs: SELECT_TIMEOUT_MS })
  } catch {
    // nothing to do: the click selected nothing
  } finally {
    w.selecting = false
  }
}

// Wait on one app for a click on this session's row, one GET after another, run off the send's path, never awaited and
// never rejecting. A refusal, a non-200 or no answer ends it, and so does an {} that came back at once (an app that
// does not hold it); it starts again only from a later reply with "wait":true, 10 s after the failure at the earliest.
const waitLoop = async ($: EngineInterface, ctx: Ctx, home: string, id: string, tty: string): Promise<void> => {
  const w = ctx.wait
  try {
    while (!ctx.closed) {
      const t0 = await $.clock.now()
      const answer = await waitOnce($, home, id)
      if (ctx.closed) break
      if (answer === 'bad' || (answer === 'none' && (await $.clock.now()) - t0 < 1000)) {
        w.failedAt.set(id, await $.clock.now())
        break
      }
      if (answer === 'select') void runSelect($, ctx, tty)
    }
  } catch {
    // the next reply with "wait":true tries again
  } finally {
    w.loops.delete(id)
  }
}

// After a send: for each app that said "wait":true, a wait loop unless one runs or the last failure is under 10 s old
const startWaits = async ($: EngineInterface, ctx: Ctx, results: Result[]): Promise<void> => {
  try {
    const waiting = ctx.candidates.filter((_, i) => results[i]?.wait === true)
    if (ctx.closed || waiting.length === 0) return
    const home = await $.env.get('HOME')
    if (typeof home !== 'string' || home === '') return
    ctx.wait.tty ??= readTty($)
    const tty = await ctx.wait.tty
    if (tty === null) return
    const nowMs = await $.clock.now()
    for (const id of waiting) {
      const failed = ctx.wait.failedAt.get(id)
      if (ctx.closed || ctx.wait.loops.has(id) || (failed !== undefined && nowMs - failed < HEARTBEAT_MS)) continue
      ctx.wait.loops.set(id, true)
      void waitLoop($, ctx, home, id, tty)
    }
  } catch {
    // the next send tries again
  }
}

// The next sequence number, kept in the snapshot; the asks of agents that no longer wait are forgotten against it
const bump = ($: EngineInterface, ctx: Ctx): Promise<UsageFeedSnap> =>
  serial(ctx, async () => {
    const snap = await getSnap($)
    const next = { ...snap, seq: snap.seq + 1 }
    await $.state.set(SNAP, next)
    pruneAsks(ctx.asks, next)
    return next
  })

type WireKind = 'legacy' | 'full' | 'answers'
// An app a wait for an answer polls stays on the answers wire while that wait goes on, whatever a send in between got
// back (an error, a timeout, a non-200): to the app, a question that comes without its id is the id withdrawn, and it
// answers the wait's GET gone. So one send that fails must not take the id off the next one; the wait's own fetch ends it.
const wireKindOf = (ctx: Ctx, id: string): WireKind => {
  const polled = ctx.answer?.polled.has(id) === true
  return ctx.wire.answers.has(id) || polled ? 'answers' : ctx.wire.full.has(id) ? 'full' : 'legacy'
}

// Each app gets the text for its own wire: textFor is called at most once per wire, so at most three texts are built.
// kinds: each candidate's wire, when the caller has read them already (sendUpdate, which notes what it sent in full)
const sendAll = async (
  $: EngineInterface,
  ctx: Ctx,
  textFor: (kind: WireKind) => string,
  kinds: WireKind[] = ctx.candidates.map(id => wireKindOf(ctx, id)),
): Promise<Result[]> => {
  const home = await $.env.get('HOME')
  if (typeof home !== 'string' || home === '') return []
  const texts = new Map<WireKind, string>()
  const textOf = (kind: WireKind): string => {
    let t = texts.get(kind)
    if (t === undefined) {
      t = textFor(kind)
      texts.set(kind, t)
    }
    return t
  }
  return Promise.all(ctx.candidates.map((id, i) => post($, home, id, textOf(kinds[i] ?? 'legacy'))))
}

// What each app's reply to a send says about its wire: full only after a 200 that said {"asks":2} or more, answers only
// after one that said {"asks":3} or more. Returns whether an app turned full, and whether one turned answers, that was not
// before, and none of those had a send of full text fail in the last HEARTBEAT_MS. An app whose 200 reply does not say
// answers also leaves the apps a wait polls (answer.polled); a send with no such reply at all leaves it there.
const learnWire = (ctx: Ctx, results: Result[], sentFull: boolean[], nowMs: number): { full: boolean; answers: boolean } => {
  let flipped = false
  let answersFlipped = false
  ctx.candidates.forEach((id, i) => {
    const r = results[i]
    if (r === undefined) return
    const full = r.status === 200 && r.asks === true
    const answers = full && r.answers === true
    if (answers) {
      if (!ctx.wire.answers.has(id)) {
        ctx.wire.answers.add(id)
        const failed = ctx.wire.failedAt.get(id)
        if (failed === undefined || nowMs - failed >= HEARTBEAT_MS) answersFlipped = true
      }
    } else {
      ctx.wire.answers.delete(id)
      if (r.status === 200) ctx.answer?.polled.delete(id)
    }
    if (full) {
      if (!ctx.wire.full.has(id)) {
        ctx.wire.full.add(id)
        const failed = ctx.wire.failedAt.get(id)
        if (failed === undefined || nowMs - failed >= HEARTBEAT_MS) flipped = true
      }
    } else {
      ctx.wire.full.delete(id)
      if (sentFull[i] === true) ctx.wire.failedAt.set(id, nowMs)
    }
  })
  return { full: flipped, answers: answersFlipped }
}

// Every update says reads_tabs: the host refuses a hooks module that reads $.process.run as a value ("hooks module did
// not load"), so whether it can run here is not tested; the app passes over a session whose reads never succeed.
const READS_TABS = true

// The reader turns on with the app's ask and off when a send gets none; it needs $.process.run
const setAsk = ($: EngineInterface, ctx: Ctx, ask: boolean): void => {
  const r = ctx.reader
  const on = ask && READS_TABS && !ctx.closed
  if (on === r.asked) return
  r.asked = on
  if (on) {
    // A read never rejects into the timer: when the module unloads mid-read the engine rejects the read and refuses the
    // calls readTabs makes after it
    r.timer = $.clock.every(TABS_MS, () => void readTabs($, ctx).catch(() => undefined))
  } else {
    r.timer?.cancel()
    r.timer = null
    r.tabs = null
    r.slow = false
  }
}

// One read of the tab bar, one in flight at most; after a refusal or a timeout one every 30 s until a read succeeds.
// Nothing of a title is logged or stored besides the reading kept in ctx.reader.
const readTabs = async ($: EngineInterface, ctx: Ctx): Promise<void> => {
  const r = ctx.reader
  if (!r.asked || r.busy || ctx.closed) return
  const t0 = await $.clock.now()
  if (r.slow && t0 - r.lastMs < TABS_SLOW_MS) return
  r.busy = true
  r.lastMs = t0
  let outcome: ReadOutcome
  try {
    const res = await $.process.run(['/usr/bin/osascript', '-e', TABS_SCRIPT], { timeoutMs: TABS_READ_TIMEOUT_MS })
    outcome = res.exitCode === 0 ? { kind: 'ok', stdout: res.stdout } : classifyExit(res.stderr)
  } catch (err) {
    outcome = classifyReject(String(err), (await $.clock.now()) - t0)
  } finally {
    r.busy = false
  }
  if (!r.asked || ctx.closed) return
  const next = nextTabs(r.tabs, outcome, Math.floor((await $.clock.now()) / 1000))
  const changed = tabsKey(next) !== tabsKey(r.tabs)
  r.tabs = next
  r.slow = slowAfter(outcome, r.slow)
  if (changed) kick($, ctx)
}

// The update devTopBars asked for with a token: the marketplace, then the plugin unless that failed. Run off the send's
// path, never awaited and never rejecting; only the bounded fields of UpdateResult are kept, nothing of the output.
// $.process.run is called as a method, as in readTabs (see READS_TABS).
const runUpdate = async ($: EngineInterface, ctx: Ctx, token: string): Promise<void> => {
  const u = ctx.update
  if (ctx.closed || u.busy || u.done.has(token)) return
  u.busy = true
  u.done.add(token)
  try {
    let result: Omit<UpdateResult, 'token'>
    const t0 = await $.clock.now()
    try {
      const m = await $.process.run(UPDATE_MARKETPLACE_ARGV, { timeoutMs: UPDATE_TIMEOUT_MS })
      const failure = marketplaceFailure(m.stdout, m.exitCode)
      if (failure !== null) {
        result = { outcome: 'failed', failure_code: failure }
      } else {
        const t1 = await $.clock.now()
        try {
          const p = await $.process.run(UPDATE_PLUGIN_ARGV, { timeoutMs: UPDATE_TIMEOUT_MS })
          result = parseUpdateJson(p.stdout, p.exitCode)
        } catch (err) {
          result = { outcome: 'failed', failure_code: updateRejectCode(String(err), (await $.clock.now()) - t1) }
        }
      }
    } catch (err) {
      result = { outcome: 'failed', failure_code: updateRejectCode(String(err), (await $.clock.now()) - t0) }
    }
    u.result = { token, ...result }
    kick($, ctx)
  } catch {
    // the next token tries again
  } finally {
    u.busy = false
  }
}

const sendUpdate = async ($: EngineInterface, ctx: Ctx): Promise<void> => {
  const snap = await bump($, ctx)
  const nowMs = await $.clock.now()
  // A background session that Claude Code's daemon runs (CLAUDE_CODE_SESSION_KIND is 'bg') is sent as interactive, with
  // surface 'daemon', so devTopBars gives it a row marked as the daemon's (mods 1.5.1 and 1.5.2 sent it as not
  // interactive, with no row)
  const background = (await $.env.get('CLAUDE_CODE_SESSION_KIND')) === 'bg'
  // Where it runs (surfaceOf); the surfaces are read only when the entry point does not say, or session.start was not seen
  const entrypoint = await $.env.get('CLAUDE_CODE_ENTRYPOINT')
  const surfaces: readonly unknown[] =
    snap.interactive == null || (entrypoint !== 'cli' && entrypoint !== 'claude-desktop') ? await $.session.surfaces() : []
  const interactive = background || (snap.interactive ?? surfaces.length > 0)
  const sessionId = await $.session.id()
  const root = await $.session.root()
  const model = await $.session.model()
  const version = (await $.session.version()).version
  const record = buildRecord({
    nowMs,
    sessionId,
    root,
    model,
    version,
    usage: await $.session.usage(),
    title: snap.title,
    effort: snap.effort,
  })
  const nowS = Math.floor(nowMs / 1000)
  const sentAsks = asksToSend(ctx.asks, snap, nowS)
  const surface = surfaceOf(entrypoint, surfaces, background)
  ctx.run = { surface, version }
  const built = buildUpdate(snap, interactive, record, nowS, READS_TABS, ctx.reader.asked ? ctx.reader.tabs : null, ctx.update.result, {
    asks: sentAsks,
    surface,
  })
  // Each app gets the text for its wire (updateText): full question text only after its reply said it takes it
  let dropped = false
  const kinds = ctx.candidates.map(id => wireKindOf(ctx, id))
  const sentFull = kinds.map(kind => kind !== 'legacy')
  const results = await sendAll(
    $,
    ctx,
    kind => {
      const t = updateText(built, kind === 'answers' ? WIRE_ANSWERS : kind === 'full' ? WIRE_FULL : WIRE_LEGACY)
      dropped = dropped || t.droppedTabs
      return t.text
    },
    kinds,
  )
  if (dropped) ctx.tabsDropped += 1
  // An app that has just said it takes full text, while a question over 300 units waits: send again at once, in full
  // (or an app that has just said it serves answers, while the main thread's answerable question waits without its id sent)
  const learned = learnWire(ctx, results, sentFull, await $.clock.now())
  if ((learned.full && hasLongQuestion(sentAsks)) || (learned.answers && sentAsks.main?.kind === 'question' && sentAsks.main.id !== undefined)) kick($, ctx)
  // The ask is the latest send's: true when any candidate's 200 said so, false after a send in which none did
  if (!ctx.closed) setAsk($, ctx, results.some(x => x.ask === true))
  const token = results.find(x => x.update !== undefined)?.update
  if (token !== undefined) void runUpdate($, ctx, token)
  void startWaits($, ctx, results)
}

// One request in flight at most; a change during it is sent once more after it, as the latest snapshot
const kick = ($: EngineInterface, ctx: Ctx): void => {
  if (ctx.closed) return
  ctx.pending = true
  if (ctx.inFlight) return
  ctx.inFlight = true
  void (async () => {
    try {
      while (ctx.pending && !ctx.closed) {
        ctx.pending = false
        await sendUpdate($, ctx)
      }
    } catch {
      // the next change or heartbeat tries again
    } finally {
      ctx.inFlight = false
    }
  })()
}

const ensureTimer = ($: EngineInterface, ctx: Ctx): void => {
  if (ctx.timer !== null || ctx.closed) return
  ctx.timer = $.clock.every(HEARTBEAT_MS, () => kick($, ctx))
}

// Run an observer's work: it never throws into the hook, and a change asks for a send
const observe = async ($: EngineInterface, ctx: Ctx, step: Step | null): Promise<void> => {
  try {
    ensureTimer($, ctx)
    const changed = step === null ? false : await update($, ctx, step)
    if (changed) kick($, ctx)
  } catch {
    // an observer must not fail the event
  }
}

export const register: Register = (on, options) => {
  const ctx: Ctx = {
    candidates: candidateIds(options.extraBundleIds),
    inFlight: false,
    pending: false,
    closed: false,
    timer: null,
    tail: Promise.resolve(),
    reader: { asked: false, busy: false, slow: false, lastMs: 0, timer: null, tabs: null },
    tabsDropped: 0,
    update: { busy: false, done: new Set(), result: null },
    wait: { tty: null, loops: new Map(), failedAt: new Map(), selecting: false },
    wire: { full: new Set(), answers: new Set(), failedAt: new Map() },
    monitorIds: new Set(),
    asks: new Map(),
    run: null,
    answer: null,
    askCounter: 0,
  }

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      ctx.closed = false
      await update($, ctx, snap => (snap.interactive === e.isInteractive ? null : { ...snap, interactive: e.isInteractive }))
      ensureTimer($, ctx)
      kick($, ctx)
    } catch {
      // as observe
    }
    return r
  })
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    await observe($, ctx, titleStep(e.session_title))
    kick($, ctx)
    return r

  }).catch((_, e, next) => next(e))
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const r = await next(e)
    await observe($, ctx, steps(titleStep(r.sessionTitle ?? e.session_title), wordStep(agentOf(e), 'busy')))
    return r

  }).catch((_, e, next) => next(e))
  on('classic.PostToolUse', async ($, e, next) => {
    // The question was answered or ended: the wait for the phone ends (noted before any await)
    if (e.tool_name === 'AskUserQuestion' && agentOf(e) === undefined) stopAnswer(ctx)
    // Noted before any await, so the Stop that follows this call finds it
    try {
      const id = monitorTaskId(e)
      if (id !== null) keepMonitorId(ctx.monitorIds, id)
    } catch {
      // as observe
    }
    await observe($, ctx, steps(effortStep(e), wordStep(agentOf(e), 'busy')))
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.PostToolUseFailure', async ($, e, next) => {
    if (e.tool_name === 'AskUserQuestion' && agentOf(e) === undefined) stopAnswer(ctx)
    await observe($, ctx, wordStep(agentOf(e), 'busy'))
    return next(e)

  }).catch((_, e, next) => next(e))
  // The hooks beneath run first (next), then, for the main thread's answerable AskUserQuestion on a terminal session of
  // Claude Code 2.1.337 or later, with an app that serves answers, this waits for the person's answer from the phone: one
  // GET /v1/answer/<id> after another, each held by the app up to 25 s, for two hours at most. The terminal's dialog stays
  // up meanwhile and an answer there wins; a hook that waits is not told (measured), so the stops are the other hooks'
  // (stopAnswer). It answers only with a pick that fits the question's own options (answersFrom); every other end returns
  // what the hooks beneath returned. While it waits, each app it asks keeps getting the question with its id (wireKindOf).
  on('classic.PermissionRequest', async ($, e, next) => {
    const agent = agentOf(e)
    let entry: { id: string; stopped: boolean; polled: Set<string> } | null = null
    if (agent === undefined) {
      // A new question of the main thread ends the wait for the last one
      stopAnswer(ctx)
      ctx.answer = null
      try {
        if (e.tool_name === 'AskUserQuestion' && answerableAsk(e.tool_input)) {
          let run = ctx.run
          if (run === null) {
            const entrypoint = await $.env.get('CLAUDE_CODE_ENTRYPOINT')
            const background = (await $.env.get('CLAUDE_CODE_SESSION_KIND')) === 'bg'
            run = { surface: surfaceOf(entrypoint, await $.session.surfaces(), background), version: (await $.session.version()).version }
          }
          if (run.surface === 'terminal' && versionAtLeast(run.version)) {
            ctx.askCounter += 1
            const id = askIdOf({
              sessionId: await $.session.id(),
              askKey: askKey(agent),
              nowMs: await $.clock.now(),
              counter: ctx.askCounter,
              questions: (e.tool_input as { questions?: unknown }).questions,
            })
            entry = { id, stopped: false, polled: new Set() }
            ctx.answer = entry
          }
        }
      } catch {
        // no id: the question is not answered from the phone
      }
    }
    await observe($, ctx, steps(effortStep(e), wordStep(agent, 'waiting'), askStep(ctx, agent, e, entry?.id)))
    const r = await next(e)
    if (entry === null) return r
    const mine = entry
    if ((r as { decision?: unknown } | undefined)?.decision !== undefined) {
      // The hooks beneath answered the request: nothing waits for the phone, so a question that still stands loses its id
      if (!mine.stopped && !ctx.closed) await observe($, ctx, dropAskIdStep(ctx, mine.id))
      return r
    }
    try {
      const home = await $.env.get('HOME')
      const t0 = await $.clock.now()
      // The apps this wait polls (mine.polled): a send that fails drops an app from wire.answers, but the app still holds
      // the question and still gets it with its id (wireKindOf), so the wait goes on with these until a fetch says
      // otherwise (gone, a non-200, a refusal) or the app's own reply to a send says it no longer serves answers
      while (typeof home === 'string' && home !== '') {
        for (const id of ctx.candidates) if (ctx.wire.answers.has(id)) mine.polled.add(id)
        const now = ctx.candidates.filter(id => ctx.wire.answers.has(id))
        const apps = now.length > 0 ? now : ctx.candidates.filter(id => mine.polled.has(id))
        if (mine.stopped || ctx.closed || next.signal.aborted || apps.length === 0 || answerWaitOver(t0, await $.clock.now())) break
        const t1 = await $.clock.now()
        // The fetch is awaited as it is, never raced against a timer: a timer's time counts against the hook's 10 s, a
        // fetch's does not (measured); each app's fetch gives its parsed reply, a refusal or a non-200 gives 'bad'
        const reply = await Promise.race(
          apps.map(app =>
            $.http.fetch(`http://localhost/v1/answer/${mine.id}`, { method: 'GET', socketPath: socketPath(home, app), timeoutMs: ANSWER_FETCH_TIMEOUT_MS }).then(
              res => (res.status === 200 ? parseAnswerReply(res.text) : ({ kind: 'bad' } as const)),
              () => ({ kind: 'bad' }) as const,
            ),
          ),
        )
        if (reply.kind === 'none' && (await $.clock.now()) - t1 >= 1000) continue
        if (reply.kind !== 'pick' || mine.stopped || ctx.closed || next.signal.aborted) break
        const answers = answersFrom(e.tool_input, reply.pick)
        if (answers === null) break
        return { decision: { behavior: 'allow', updatedInput: { ...(e.tool_input as object), answers } } }
      }
    } catch {
      // no answer from the phone: what the hooks beneath returned stands
    } finally {
      // The wait is over, with an answer or without: no app is polled, so each is back on the wire its replies say
      mine.polled.clear()
    }
    // The wait is over with no answer. A question that still stands (not answered, ended or replaced) loses its id
    if (!mine.stopped && !ctx.closed && !next.signal.aborted) await observe($, ctx, dropAskIdStep(ctx, mine.id))
    return r
  }).catch((_, e, next) => next(e))
  on('classic.Stop', async ($, e, next) => {
    await observe($, ctx, steps(
      effortStep(e),
      // Only the yes or no is kept; nothing of the reply, and nothing of the background work, is stored, logged or sent
      agentOf(e)
        ? () => null
        : steps(wordStep(undefined, 'idle'), handoffStep(isHandoff((e as { last_assistant_message?: unknown }).last_assistant_message)), backgroundStep(hasBackground(e, ctx.monitorIds))),
    ))
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.StopFailure', async ($, e, next) => {
    await observe($, ctx, agentOf(e) ? null : wordStep(undefined, 'idle'))
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.SubagentStart', async ($, e, next) => {
    const a = agentOf(e)
    await observe($, ctx, a ? wordStep(a, 'busy') : null)
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.SubagentStop', async ($, e, next) => {
    const a = agentOf(e)
    await observe($, ctx, a ? wordStep(a, null) : null)
    return next(e)

  }).catch((_, e, next) => next(e))
  // Every turn's end, whatever its reason: main idle, or that agent removed (an Escape on a permission prompt gives
  // only this event, and a stopped agent gets no SubagentStop)
  on('turn.complete', async ($, e, next) => {
    if (!e.agentId) stopAnswer(ctx)
    await observe($, ctx, e.agentId ? wordStep(e.agentId, null) : wordStep(undefined, 'idle'))
    return next(e)
  })
  on('session.measure', async ($, e, next) => {
    await observe($, ctx, null)
    kick($, ctx)
    return next(e)
  })
  on('session.end', async ($, e, next) => {
    stopAnswer(ctx)
    try {
      const clearing = e.reason === 'clear' || e.reason === 'resume'
      ctx.pending = false
      if (!clearing) {
        ctx.closed = true
        ctx.timer?.cancel()
        ctx.timer = null
        setAsk($, ctx, false)
      }
      const snap = await bump($, ctx)
      await sendAll($, ctx, () => JSON.stringify(buildEnd(snap.seq, e.sessionId)))
      // The process goes on under a new id: idle, no agents, no name, until its events arrive
      if (clearing) await update($, ctx, (s, nowS) => afterClear(s, nowS))
    } catch {
      // the app drops a session whose process has gone
    }
    return next(e)
  })
}
