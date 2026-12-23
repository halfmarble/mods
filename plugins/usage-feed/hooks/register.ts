// usage-feed: keeps each Claude Code session's state from its events and sends it, with the plan's usage, to
// devTopBars over a Unix socket inside devTopBars' own folder. Every hook observes: it records what it saw and returns
// what the hooks beneath returned; the one exception is classic.PermissionRequest, which may answer a main-thread
// AskUserQuestion with the option numbers devTopBars brings from the phone, or allow or deny a main-thread request of a
// listed tool with the yes or no it brings (the wait loop in that hook). A word devTopBars brings to the parked wait (a handoff's
// id, or a command's word and id, runHandoff and runCommand) makes the mod act on that session as the user's, with constants of
// its own and nothing from the reply. The classic
// hooks carry a `.catch` that only passes the event on, so one that fails (or overruns its time) leaves the event as the
// hooks beneath made it; the others are not gating.
// `$` is used only as `$.noun.method(...)` at a call site in the answering code: Claude Code 2.1.337 refused a module that
// passed `$` on or read it as a value (the older helpers below that take `$` load as they are).
import type { Register, EngineInterface } from 'claude-code'
import type { Readings, UsageFeedSnap } from '../types'
import {
  ANSWER_FETCH_TIMEOUT_MS,
  COMMAND_RUNS,
  FRONT_ARGV,
  HANDOFF_GO_TEXT,
  HEARTBEAT_MS,
  PERMIT_DENY_MESSAGE,
  SELECT_TIMEOUT_MS,
  SEND_TIMEOUT_MS,
  STOP_TEXT,
  STOP_WAIT_MS,
  STOP_WAIT_ROUNDS,
  TABS_MS,
  TABS_READ_TIMEOUT_MS,
  TABS_SCRIPT,
  TABS_SLOW_MS,
  TTY_READ_TIMEOUT_MS,
  CPU_READ_TIMEOUT_MS,
  CPU_SCRIPT,
  parseCpuLine,
  type Cpu,
  TTY_SCRIPT,
  UPDATE_MARKETPLACE_ARGV,
  UPDATE_PLUGIN_ARGV,
  UPDATE_TIMEOUT_MS,
  WAIT_RACE_MS,
  WIRE_ANSWERS,
  WIRE_FULL,
  WIRE_LEGACY,
  WIRE_PERMITS,
  type CmdState,
  type CommandWord,
  type Cmd,
  type Focus,
  type Guard,
  type Hand,
  type Pause,
  type Permit,
  type Progress,
  type Row,
  type Tabs,
  type Update,
  type UpdateResult,
  type WaitReply,
  afterClear,
  answerWaitOver,
  answerableAsk,
  answersFrom,
  applyBackground,
  applyHandoff,
  applyWord,
  undoPrompt,
  turnNotHis,
  stopStandsAfter,
  pausedAtStop,
  pausedAtNoStop,
  ownPrompt,
  openRowsOf,
  notePauseWord,
  notePauseTurn,
  markPrompt,
  endHandTurn,
  emptyPause,
  clearPause,
  applyPaused,
  applyTasksPrompt,
  applyTasksDefault,
  scriptedRun,
  tasksDefaultOn,
  madeRequest,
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
  cflagsOf,
  clearAll,
  clearCmd,
  clearHand,
  clearUnasked,
  closeCall,
  commandAction,
  commandIdOf,
  commandOffered,
  emptyCmd,
  emptyHand,
  emptyProgress,
  emptySnap,
  endCmd,
  hasBackground,
  handAtStop,
  handoffIdOf,
  handoffOffer,
  hasLongQuestion,
  holdAfter,
  isPromptWord,
  isRemoteRun,
  isRunWord,
  keepMonitorId,
  monitorTaskId,
  nextReadings,
  nextTabs,
  noteAgentStart,
  noteAgentStop,
  noteCmdPrompt,
  noteCmdWord,
  noteHandRow,
  noteHandWord,
  noteRow,
  noteSnap,
  noteTurnComplete,
  noteTurnStart,
  readingsOf,
  sameReadings,
  restedAtLastSnap,
  takeDropped,
  marketplaceFailure,
  parseAnswerReply,
  parseReply,
  focusReport,
  focusToSend,
  startAfterGet,
  parseFrontLine,
  parseTtyLine,
  parseWaitReply,
  parseUpdateJson,
  permitKey,
  permitOf,
  progressOf,
  promptArgs,
  pruneAsks,
  keepsQuestion,
  queuedMark,
  removeLoop,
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
  TASKS_OFF_NOTE,
  TASKS_ON_NOTE,
  TASKS_USAGE,
  tasksArg,
  type Word,
} from './model'
import { WHERE_ARE_YOU_PROMPT } from './prompt'

const SNAP = { plugin: 'usage-feed', key: 'snap' } as const

type Step = (snap: UsageFeedSnap, nowS: number) => UsageFeedSnap | null
// The main thread's request being waited for (Ctx.answer)
type Answering = { id: string; stopped: boolean; polled: Set<string>; kind: 'question' | 'permit'; key: string }
// ask: the app's 200 reply said {"tabs":true}. wait: it said {"wait":true}. update: its token, when the reply carried one.
// asks: it said {"asks":2} or more, so it takes full question text. answers: {"asks":3} or more, so it also serves answers.
// permits: {"asks":4} or more, so it also takes a permit's text, folder and id and serves its answer
// steps: it said {"steps":1} or more, so it wants state.step and state.prompt (independent of its asks level)
// tasks: it said {"tasks":1} or more, so it takes state.tasks, the session's task table
// hand: it said {"hand":1} or more, so it takes state.hid and may answer a wait with a handoff
// cmds: it said {"cmds":1} or more, so it takes state.cid, state.cdone and state.cflags and may answer a wait with a command
// cpu: it said {"cpu":1} or more, so it takes state.cpu, and the mod reads the session's CPU time
type Result = { status?: number; error?: string; ask?: boolean; wait?: boolean; update?: string; asks?: boolean; answers?: boolean; permits?: boolean; steps?: boolean; tasks?: boolean; hand?: boolean; cmds?: boolean; cpu?: boolean }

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

// The busy word of a tool call's end (classic.PostToolUse, classic.PostToolUseFailure), with the handoff's note of it, unless
// the thread waits at a question and the call is another than the question's own (keepsQuestion): then nothing changes, and
// the question and its id stay on the sends
const toolWordStep = (ctx: Ctx, agentId: string | undefined, toolName: unknown): Step => (snap, nowS) =>
  keepsQuestion(snap, ctx.asks, agentId, toolName) ? null : steps(handWordStep(ctx, agentId, 'busy'), wordStep(agentId, 'busy'))(snap, nowS)

const backgroundStep = (flag: boolean): Step => snap => applyBackground(snap, flag)

// The main thread's Stop: the flag from the reply (handAtStop), which also makes a handoff's id where one is to be offered.
// sessionId: read before the step, only where an id could be made, for the id's making. Run in the one-at-a-time section.
const handStopStep = (ctx: Ctx, text: unknown, sessionId: string): Step => (snap, nowS) => handoffStep(handAtStop(ctx.hand, text, sessionId, nowS))(snap, nowS)

// The main thread's busy or waiting word, read before the word step clears the flag: the handoff's notes (noteHandWord). It
// changes nothing in the snapshot. A word of a subagent is not noted. The note that paused stood is made here too (notePauseWord).
const handWordStep = (ctx: Ctx, agentId: string | undefined, word: Word): Step => snap => {
  if (agentId === undefined) {
    noteHandWord(ctx.hand, word, snap.handoff === true)
    notePauseWord(ctx.pause, word, snap.paused === true)
  }
  return null
}

// Paused at a main turn's end, from what stood before it (the note, or the flag where no word cleared it); the note ends here
const pausedStep = (ctx: Ctx, at: (prev: boolean) => boolean): Step => snap => {
  const prev = ctx.pause.stood || snap.paused === true
  ctx.pause.stood = false
  return applyPaused(snap, at(prev))
}

// The main thread's waiting word replaces the command id on offer (noteCmdWord); it changes nothing in the snapshot. A busy word,
// and a word of a subagent, leave the id: it is replaced once per main turn (turn.start, turn.complete) and at a question, never
// per tool call.
const cmdWordStep = (ctx: Ctx, agentId: string | undefined, word: Word): Step => () => {
  noteCmdWord(ctx.cmd, word, agentId)
  return null
}

// The ask of a classic.PermissionRequest (askOf), kept in ctx.asks, never in $.state. Run inside update's one-at-a-time
// section after the word step, so that the ask and its agent's waiting are set together; a changed ask gives a copy of
// the snapshot, so that a send follows even when the word was waiting already. id: the main thread's answerable question's
// id (askIdOf), kept with the ask; the text built for an app that does not serve answers leaves it out (updateText).
// permit: the main thread's answerable permission's text and folder (permitOf), kept with the ask and the id, the three
// together; the text built for an app that does not take permits leaves all three out (updateText).
const askStep = (ctx: Ctx, agentId: string | undefined, e: unknown, id?: string, permit: Permit | null = null): Step => snap => {
  const key = askKey(agentId)
  const found = askOf(e)
  const ask: Ask | null =
    id !== undefined && found?.kind === 'question'
      ? { ...found, id }
      : id !== undefined && permit !== null && found?.kind === 'permission'
        ? { ...found, text: permit.text, cwd: permit.cwd, id }
        : found
  const before = ctx.asks.get(key) ?? null
  if (ask === null) ctx.asks.delete(key)
  else ctx.asks.set(key, ask)
  return JSON.stringify(before) === JSON.stringify(ask) ? null : { ...snap }
}

// The main thread's question still stands but nothing waits for a phone answer to it any more (the app said gone, quit
// or refused, or the two hours ran out): its id is taken off the ask, so that the sends after this carry none and the app
// stops offering the question for an answer. An ask with another id, or with none, is left as it is. A permit loses its
// text and folder with its id (the three leave together): the tool's name stays.
const dropAskIdStep = (ctx: Ctx, id: string): Step => snap => {
  const key = askKey(undefined)
  const ask = ctx.asks.get(key)
  if (ask === undefined || ask.id !== id) return null
  if (ask.kind === 'question') {
    const { id: _id, ...rest } = ask
    ctx.asks.set(key, rest)
  } else ctx.asks.set(key, { kind: 'permission', tool: ask.tool })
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
  // permits: the apps whose latest 200 reply said {"asks":4} or more: they also take a permit's text, folder and id
  // steps: the apps whose latest 200 reply said {"steps":1} or more: only they get state.step and state.prompt, and while the set
  // is empty the mod keeps nothing of a row's message (the rest of Progress is emptied by clearUnasked)
  // tasks: the apps whose latest 200 reply said {"tasks":1} or more: only they get state.tasks
  // hands: the apps whose latest 200 reply said {"hand":1} or more: only they get state.hid
  // cmds: the apps whose latest 200 reply said {"cmds":1} or more: only they get state.cid, state.cdone and state.cflags
  // cpus: the apps whose latest 200 reply said {"cpu":1} or more: only they get state.cpu, and while the set is empty the mod runs no perl
  wire: { full: Set<string>; answers: Set<string>; permits: Set<string>; steps: Set<string>; tasks: Set<string>; hands: Set<string>; cmds: Set<string>; cpus: Set<string>; failedAt: Map<string, number> }
  // The latest CPU reading (null: none, or the last read failed) and when a read was last tried (ms, null: none yet), so that
  // at most one read is made per HEARTBEAT_MS and the sends between reuse it. Module memory only, never in $.state.
  cpu: { cpu: Cpu | null; triedAt: number | null }
  // How many session.end events were seen: a send that waited for the CPU reading over one is dropped
  ends: number
  // The update devTopBars asks for: one run at a time, each token once, the outcome kept for every later message
  update: { busy: boolean; done: Set<string>; result: UpdateResult | null }
  // A click on this session's row in devTopBars' panel: its tty (a promise, started on the first send that needs it; null
  // where there is none to use), one wait loop per app, when each last failed, and whether a select runs. Kept in module memory, never in $.state.
  wait: { tty: Promise<string | null> | null; loops: Map<string, boolean>; failedAt: Map<string, number>; selecting: boolean }
  // Whether this session's Terminal tab is the one in front. engine: the last word of Claude Code's own report (a state.set of
  // the engine's focus), 'unknown' until it says. start: the one read of Terminal made after an app first answers, used only
  // until the engine says focused or blurred. begun: that start has been taken up once in this load of the module. Kept in
  // module memory, never in $.state, never logged.
  focus: { engine: 'focused' | 'blurred' | 'unknown'; start: Focus | null; begun: boolean; apple: boolean }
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
  // kind: a question (answered with a pick) or a permit (a listed tool's request, answered allow or deny). key: for a
  // permit, permitKey of its tool and input, which a PostToolUse is compared with to know that its tool has run.
  answer: Answering | null
  // Raised by one for every id made, so that two asks of one session never share an id
  askCounter: number
  // The current step and the user's prompt's progress: what the rows of the session say, kept in module memory
  // only, never in $.state, a file or a log line (pure parts in model.ts)
  pp: Progress
  // What the mod keeps of a session's handoffs: the id on offer, the mark that the user's hook queued one, the notes of whose turn
  // it is. Module memory only, never in $.state, a file or a log line (pure parts in model.ts)
  hand: Hand
  // What the mod keeps to tell a paused session: whether paused stood before the turn, whether the turn has had its Stop, whether
  // it is a Notify's own. Module memory only, never in $.state, a file or a log line (pure parts in model.ts)
  pause: Pause
  // What the mod keeps of a session's commands from the phone: the id on offer, the last one acted on, the hold, the remote mark,
  // the act that pends, the main turn's id. Module memory only, never in $.state; only the three keys of the
  // update and a refused word's debug line (runCommand) carry any of it (pure parts in model.ts)
  cmd: Cmd
  // The engine's clock less this process's: the session.append hook calls no `$`, so it tells the time by Date.now() plus this,
  // which the hooks and sends that read $.clock.now() set (the two agree to the millisecond outside a test)
  skewMs: number
  // Whether this session's /usage-feed-tasks command was registered (a name the engine refuses is left to what owns it)
  tasksCmd: boolean
  // The snapshot as this copy last read or wrote it: what every update and every send starts from. $.state is read once,
  // by a copy that holds none yet (a reload of the mod keeps $.state and loses this), and written with every change. The
  // host's rule for $.state: every get of one dispatch reads one moment, whatever is written meanwhile. So a hook that
  // read $.state again after a wait (the permission hook after its answer, a send loop's later pass through the hook
  // that started it, session.end after its message) would start from the snapshot of its first read and write back what
  // the other hooks changed since: an agent its SubagentStop removed would come back as busy.
  snap: UsageFeedSnap | null
}

// The time for the session.append hook and the notes made without a `$` call
const ppNow = (ctx: Ctx): number => Date.now() + ctx.skewMs
// A time the engine's clock gave: noted, so that ppNow follows it
const learnClock = (ctx: Ctx, nowMs: number): number => {
  ctx.skewMs = nowMs - Date.now()
  return nowMs
}
// Whether any app's reply asks for the step. The task table rides on it: reply rows, and so tables, are read only while this
// holds, so an app that says "tasks":1 must also say "steps":1 (the Mac says both under one condition)
const asked = (ctx: Ctx): boolean => ctx.wire.steps.size > 0

// The wait for the main thread's question ends: answered at the terminal, ended, or replaced
const stopAnswer = (ctx: Ctx): void => {
  if (ctx.answer !== null) ctx.answer.stopped = true
}

// A tool of the main thread has run or failed (PostToolUse, PostToolUseFailure): the wait ends when that tool is the one
// waited for. A question's: any AskUserQuestion. A permit's: the same tool with the same input, by value (the request
// carries no tool_use_id); an answer at the terminal does not tell the hook, so this is how a Yes there is learnt.
const stopOnTool = (ctx: Ctx, e: unknown): void => {
  const a = ctx.answer
  if (a === null || agentOf(e) !== undefined) return
  const { tool_name, tool_input } = e as { tool_name?: unknown; tool_input?: unknown }
  if (a.kind === 'question' ? tool_name === 'AskUserQuestion' : a.key !== '' && permitKey(tool_name, tool_input) === a.key) a.stopped = true
}

// Read-modify-write of the snapshot one at a time: hooks run side by side. The read is of ctx.snap (getSnap) and the
// write goes to $.state and then to ctx.snap, both inside this section and nowhere else.
const serial = <T>(ctx: Ctx, fn: () => Promise<T>): Promise<T> => {
  const run = ctx.tail.then(fn)
  ctx.tail = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

// The snapshot this copy holds; before it holds one, what $.state kept (after a reload) or an empty one. Called inside
// the one-at-a-time section only.
const getSnap = async ($: EngineInterface, ctx: Ctx): Promise<UsageFeedSnap> => {
  ctx.snap ??= (await $.state.get(SNAP)).value ?? emptySnap()
  return ctx.snap
}

const update = ($: EngineInterface, ctx: Ctx, step: Step): Promise<boolean> =>
  serial(ctx, async () => {
    const snap = await getSnap($, ctx)
    const nowMs = learnClock(ctx, await $.clock.now())
    const next = step(snap, Math.floor(nowMs / 1000))
    if (next === null) return false
    await $.state.set(SNAP, next)
    ctx.snap = next
    // The rest begins or ends with this snapshot; it must not fail the update
    try {
      noteSnap(ctx.pp, next, nowMs)
    } catch {
      // as observe
    }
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
            permits: reply?.permits === true,
            ...(reply?.steps === true ? { steps: true } : {}),
            ...(reply?.tasks === true ? { tasks: true } : {}),
            ...(reply?.hand === true ? { hand: true } : {}),
            ...(reply?.cmds === true ? { cmds: true } : {}),
            ...(reply?.cpu === true ? { cpu: true } : {}),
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
const waitOnce = async ($: EngineInterface, home: string, bundleId: string): Promise<WaitReply> => {
  try {
    const fetched: Promise<WaitReply> = $.http
      .fetch('http://localhost/v1/wait', { method: 'GET', socketPath: socketPath(home, bundleId) })
      .then(
        r => (r.status === 200 ? parseWaitReply(r.text) : 'bad'),
        () => 'bad' as const,
      )
    return await new Promise<WaitReply>(resolve => {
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

// The session's CPU time (CPU_SCRIPT, whose perl is a child of the claude process), read at most once per HEARTBEAT_MS by
// sendUpdate. $.process.run is called as a method, as in readTty. A failed run, a timeout, a non-zero exit or a line that is not
// three positive integers gives null: no cpu in the update, never 0. at: the wall time of the reading, in ms.
const readCpu = async ($: EngineInterface): Promise<Cpu | null> => {
  try {
    const res = await $.process.run(['/usr/bin/perl', '-e', CPU_SCRIPT], { timeoutMs: CPU_READ_TIMEOUT_MS })
    const line = res.exitCode === 0 ? parseCpuLine(res.stdout) : null
    return line === null ? null : { pid: line.pid, ns: line.ns, at: await $.clock.now() }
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

// The engine's report of the tab's focus arrived: kept as one word; the first word that says focused or blurred ends the use of
// the start read. A change of the word asks for a send, for a session in Apple's Terminal only (once its tty read has resolved). Nothing is logged.
const noteFocus = ($: EngineInterface, ctx: Ctx, value: unknown): void => {
  const f = ctx.focus
  const r = focusReport({ engine: f.engine, start: f.start }, value, f.apple)
  f.engine = r.kept.engine
  f.start = r.kept.start
  if (r.send) kick($, ctx)
}

// Once in a load of the module, after an app first answers a session in a terminal: the tty read (shared with the click's), and
// only for Apple's Terminal (the tty is known) the engine's word and, when that is not yet focused or blurred, one read of which
// tab is in front. A failed read leaves no word; a word that arrives sends once.
const startFocus = async ($: EngineInterface, ctx: Ctx): Promise<void> => {
  try {
    const tty = await (ctx.wait.tty ??= readTty($))
    ctx.focus.apple = tty !== null
    if (tty === null || ctx.closed) return
    const f = ctx.focus
    if (f.engine !== 'unknown') {
      f.start = null
      kick($, ctx)
      return
    }
    let answer: unknown
    try {
      answer = (await $.state.get({ plugin: 'engine', key: 'focus' })).value
    } catch {
      answer = undefined
    }
    // a word that arrived while the get was pending wins over its answer
    const step = startAfterGet(f.engine, answer)
    if (step.step === 'ignore') return
    if (step.step === 'take') {
      f.engine = step.word
      f.start = null
      kick($, ctx)
      return
    }
    const res = await $.process.run(FRONT_ARGV, { timeoutMs: TTY_READ_TIMEOUT_MS })
    const word = res.exitCode === 0 ? parseFrontLine(res.stdout, tty) : null
    if (word === null || ctx.closed || f.engine !== 'unknown') return
    f.start = word
    kick($, ctx)
  } catch {
    // no word from the start read: nothing is sent until the engine reports a change
  }
}

// A tap on the phone's handoff button reached this session's wait loop with an id. One at a time. In the one-at-a-time section:
// nothing happens unless the id is the one held and the offer, read again here, still stands; a late, repeated or earlier
// handoff's id ends here. Where the id is the one held but the offer no longer stands (background work began), a new id takes
// its place (the app spent the old one) and nothing is submitted. Else the id is taken out of memory, and outside the section
// (the mod's own session.end hook takes it) the conversation is cleared with $.session.load, never with the slash command's own call (the load
// refuses under a turn, where the command would queue behind it and clear its work) and then the one word HANDOFF_GO_TEXT is
// submitted as the user's. A load that is refused or vetoed submits nothing and a new id is offered; a refused submit leaves
// a cleared, idle session and no id. Nothing is logged and nothing rejects.
const runHandoff = async ($: EngineInterface, ctx: Ctx, id: string): Promise<void> => {
  const h = ctx.hand
  if (ctx.closed || h.running) return
  h.running = true
  try {
    const act = await serial(ctx, async () => {
      if (h.id === null || h.id !== id) return false
      const snap = await getSnap($, ctx)
      const nowS = Math.floor(learnClock(ctx, await $.clock.now()) / 1000)
      const sessionId = await $.session.id()
      if (offerNow(ctx, snap, nowS, h.id)) {
        h.id = null
        return true
      }
      h.id = snap.handoff === true && h.queued ? handoffIdOf({ sessionId, nowS, counter: (h.counter += 1) }) : null
      return false
    })
    if (!act) return
    let loaded: unknown
    try {
      loaded = await $.session.load({ messages: [] })
    } catch {
      loaded = undefined
    }
    if (typeof loaded !== 'object' || loaded === null || !('id' in loaded)) {
      // Nothing was cleared: if the offer stands again but for an id, a new one is made and sent
      const again = await serial(ctx, async () => {
        const snap = await getSnap($, ctx)
        const nowS = Math.floor(learnClock(ctx, await $.clock.now()) / 1000)
        const next = handoffIdOf({ sessionId: await $.session.id(), nowS, counter: (h.counter += 1) })
        if (!h.queued || h.id !== null || !offerNow(ctx, snap, nowS, next)) return false
        h.id = next
        return true
      })
      if (again) kick($, ctx)
      return
    }
    await $.prompt.submit({ text: HANDOFF_GO_TEXT, asUser: true })
  } catch {
    // a rejected submit leaves a cleared session with no id; nothing more is tried
  } finally {
    h.running = false
  }
}

// Whether the offer stands now for this id: the snapshot, what the last send read of the session (ctx.run) and the asks; the
// tty is Terminal's, since only the wait loop of such a session reaches a handoff
const offerNow = (ctx: Ctx, snap: UsageFeedSnap, nowS: number, id: string): boolean => {
  const a = asksToSend(ctx.asks, snap, nowS)
  return handoffOffer({
    id,
    snap,
    asksOpen: a.main !== null || Object.keys(a.agents).length > 0,
    interactive: snap.interactive !== false,
    surface: ctx.run?.surface ?? null,
    version: ctx.run?.version,
    tty: true,
  })
}

// A change of what a command's update carries (the hold, the remote mark): sent at once, but only where an app takes commands,
// so that an app that does not gets no more updates than before
const kickCmds = ($: EngineInterface, ctx: Ctx): void => {
  if (ctx.wire.cmds.size > 0) kick($, ctx)
}

// The time ms from now, as a promise
const pause = ($: EngineInterface, ms: number): Promise<void> =>
  new Promise<void>(resolve => {
    $.clock.after(ms, () => resolve())
  })

// A stop's act, after its serial section (runCommand). A guard goes up first (noteTurnStart): until STOP_TEXT's own turn starts,
// or its submit settles, or a prompt of his own comes (noteCmdPrompt), every main turn that starts with other text is aborted:
// the turn of a prompt of the mod's own that pended, and the turn a background command's notice starts (an abort moves a running
// command to the background, and when that command ends soon after, its notice starts a new turn in which the model carries on).
// Then the main turn is aborted if one ran (the id the section read), and the stop waits in spans of STOP_WAIT_MS, at most
// STOP_WAIT_ROUNDS: after each, a main turn still held (one whose turn.complete has not come, as when a guard's abort did not take)
// is aborted again, awaited, and another span follows; a span with no turn started and none held ends the wait. STOP_TEXT then
// goes as the user's, with the default wait. With no main turn (background work only) STOP_TEXT goes at once. A guard taken down
// before then by a prompt of his own or the session's end sends no STOP_TEXT: he has taken the session over. The guard stays up
// at most twice STOP_WAIT_ROUNDS spans from when it goes up, so an abort or a submit that never settles cannot hold it: the limit
// marks it expired, which ends the wait and its aborts, while a prompt of his own or the session's end can still take it down
// and so hold STOP_TEXT back. An abort that rejects goes on: the
// turn may have ended by itself, and the stop prompt is still wanted. The guard's own aborts are not awaited; one that rejects is
// let go (the next span's check catches a turn it left running).
const stopAct = async ($: EngineInterface, ctx: Ctx, turn: string | null): Promise<void> => {
  const c = ctx.cmd
  const guard: Guard = {
    abort: turnId => {
      void Promise.resolve()
        .then(() => $.turn.abort({ turnId }))
        .catch(() => undefined)
    },
    n: 0,
    expired: false,
  }
  c.guard = guard
  const limit = $.clock.after(2 * STOP_WAIT_MS * STOP_WAIT_ROUNDS, () => {
    guard.expired = true
  })
  try {
    if (turn !== null) {
      try {
        await $.turn.abort({ turnId: turn })
      } catch {
        // the turn may have ended already
      }
      for (let round = 0; round < STOP_WAIT_ROUNDS; round += 1) {
        const seen = guard.n
        await pause($, STOP_WAIT_MS)
        if (c.guard !== guard || guard.expired) break
        const held = c.turn
        if (held === null && guard.n === seen) break
        if (held !== null) {
          try {
            await $.turn.abort({ turnId: held })
          } catch {
            // as above
          }
        }
      }
    }
    if (c.guard !== guard) return
    await $.prompt.submit({ text: STOP_TEXT, asUser: true })
  } finally {
    limit.cancel()
    if (c.guard === guard) c.guard = null
  }
}

// A tap on the phone's command button reached this session's wait loop with a word and an id. In the one-at-a-time section, in
// this order and awaiting only the reads: an id that is not the one held ends here (nothing changes, nothing is sent, and one
// line goes to Claude Code's debug log); else the id
// is spent (the next is made at the next send); the word is looked up in the table (commandAction) and, if it refuses, a send
// follows, with a debug line of the state read, and that is all; if it acts, the act gets a number and the slot, the id is kept as the one acted on (cdone), the hold
// is set as the word says (set here, not in the act, so that a stop that comes meanwhile cannot be turned back), and a send
// follows, carrying the new id, the flags and cdone. The act itself runs after the section, not awaited by the wait loop:
// a prompt (the word's constant, as the user's, entering the turn while one runs), a slash command, or a stop (stopAct). When it
// settles, resolved or rejected, the slot is cleared in a section of its own, but only while it still holds that act's number;
// a rejected act is not retried, and a word that acts gets no debug line. A remote command that resolved sets the remote mark.
const runCommand = async ($: EngineInterface, ctx: Ctx, word: CommandWord, id: string): Promise<void> => {
  if (ctx.closed) return
  const c = ctx.cmd
  let act: { n: number; turn: string | null } | null
  try {
    act = await serial(ctx, async () => {
      const snap = await getSnap($, ctx)
      const nowS = Math.floor(learnClock(ctx, await $.clock.now()) / 1000)
      if (c.cid === null || c.cid !== id) {
        $.ui.log(`command refused: ${word}, id ${id}: ${c.cid === null ? 'no id is held' : `the held id is ${c.cid}`}`, { to: 'debug' })
        return null
      }
      c.cid = null
      const state: CmdState = {
        turnRuns: c.turn !== null,
        background: snap.background === true,
        ask: asksToSend(ctx.asks, snap, nowS).main !== null,
        hold: c.hold,
        remote: c.remote,
        pending: c.pending?.word ?? null,
      }
      if (commandAction(word, state) !== 'act') {
        kick($, ctx)
        $.ui.log(`command refused: ${word}, id ${id}: turnRuns=${state.turnRuns} background=${state.background} ask=${state.ask} hold=${state.hold} remote=${state.remote} pending=${state.pending ?? 'none'}`, { to: 'debug' })
        return null
      }
      const n = (c.acts += 1)
      c.pending = { word, n }
      c.cdone = id
      c.hold = holdAfter(word, c.hold)
      c.stopStands = stopStandsAfter(word, c.stopStands)
      kick($, ctx)
      return { n, turn: c.turn }
    })
  } catch {
    return
  }
  if (act === null) return
  const mine = act
  let remoteOn = false
  try {
    if (word === 'stop') await stopAct($, ctx, mine.turn)
    else if (isPromptWord(word)) await $.prompt.submit(promptArgs(word, mine.turn !== null))
    else if (isRunWord(word)) {
      await $.command.run({ command: COMMAND_RUNS[word] })
      remoteOn = word === 'remote'
    }
  } catch {
    // a rejected act is not retried
  }
  try {
    const changed = await serial(ctx, async () => {
      let did = false
      if (remoteOn && !c.remote) {
        c.remote = true
        did = true
      }
      if (c.pending !== null && c.pending.n === mine.n) {
        c.pending = null
        did = true
      }
      return did
    })
    if (changed) kick($, ctx)
  } catch {
    // the next change or heartbeat sends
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
      else if (typeof answer === 'object') {
        if (answer.kind === 'cmd') void runCommand($, ctx, answer.word, answer.id)
        else void runHandoff($, ctx, answer.id)
      }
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
    const snap = await getSnap($, ctx)
    const next = { ...snap, seq: snap.seq + 1 }
    await $.state.set(SNAP, next)
    ctx.snap = next
    pruneAsks(ctx.asks, next)
    return next
  })

type WireKind = 'legacy' | 'full' | 'answers' | 'permits'
// An app a wait for an answer polls stays on the answers wire while that wait goes on, whatever a send in between got
// back (an error, a timeout, a non-200): to the app, a question that comes without its id is the id withdrawn, and it
// answers the wait's GET gone. So one send that fails must not take the id off the next one; the wait's own fetch ends it.
// The same for a permit's wait: its app stays on the permits wire.
const wireKindOf = (ctx: Ctx, id: string): WireKind => {
  const polled = ctx.answer?.polled.has(id) === true
  if (ctx.wire.permits.has(id) || (polled && ctx.answer?.kind === 'permit')) return 'permits'
  return ctx.wire.answers.has(id) || polled ? 'answers' : ctx.wire.full.has(id) ? 'full' : 'legacy'
}

// Each app gets the text for its own wire: textFor is called at most once per wire and per answer of whether the app asks for
// the step, of whether it takes the task table, of whether it takes the handoff's id, of whether it takes commands and of whether
// it takes the CPU reading, so at most one hundred and twenty-eight texts are built.
// kinds: each candidate's wire, when the caller has read them already (sendUpdate, which notes what it sent in full)
const sendAll = async (
  $: EngineInterface,
  ctx: Ctx,
  textFor: (kind: WireKind, steps: boolean, hand: boolean, cmds: boolean, tasks: boolean, cpu: boolean) => string,
  kinds: WireKind[] = ctx.candidates.map(id => wireKindOf(ctx, id)),
  steps: boolean[] = ctx.candidates.map(id => ctx.wire.steps.has(id)),
  hands: boolean[] = ctx.candidates.map(id => ctx.wire.hands.has(id)),
  cmds: boolean[] = ctx.candidates.map(id => ctx.wire.cmds.has(id)),
  tasks: boolean[] = ctx.candidates.map(id => ctx.wire.tasks.has(id)),
  cpus: boolean[] = ctx.candidates.map(id => ctx.wire.cpus.has(id)),
): Promise<Result[]> => {
  const home = await $.env.get('HOME')
  if (typeof home !== 'string' || home === '') return []
  const texts = new Map<string, string>()
  const textOf = (kind: WireKind, withSteps: boolean, withHand: boolean, withCmds: boolean, withTasks: boolean, withCpu: boolean): string => {
    const key = `${kind}:${withSteps}:${withHand}:${withCmds}:${withTasks}:${withCpu}`
    let t = texts.get(key)
    if (t === undefined) {
      t = textFor(kind, withSteps, withHand, withCmds, withTasks, withCpu)
      texts.set(key, t)
    }
    return t
  }
  return Promise.all(ctx.candidates.map((id, i) => post($, home, id, textOf(kinds[i] ?? 'legacy', steps[i] === true, hands[i] === true, cmds[i] === true, tasks[i] === true, cpus[i] === true))))
}

// What each app's reply to a send says about its wire: full only after a 200 that said {"asks":2} or more, answers only
// after one that said {"asks":3} or more. Returns whether an app turned full, and whether one turned answers, that was not
// before, and none of those had a send of full text fail in the last HEARTBEAT_MS. An app whose 200 reply does not say
// answers also leaves the apps a wait polls (answer.polled); a send with no such reply at all leaves it there.
// permits only after a 200 that said {"asks":4} or more; an app whose 200 reply does not say so leaves the apps a
// permit's wait polls.
// cmds: the id, cdone and the flags go only to an app whose reply says it takes them; it also returns whether an app has just said so.
const learnWire = (ctx: Ctx, results: Result[], sentFull: boolean[], nowMs: number): { full: boolean; answers: boolean; permits: boolean; cmds: boolean } => {
  let flipped = false
  let cmdsFlipped = false
  let answersFlipped = false
  let permitsFlipped = false
  ctx.candidates.forEach((id, i) => {
    const r = results[i]
    if (r === undefined) return
    const full = r.status === 200 && r.asks === true
    const answers = full && r.answers === true
    // The step is asked for by its own word, whatever the asks level: this reply says it or the app is taken off the set
    if (r.status === 200 && r.steps === true) ctx.wire.steps.add(id)
    else ctx.wire.steps.delete(id)
    // The task table is sent only to an app whose reply says it takes it
    if (r.status === 200 && r.tasks === true) ctx.wire.tasks.add(id)
    else ctx.wire.tasks.delete(id)
    // The CPU reading is read and sent only while an app's reply says it takes it
    if (r.status === 200 && r.cpu === true) ctx.wire.cpus.add(id)
    else ctx.wire.cpus.delete(id)
    // The handoff's id is sent only to an app whose reply says it takes it
    if (r.status === 200 && r.hand === true) ctx.wire.hands.add(id)
    else ctx.wire.hands.delete(id)
    // The command id is sent only to an app whose reply says it takes it
    if (r.status === 200 && r.cmds === true) {
      if (!ctx.wire.cmds.has(id)) {
        ctx.wire.cmds.add(id)
        cmdsFlipped = true
      }
    } else ctx.wire.cmds.delete(id)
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
    if (answers && r.permits === true) {
      if (!ctx.wire.permits.has(id)) {
        ctx.wire.permits.add(id)
        const failed = ctx.wire.failedAt.get(id)
        if (failed === undefined || nowMs - failed >= HEARTBEAT_MS) permitsFlipped = true
      }
    } else {
      ctx.wire.permits.delete(id)
      if (r.status === 200 && ctx.answer?.kind === 'permit') ctx.answer.polled.delete(id)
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
  return { full: flipped, answers: answersFlipped, permits: permitsFlipped, cmds: cmdsFlipped }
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
  const nowMs = learnClock(ctx, await $.clock.now())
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
  const usage = await $.session.usage()
  // When this mod first saw each limit figure (nextReadings), kept in the snapshot so that a reload of the mod keeps the
  // times, and written, as bump writes, only when a figure changed (or at a snapshot's first look). Should the write fail,
  // the figures go without a time
  let readings: Readings = {}
  try {
    readings = await serial(ctx, async () => {
      const s = await getSnap($, ctx)
      const held = readingsOf(s.readings)
      const next = nextReadings(held, usage.rateLimits, Math.floor(nowMs / 1000))
      if (held !== undefined && sameReadings(held, next)) return next
      const written = { ...s, readings: next }
      await $.state.set(SNAP, written)
      ctx.snap = written
      return next
    })
  } catch {
    readings = {}
  }
  // Whether this conversation has had a task table: kept in the snapshot (tasksHad), so that what empties the table later (no
  // app asking any more, a reload of the mod, a body over its limit) does not make it a session that never had one; written once,
  // as readings is; afterClear forgets it. Should the write fail, this send still counts the table as had
  let tasksHad = snap.tasksHad === true
  if (!tasksHad && ctx.pp.tasks !== null) {
    tasksHad = true
    try {
      await serial(ctx, async () => {
        const s = await getSnap($, ctx)
        if (s.tasksHad === true) return
        const written = { ...s, tasksHad: true }
        await $.state.set(SNAP, written)
        ctx.snap = written
      })
    } catch {
      // the next send writes it
    }
  }
  const record = buildRecord({
    nowMs,
    sessionId,
    root,
    model,
    version,
    usage,
    readings,
    title: snap.title,
    effort: snap.effort,
  })
  const nowS = Math.floor(nowMs / 1000)
  const sentAsks = asksToSend(ctx.asks, snap, nowS)
  const surface = surfaceOf(entrypoint, surfaces, background)
  ctx.run = { surface, version }
  // The handoff's id is offered while the snapshot, the session and the tty allow it (handoffOffer). The tty is read once, and
  // only where an id is held.
  // Whether this tab is the one in front: only for Apple's Terminal (the tty read, started by startFocus, says so), and only
  // once that read has been started
  const focus = focusToSend(surface, { started: ctx.wait.tty !== null, tty: ctx.wait.tty !== null ? await ctx.wait.tty : null }, ctx.focus)
  const ttyOk = ctx.hand.id !== null && snap.handoff === true && (await (ctx.wait.tty ??= readTty($))) !== null
  const hid =
    handoffOffer({ id: ctx.hand.id, snap, asksOpen: sentAsks.main !== null || Object.keys(sentAsks.agents).length > 0, interactive, surface, version, tty: ttyOk }) ? ctx.hand.id : null
  // The command id: made here, when it is offered and none is held (the session is interactive, in a terminal, Claude Code 2.1.341
  // or later, Terminal's tty, no ask open, and an app takes commands), and none while any of that does not hold. Nothing is awaited
  // from the check to the body, so that no replacement slips in between. Whatever replaces it (a turn's start or end, a question,
  // a clear, a tap) leaves none, and the send that follows makes the next.
  const cmdTty = ctx.wire.cmds.size > 0 && (await (ctx.wait.tty ??= readTty($))) !== null
  // The session's CPU time, for the apps whose reply said "cpu": read at most once per HEARTBEAT_MS, the reading reused by the
  // sends between, and none (no perl run) while no app says it; a failed read leaves it out. The time of the last try stays when
  // no app asks (a failed send empties the set), so that the next one to ask starts no read sooner; a clock set back reads again
  if (ctx.wire.cpus.size > 0 && (ctx.cpu.triedAt === null || nowMs < ctx.cpu.triedAt || nowMs - ctx.cpu.triedAt >= HEARTBEAT_MS)) {
    const ends = ctx.ends
    ctx.cpu = { cpu: await readCpu($), triedAt: nowMs }
    // The session ended or was cleared meanwhile: its end is sent, and nothing of it goes after that
    if (ctx.ends !== ends) return
  }
  const cpuNow = ctx.cpu.cpu
  // The asks as they stand now (the awaits above let a question open), read from the latest snapshot
  const asksNow = asksToSend(ctx.asks, ctx.snap ?? snap, nowS)
  const cmdOffered =
    cmdTty && commandOffered({ asksOpen: asksNow.main !== null || Object.keys(asksNow.agents).length > 0, interactive, surface, version, tty: cmdTty })
  if (!cmdOffered) ctx.cmd.cid = null
  else ctx.cmd.cid ??= commandIdOf({ sessionId, nowS, counter: (ctx.cmd.counter += 1) })
  const cid = ctx.cmd.cid
  const cdone = ctx.cmd.cdone
  const cflags = cflagsOf(ctx.cmd)
  // The step and the prompt's progress, for the apps whose reply said "steps"; none are worked out while none asks
  const progress = asked(ctx) ? progressOf(ctx.pp, snap, nowS) : { step: null, prompt: null }
  // Each body is built once per answer of whether the app asks for the step, takes the handoff's id and takes commands
  const tabs = ctx.reader.asked ? ctx.reader.tabs : null
  const built = new Map<string, Update>()
  const tasksOut = ctx.pp.tasks === null ? null : { text: ctx.pp.tasks.text, at: Math.floor(ctx.pp.tasks.at / 1000) }
  const buildFor = (withSteps: boolean, withHand: boolean, withCmds: boolean, withTasks: boolean, withCpu: boolean): Update => {
    const key = `${withSteps}:${withHand}:${withCmds}:${withTasks}:${withCpu}`
    let u = built.get(key)
    if (u === undefined) {
      u = buildUpdate(snap, interactive, record, nowS, READS_TABS, tabs, ctx.update.result, {
        asks: sentAsks,
        surface,
        focus,
        ...(withSteps ? { step: progress.step, prompt: progress.prompt } : {}),
        ...(withHand && hid !== null ? { hid } : {}),
        ...(withCmds ? { cid, cdone, cflags } : {}),
        // tasks_on only while this session's /usage-feed-tasks is served here and the conversation has had no table: the app
        // shows its hint on false, so a session that has had one, or that cannot be given the command, sends none
        ...(withTasks && ctx.tasksCmd && !tasksHad ? { tasksOn: snap.tasksPrompt === true } : {}),
        ...(withTasks && tasksOut !== null && tasksOut.at > 0 ? { tasks: tasksOut } : {}),
        ...(withCpu && cpuNow !== null ? { cpu: cpuNow } : {}),
      })
      built.set(key, u)
    }
    return u
  }
  // Each app gets the text for its wire (updateText): full question text only after its reply said it takes it
  let dropped = false
  const kinds = ctx.candidates.map(id => wireKindOf(ctx, id))
  const sentFull = kinds.map(kind => kind !== 'legacy')
  const results = await sendAll(
    $,
    ctx,
    (kind, withSteps, withHand, withCmds, withTasks, withCpu) => {
      const t = updateText(buildFor(withSteps, withHand, withCmds, withTasks, withCpu), kind === 'permits' ? WIRE_PERMITS : kind === 'answers' ? WIRE_ANSWERS : kind === 'full' ? WIRE_FULL : WIRE_LEGACY)
      dropped = dropped || t.droppedTabs
      return t.text
    },
    kinds,
  )
  if (dropped) ctx.tabsDropped += 1
  // An app that has just said it takes full text, while a question over 300 units waits: send again at once, in full
  // (or an app that has just said it serves answers, while the main thread's answerable question waits without its id sent;
  // or one that has just said it takes permits, while the main thread's permit waits without its text and id sent)
  const learned = learnWire(ctx, results, sentFull, learnClock(ctx, await $.clock.now()))
  // No app asks any more (or none yet): the calls, the agents, the percentage and `known` are emptied
  if (!asked(ctx)) clearUnasked(ctx.pp)
  if (
    (learned.full && hasLongQuestion(sentAsks)) ||
    (learned.answers && sentAsks.main?.kind === 'question' && sentAsks.main.id !== undefined) ||
    (learned.permits && sentAsks.main?.kind === 'permission' && sentAsks.main.id !== undefined) ||
    learned.cmds
  )
    kick($, ctx)
  // The ask is the latest send's: true when any candidate's 200 said so, false after a send in which none did
  if (!ctx.closed) setAsk($, ctx, results.some(x => x.ask === true))
  const token = results.find(x => x.update !== undefined)?.update
  if (token !== undefined) void runUpdate($, ctx, token)
  void startWaits($, ctx, results)
  // The first answer of an app to a session in a terminal: the start of the tab-in-front word, once in a load of the module
  if (surface === 'terminal' && !ctx.focus.begun && results.some(x => x.status === 200)) {
    ctx.focus.begun = true
    void startFocus($, ctx)
  }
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

// Whether the session was at rest at the entry of a main-thread classic.UserPromptSubmit hook, before that hook's next(e)
// and before its word turns busy: what the mod's own last snapshot noted, never session.state (which has turned busy by
// then). Taken by the next row at the door `prompt`, or a typed slash command's at the door `command` (noteRow), or by a
// prompt that did not enter (takeDropped). Never fails the event. It makes no `$` call: the flag is
// what the mod's own snapshots noted (restedAtLastSnap), and a $.state read would give this dispatch's one moment, not
// what the hooks running beside it have written. The updates queued before the entry land first.
const noteRestAtEntry = async (ctx: Ctx, e: unknown): Promise<void> => {
  try {
    if (agentOf(e) !== undefined) return
    await serial(ctx, async () => undefined)
    ctx.pp.restAtEntry = restedAtLastSnap(ctx.pp)
  } catch {
    // as observe
  }
}

export const register: Register = (on, options) => {
  // The install option tasksDefault: each session but a scripted run starts with /usage-feed-tasks on, unless it has set it
  // itself
  const tasksDefault = tasksDefaultOn(options.tasksDefault)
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
    focus: { engine: 'unknown', start: null, begun: false, apple: false },
    wire: { full: new Set(), answers: new Set(), permits: new Set(), steps: new Set(), tasks: new Set(), hands: new Set(), cmds: new Set(), cpus: new Set(), failedAt: new Map() },
    cpu: { cpu: null, triedAt: null },
    ends: 0,
    monitorIds: new Set(),
    asks: new Map(),
    run: null,
    answer: null,
    askCounter: 0,
    pp: emptyProgress(),
    hand: emptyHand(),
    pause: emptyPause(),
    cmd: emptyCmd(),
    skewMs: 0,
    tasksCmd: false,
    snap: null,
  }

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      ctx.closed = false
      // The command that turns the task-table prompt on and off; a name the engine refuses leaves it unregistered
      try {
        await $.command.register({ name: 'usage-feed-tasks', description: 'Show this session\'s task table on your iPhone: on or off', argumentHint: 'on | off' })
        ctx.tasksCmd = true
      } catch {
        ctx.tasksCmd = false
      }
      await update($, ctx, snap => (snap.interactive === e.isInteractive ? null : { ...snap, interactive: e.isInteractive }))
      // With tasksDefault on, the flag is set before the first send and before the first prompt is composed, as an `on`
      // typed before the first prompt sets it; only where the command is served, the session is no scripted run
      // (scriptedRun) and it has never set the flag
      if (tasksDefault && ctx.tasksCmd && !scriptedRun(e.isInteractive, await $.env.get('CLAUDE_CODE_ENTRYPOINT')))
        await update($, ctx, applyTasksDefault)
      ensureTimer($, ctx)
      kick($, ctx)
    } catch {
      // as observe
    }
    return r
  })
  // The engine's own report of whether this session's tab is the one in front. A state.set hook can hold or change the value,
  // so it is not async, awaits nothing, does its own work in a try and passes the event on unchanged as its last line. The
  // registration is in a try: an engine that refuses it leaves the mod as it was.
  try {
    on('state.set', { plugin: 'engine', key: 'focus' }, ($, e, next) => {
      try {
        noteFocus($, ctx, e.value)
      } catch {
        // a note must not fail the event
      }
      return next(e)
    }).catch((_, e, next) => next(e))
  } catch {
    // no focus word from the engine
  }
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    await observe($, ctx, titleStep(e.session_title))
    kick($, ctx)
    return r

  }).catch((_, e, next) => next(e))
  on('classic.UserPromptSubmit', async ($, e, next) => {
    await noteRestAtEntry(ctx, e)
    const r = await next(e)
    await observe($, ctx, steps(titleStep(r.sessionTitle ?? e.session_title), handWordStep(ctx, agentOf(e), 'busy'), wordStep(agentOf(e), 'busy')))
    return r

  }).catch((_, e, next) => next(e))
  on('classic.PostToolUse', async ($, e, next) => {
    // A tool that ran after a Stop: a Stop hook sent the turn on, so its end is still to come
    if (agentOf(e) === undefined) ctx.pause.stopSeen = false
    // The question was answered or ended, or the permit's tool has run: the wait for the phone ends (noted before any await)
    stopOnTool(ctx, e)
    // Noted before any await, so the Stop that follows this call finds it
    try {
      const id = monitorTaskId(e)
      if (id !== null) keepMonitorId(ctx.monitorIds, id)
    } catch {
      // as observe
    }
    // A Bash call of the main thread whose output holds the user's hook's line: the mark, a yes or no and nothing of the output
    try {
      if (queuedMark(e)) ctx.hand.queued = true
    } catch {
      // as observe
    }
    // The call closes (a second way; the result row is the first)
    try {
      closeCall(ctx.pp, (e as { tool_use_id?: unknown }).tool_use_id, ppNow(ctx))
    } catch {
      // as observe
    }
    await observe($, ctx, steps(effortStep(e), toolWordStep(ctx, agentOf(e), e.tool_name)))
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.PostToolUseFailure', async ($, e, next) => {
    if (agentOf(e) === undefined) ctx.pause.stopSeen = false
    stopOnTool(ctx, e)
    try {
      closeCall(ctx.pp, (e as { tool_use_id?: unknown }).tool_use_id, ppNow(ctx))
    } catch {
      // as observe
    }
    await observe($, ctx, toolWordStep(ctx, agentOf(e), e.tool_name))
    return next(e)

  }).catch((_, e, next) => next(e))
  // The hooks beneath run first (next), then, for the main thread's answerable AskUserQuestion on a terminal session of
  // Claude Code 2.1.337 or later, with an app that serves answers, this waits for the person's answer from the phone: one
  // GET /v1/answer/<id> after another, each held by the app up to 25 s, for two hours at most. The terminal's dialog stays
  // up meanwhile and an answer there wins; a hook that waits is not told (measured), so the stops are the other hooks'
  // (stopAnswer). It answers only with a pick that fits the question's own options (answersFrom); every other end returns
  // what the hooks beneath returned. While it waits, each app it asks keeps getting the question with its id (wireKindOf).
  // A permit (permitOf: the main thread's request of a listed tool, shown whole) waits the same way, with an app that
  // takes permits ("asks":4): {"allow":true} returns allow for this one call and nothing else (no changed input, no rule,
  // no mode); {"allow":false} returns deny with a fixed message and no interrupt. Its wait also ends when its own tool has
  // run or failed (stopOnTool): that is how a Yes at the terminal is learnt. A subagent's request never waits: the Mac
  // shows no dialog while a hook waits on one (measured).
  on('classic.PermissionRequest', async ($, e, next) => {
    const agent = agentOf(e)
    let entry: Answering | null = null
    let permit: Permit | null = null
    if (agent === undefined) {
      // A tool asked after a Stop: a Stop hook sent the turn on
      ctx.pause.stopSeen = false
      // A new request of the main thread ends the wait for the last one
      stopAnswer(ctx)
      ctx.answer = null
      try {
        const question = e.tool_name === 'AskUserQuestion' && answerableAsk(e.tool_input)
        const found = question ? null : permitOf(e)
        if (question || found !== null) {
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
              questions: question ? (e.tool_input as { questions?: unknown }).questions : [e.tool_name, e.tool_input],
            })
            entry = { id, stopped: false, polled: new Set(), kind: question ? 'question' : 'permit', key: question ? '' : permitKey(e.tool_name, e.tool_input) }
            permit = found
            ctx.answer = entry
          }
        }
      } catch {
        // no id: the request is not answered from the phone
        entry = null
        permit = null
        ctx.answer = null
      }
    }
    await observe($, ctx, steps(effortStep(e), handWordStep(ctx, agent, 'waiting'), cmdWordStep(ctx, agent, 'waiting'), wordStep(agent, 'waiting'), askStep(ctx, agent, e, entry?.id, permit)))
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
      // A permit is asked only of apps that take permits: one that serves answers alone was never given its id, would
      // say gone, and so end the wait
      const serving = mine.kind === 'permit' ? ctx.wire.permits : ctx.wire.answers
      // Each polled app has at most one fetch in flight (pending), kept across turns of the loop: the first to settle is
      // looked at and the others go on. A pick (for a permit, an allow or a deny) answers the request. An app whose fetch
      // gives anything else (a refusal, a non-200, gone, a {} back at once, the other kind, picks that do not fit) is
      // dropped and the wait goes on with the others; a {} held a second or more asks that app again
      type Settled = { app: string; t1: number; reply: ReturnType<typeof parseAnswerReply> }
      const pending = new Map<string, Promise<Settled>>()
      const dropped = new Set<string>()
      while (typeof home === 'string' && home !== '') {
        for (const id of ctx.candidates) if (serving.has(id)) mine.polled.add(id)
        const now = ctx.candidates.filter(id => serving.has(id))
        const apps = (now.length > 0 ? now : ctx.candidates.filter(id => mine.polled.has(id))).filter(id => !dropped.has(id))
        if (mine.stopped || ctx.closed || next.signal.aborted || apps.length === 0 || answerWaitOver(t0, await $.clock.now())) break
        // The fetch is awaited as it is, never raced against a timer: a timer's time counts against the hook's 10 s, a
        // fetch's does not (measured); each app's fetch gives its parsed reply, a refusal or a non-200 gives 'bad'
        for (const app of apps) {
          if (pending.has(app)) continue
          const t1 = await $.clock.now()
          pending.set(
            app,
            $.http.fetch(`http://localhost/v1/answer/${mine.id}`, { method: 'GET', socketPath: socketPath(home, app), timeoutMs: ANSWER_FETCH_TIMEOUT_MS }).then(
              (res): Settled => ({ app, t1, reply: res.status === 200 ? parseAnswerReply(res.text) : { kind: 'bad' } }),
              (): Settled => ({ app, t1, reply: { kind: 'bad' } }),
            ),
          )
        }
        const { app, t1, reply } = await Promise.race([...pending.values()])
        pending.delete(app)
        if (reply.kind === 'none' && (await $.clock.now()) - t1 >= 1000) continue
        if (mine.stopped || ctx.closed || next.signal.aborted) break
        if (mine.kind === 'permit') {
          // Only a parsed allow or deny, fetched for this request's id, answers it; a pick or anything else does not
          if (reply.kind === 'permit') {
            // The request is answered: the tool runs or the session goes on, so the main thread is busy (a deny raises no
            // event of its own to say so)
            void observe($, ctx, steps(handWordStep(ctx, undefined, 'busy'), wordStep(undefined, 'busy')))
            return reply.allow ? { decision: { behavior: 'allow' } } : { decision: { behavior: 'deny', message: PERMIT_DENY_MESSAGE } }
          }
        } else if (reply.kind === 'pick') {
          const answers = answersFrom(e.tool_input, reply.pick)
          if (answers !== null) return { decision: { behavior: 'allow', updatedInput: { ...(e.tool_input as object), answers } } }
        }
        dropped.add(app)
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
    // Read before any await: the turn has had its Stop, and whose turn it is, which handStopStep's step empties. A Notify's own
    // turn is not his: it changes alerts, not the request.
    const own = !turnNotHis(ctx.hand) && !ctx.pause.notify
    if (agentOf(e) === undefined) ctx.pause.stopSeen = true
    // A new handoff's id is made over the session's id: read here, only where one could be made
    let handSession = ''
    try {
      if (agentOf(e) === undefined && ctx.hand.queued) handSession = await $.session.id()
    } catch {
      // as observe
    }
    await observe($, ctx, steps(
      effortStep(e),
      // Only the yes or no is kept; nothing of the reply, and nothing of the background work, is stored, logged or sent
      agentOf(e)
        ? () => null
        : steps(wordStep(undefined, 'idle'), handStopStep(ctx, (e as { last_assistant_message?: unknown }).last_assistant_message, handSession), backgroundStep(hasBackground(e, ctx.monitorIds)),
          pausedStep(ctx, prev => pausedAtStop(prev, own, openRowsOf((e as { last_assistant_message?: unknown }).last_assistant_message), ctx.cmd.stopStands))),
    ))
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.StopFailure', async ($, e, next) => {
    if (agentOf(e) === undefined) ctx.pause.stopSeen = true
    // An API error is not paused, but while a stop from the phone stands
    await observe($, ctx, agentOf(e) ? null : steps(wordStep(undefined, 'idle'), pausedStep(ctx, () => ctx.cmd.stopStands)))
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.SubagentStart', async ($, e, next) => {
    const a = agentOf(e)
    // The agent's type, for the step
    try {
      if (a && asked(ctx)) noteAgentStart(ctx.pp, a, (e as { agent_type?: unknown }).agent_type, ppNow(ctx))
    } catch {
      // as observe
    }
    await observe($, ctx, a ? wordStep(a, 'busy') : null)
    return next(e)

  }).catch((_, e, next) => next(e))
  on('classic.SubagentStop', async ($, e, next) => {
    const a = agentOf(e)
    // Its calls and its type go; an id no table holds changes nothing
    try {
      if (a) noteAgentStop(ctx.pp, a, ppNow(ctx))
    } catch {
      // as observe
    }
    await observe($, ctx, a ? wordStep(a, null) : null)
    return next(e)

  }).catch((_, e, next) => next(e))
  // Every turn's end, whatever its reason: main idle, or that agent removed (an Escape on a permission prompt gives
  // only this event, and a stopped agent gets no SubagentStop)
  on('turn.complete', async ($, e, next) => {
    if (!e.agentId) stopAnswer(ctx)
    // A main turn that had no Stop (an Esc, also one on a permission prompt, or a stop from the phone; measured on Claude Code
    // 2.1.353 and 2.1.356: on a normal end the Stop comes first). Read, and the handoff's note of the turn ended, before any await:
    // the row of a prompt that was queued comes right after this event.
    const noStop = !e.agentId && !ctx.pause.stopSeen
    if (noStop) endHandTurn(ctx.hand)
    // The main turn's id is let go and the command id replaced, before any await (noteTurnComplete); the send follows the word below
    try {
      noteTurnComplete(ctx.cmd, e)
    } catch {
      // as observe
    }
    // No call outlives its loop's turn
    try {
      removeLoop(ctx.pp, e.agentId ?? '', ppNow(ctx))
    } catch {
      // as observe
    }
    await observe($, ctx, e.agentId ? wordStep(e.agentId, null) : steps(wordStep(undefined, 'idle'), noStop ? pausedStep(ctx, () => pausedAtNoStop(e.reason, ctx.cmd.stopStands)) : () => null))
    if (!e.agentId) kickCmds($, ctx)
    return next(e)
  })
  // A turn begins: the main turn's id is held (a stop aborts it) and the command id replaced, once per main turn, never per tool
  // call; while a stop's guard is up, a main turn that starts with other text than STOP_TEXT is aborted (noteTurnStart). The busy
  // word is written here too: a prompt typed while a turn ran had its UserPromptSubmit then, and gets none when its own turn starts
  // (measured on Claude Code 2.1.356), so without it a paused session would show paused while it works on that prompt. An observer.
  try {
    on('turn.start', ($, e, next) => {
      try {
        noteTurnStart(ctx.cmd, e)
        notePauseTurn(ctx.pause, e)
        if (!e.agentId) {
          void observe($, ctx, steps(handWordStep(ctx, undefined, 'busy'), wordStep(undefined, 'busy')))
          kickCmds($, ctx)
        }
      } catch {
        // an observer must not fail the event
      }
      return next(e)
    })
  } catch {
    // the engine does not know the event: the mod goes on without commands
  }
  // A prompt of the main thread: only the agent id and the origin's kind are read, for the hold (noteCmdPrompt): his own typing
  // at the Mac ends a stop's hold, any other kind keeps it. The mod's own submits raise none. Of the engine's answer only
  // whether it holds a `drop` string is read (the prompt did not enter), never the string. An observer.
  try {
    on('prompt.submit', async ($, e, next) => {
      // Only a prompt of his ends anything here, so only a drop of his puts anything back
      const his = ownPrompt(e as unknown as { agentId?: unknown; origin?: unknown })
      const before = markPrompt(ctx.cmd, ctx.pause)
      try {
        if (noteCmdPrompt(ctx.cmd, e as unknown as { agentId?: unknown; origin?: unknown })) kickCmds($, ctx)
        // He typed into a Notify's own turn: the turn is his
        if (his) ctx.pause.notify = false
      } catch {
        // an observer must not fail the event
      }
      const r = await next(e)
      // A main prompt that did not enter: the flag its UserPromptSubmit set is taken (takeDropped), and when the session was
      // at rest at that entry the busy word that hook wrote is put back to idle, as no turn.complete will
      try {
        if (!(e as { agentId?: unknown }).agentId && typeof (r as { drop?: unknown }).drop === 'string') {
          // Any drop of a prompt of his puts back what it ended: a plugin may drop it before any UserPromptSubmit (measured), so with no flag
          if (his && undoPrompt(ctx.cmd, ctx.pause, before)) kickCmds($, ctx)
          if (takeDropped(ctx.pp)) await observe($, ctx, steps(wordStep(undefined, 'idle'), pausedStep(ctx, prev => prev)))
        }
      } catch {
        // as observe
      }
      return r
    })
  } catch {
    // the engine does not know the event: a hold then ends only by a word or a clear
  }
  // A slash command: Remote Control turned on, by whoever typed it, is noted as the mark (a command the mod runs itself reaches no
  // hook: its mark is set when its run resolves). An observer.
  try {
    on('command.run', ($, e, next) => {
      try {
        if (isRemoteRun((e as { command?: unknown }).command) && !ctx.cmd.remote) {
          ctx.cmd.remote = true
          kickCmds($, ctx)
        }
      } catch {
        // an observer must not fail the event
      }
      return next(e)
    })
  } catch {
    // the engine does not know the event: the mark is then set only by the mod's own run
  }
  // /usage-feed-tasks on | off: the per-session flag, kept in the snapshot, and one line for the model that says what changed.
  // Answered here only when this mod registered the command; else the event passes on to whatever owns the name.
  // Once the main conversation has made a request (madeRequest, read from its rows), `on` also carries the block itself in
  // its context: a conversation sends its recorded system prompt byte for byte (a resumed one keeps its recorded sections),
  // so the section prompt.compose adds is sent then only from a compaction or a clear. Before the first request the section
  // reaches the model with that request, so `on` sends its note alone. Rows that cannot be read count as a request.
  try {
    on('command.run', { command: 'usage-feed-tasks' }, async ($, e, next) => {
      if (!ctx.tasksCmd) return next(e)
      const arg = tasksArg((e as { args?: unknown }).args)
      if (arg === null) return { text: TASKS_USAGE }
      await update($, ctx, snap => applyTasksPrompt(snap, arg === 'on'))
      if (arg === 'off') return { text: TASKS_OFF_NOTE, context: [TASKS_OFF_NOTE] }
      const rows = await $.session.messages().catch(() => ({ deny: 'unread' }))
      return { text: TASKS_ON_NOTE, context: madeRequest(rows) ? [TASKS_ON_NOTE, WHERE_ARE_YOU_PROMPT] : [TASKS_ON_NOTE] }
    })
  } catch {
    // the engine does not know the event: the command is then not offered
  }
  // While the flag is on, the prompt asks for the task table: one section of the session's system prompt, composed every
  // time, so that a compaction, even one in the middle of a turn, records it. An observer of everything else.
  try {
    on('prompt.compose', async ($, e, next) => {
      const composed = await next(e)
      try {
        const snap = ctx.snap ?? (await $.state.get(SNAP)).value ?? null
        if (snap?.tasksPrompt !== true) return composed
        return { ...composed, sections: [...composed.sections, { id: 'usage-feed:tasks', text: WHERE_ARE_YOU_PROMPT, scope: 'session' as const }] }
      } catch {
        return composed
      }
    })
  } catch {
    // the engine does not know the event: the prompt is then never added
  }
  // The rows the session appends, at the four doors the step and the prompt read: an observer. It notes in a try of its own, calls no
  // `$` and awaits nothing, and returns next(e) as it is. While no app asks it reads nothing of the row's message. It is
  // registered in a try, so that an engine without the event does not stop the mod.
  try {
    on('session.append', { door: ['prompt', 'command', 'response', 'tool-result'] }, (_$, e, next) => {
      try {
        noteRow(ctx.pp, e as unknown as Row, asked(ctx), ppNow(ctx))
      } catch {
        // an observer must not fail the event
      }
      return next(e)
    })
  } catch {
    // the engine does not know the event: the mod goes on without the step
  }
  // The rows at the doors `prompt` and `delivery`, for the handoff's note of whose turn it is: only the door, the kind of origin
  // and the agent id are read. A second registration, so that prompt-progress's is left as it is; an observer.
  try {
    on('session.append', { door: ['prompt', 'delivery'] }, (_$, e, next) => {
      try {
        noteHandRow(ctx.hand, e as unknown as Row)
      } catch {
        // an observer must not fail the event
      }
      return next(e)
    })
  } catch {
    // the engine does not know the event: the mod goes on without the note
  }
  on('session.measure', async ($, e, next) => {
    await observe($, ctx, null)
    kick($, ctx)
    return next(e)
  })
  on('session.end', async ($, e, next) => {
    stopAnswer(ctx)
    // Everything of the step and the prompt goes (a /clear too: a typed prompt is to be seen again)
    clearAll(ctx.pp)
    // The handoff's id, mark and notes go with the session id (a clear gives a new one)
    clearHand(ctx.hand)
    clearPause(ctx.pause)
    // Commands: a clear ends the hold and forgets the id and the one acted on (the remote mark and the slot stay); the end of the
    // session forgets all of it
    try {
      if (e.reason === 'clear' || e.reason === 'resume') clearCmd(ctx.cmd)
      else endCmd(ctx.cmd)
    } catch {
      // as observe
    }
    try {
      const clearing = e.reason === 'clear' || e.reason === 'resume'
      ctx.ends += 1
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
      if (clearing) {
        await update($, ctx, (s, nowS) => afterClear(s, nowS))
        kickCmds($, ctx)
      }
    } catch {
      // the app drops a session whose process has gone
    }
    return next(e)
  })
}
