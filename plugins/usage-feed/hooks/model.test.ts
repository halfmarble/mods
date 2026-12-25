import { expect, mock, test } from 'claude-code/testing'
import { WHERE_ARE_YOU_PROMPT } from './prompt'
import {
  AGENT_BUSY_MAX_AGE_S,
  ANSWER_FETCH_TIMEOUT_MS,
  ANSWER_WAIT_MAX_MS,
  CC_MIN_ANSWER_VERSION,
  WIRE_ANSWERS,
  WIRE_PERMITS,
  PERMIT_CWD_MAX,
  PERMIT_DENY_MESSAGE,
  PERMIT_NEVER,
  PERMIT_TEXT_MAX,
  PERMIT_TOOLS,
  hasRefused,
  permitKey,
  permitOf,
  permitText,
  answerWaitOver,
  answerableAsk,
  answersFrom,
  askIdOf,
  parseAnswerReply,
  versionAtLeast,
  ASK_AGENTS_MAX,
  ASK_LABEL_MAX,
  ASK_OPTIONS_MAX,
  ASK_QUESTION_LEGACY_MAX,
  ASK_QUESTION_MAX,
  ASK_QUESTIONS_MAX,
  BODY_MAX_BYTES_FULL,
  BODY_MAX_BYTES_LEGACY,
  HEARTBEAT_MS,
  MOD_VERSION,
  WIRE_FULL,
  WIRE_LEGACY,
  hasLongQuestion,
  askKey,
  askOf,
  asksToSend,
  cutText,
  pruneAsks,
  keepsQuestion,
  surfaceOf,
  type Ask,
  afterClear,
  applyBackground,
  applyHandoff,
  agentKey,
  agentsToSend,
  applyWord,
  undoPrompt,
  stopStandsAfter,
  pausedAtStop,
  pausedAtNoStop,
  openRowsOf,
  notePauseTurn,
  markPrompt,
  emptyPause,
  applyPaused,
  buildEnd,
  buildRecord,
  buildUpdate,
  candidateIds,
  classifyExit,
  classifyReject,
  emptyInFront,
  emptySnap,
  hasBackground,
  isHandoff,
  isGoHandoff,
  sawQueuedLine,
  queuedMark,
  noteQueued,
  isClaudeGoHandoff,
  finishedOf,
  doneAtStop, turnAtStop, yourTurnOf, standingOf, STAND_ROWS, RESUME_WAIT_MS,
  handoffIdOf,
  handoffOffer,
  handAtStop,
  asksHandoff,
  endHandTurn,
  noteHandRow,
  noteHandWord,
  clearHand,
  emptyHand,
  CC_MIN_HANDOFF_VERSION,
  HANDOFF_GO_TEXT,
  HANDOFF_LINE,
  MOD_NAME,
  type Hand,
  keepMonitorId,
  monitorTaskId,
  MONITOR_IDS_MAX,
  fnv1a64,
  lastPart,
  nextReadings,
  nextTabs,
  marketplaceFailure,
  parseReply,
  parseTitle,
  focusOf,
  focusReport,
  focusToSend,
  startAfterGet,
  parseFrontLine,
  parseTtyLine,
  parseWaitReply,
  selectScript,
  parseUpdateJson,
  parseWindows,
  slowAfter,
  socketPath,
  tabsKey,
  updateRejectCode,
  updateText,
  TABS_SCRIPT,
  FRONT_ARGV,
  TTY_SCRIPT,
  WAIT_RACE_MS,
  UPDATE_MARKETPLACE_ARGV,
  UPDATE_PLUGIN_ARGV,
  REPLY_MAX_BYTES,
  STEP_CALLS_MAX,
  clearAll,
  clearUnasked,
  closeCall,
  emptyProgress,
  isAtRest,
  noteAgentStart,
  noteAgentStop,
  noteRow,
  noteSnap,
  readingsOf,
  sameReadings,
  restedAtLastSnap,
  takeDropped,
  percentOf,
  progressCallOf,
  PROGRESS_CALL_MAX,
  tasksCallOf,
  TASKS_CALL_MAX,
  tasksOf,
  TASKS_OFF_NOTE,
  TASKS_ON_NOTE,
  TASKS_USAGE,
  tasksArg,
  applyTasksPrompt,
  applyTasksDefault,
  scriptedRun,
  tasksDefaultOn,
  madeRequest,
  progressOf,
  removeLoop,
  stepLabel,
  stepOf,
  type Call,
  type Step,
  COMMAND_RUNS,
  COMMAND_WORDS,
  CC_MIN_COMMAND_VERSION,
  CONTINUE_TEXT,
  NOTIFY_TEXT,
  PROMPT_TEXTS,
  QUIET_TEXT,
  STOP_TEXT,
  STOP_WAIT_MS,
  STOP_WAIT_ROUNDS,
  cflagsOf,
  clearCmd,
  commandAction,
  commandIdOf,
  commandOffered,
  emptyCmd,
  endCmd,
  holdAfter,
  isCommandWord,
  isPromptWord,
  isRunWord,
  noteCmdPrompt,
  noteCmdWord,
  noteTurnComplete,
  noteTurnStart,
  promptArgs,
  type Cmd,
  type CmdState,
} from './model'

// Run by `claude plugin test`: the pure functions by plain calls, the hooks and the sender through the kit, whose
// hooks stand for the engine (the clock, the session, the network). The mocked clock moves only when a test moves it.
const NOW = 1_700_000_000_000
const SOCK = '/home/t/Library/Containers/com.halfmarblellc.upmonitor/Data/m.sock'

type Sent = { path: string; body: any; init: any }
type Opts = {
  fetch?: (e: any, sent: Sent[]) => unknown
  surfaces?: unknown[]
  home?: Record<string, string>
  // A snapshot the mod's $.state already holds, as after a reload; the first write of the mod replaces it
  seed?: unknown
  // The answer to each $.process.run (osascript); a throw stands for a rejected run. Default: exit 0, no window.
  run?: (e: any, runs: any[]) => unknown
  // What the hooks beneath the mod return for a PermissionRequest (a decision, or a promise the test holds). Default: {}
  permission?: () => unknown
  // The engine's own word for whether the session's tab is in front, as $.state.get of its focus answers; 'throw' rejects. Default: the kit's own answer
  engineFocus?: 'focused' | 'blurred' | 'unknown' | 'throw'
  // The Claude Code version the engine reports. Default: 9.9.9
  version?: string
}

// The engine beneath the mod: every call the mod makes is answered here; bodies POSTed are collected in `sent`
const wire = (on: any, o: Opts = {}) => {
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, o.home ?? { HOME: '/home/t' })
  const w = {
    clock,
    sent: [] as Sent[],
    // Every line the mod gives $.ui.log, as the event carries it (text and to)
    logs: [] as any[],
    sessionId: 'sess-1',
    saved: undefined as any,
    runs: [] as any[],
    promptResult: {} as Record<string, unknown>,
    // What happens while the mod's classic.UserPromptSubmit hook waits for the hooks beneath it; run once
    duringPrompt: null as null | (() => unknown),
    // Holds the mod's next write of the snapshot open until the promise it gives resolves; used once
    holdSet: null as null | (() => Promise<unknown>),
    usage: {
      startedAt: NOW - 100_000,
      context: { window: 200_000, percent: 7, tokens: 14_000 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 12, resetsAt: '2026-10-23T12:00:00.000Z' },
        { kind: 'seven_day', percentUsed: 60, resetsAt: '2026-10-27T00:00:00.000Z' },
        { kind: 'spend_limit', percentUsed: 3 },
      ],
      cost: { usd: 2.5 },
    } as any,
  }
  let seed = o.seed
  on('state.get', (_: any, e: any, next: any) => {
    if (e.plugin === 'engine' && e.key === 'focus' && o.engineFocus !== undefined) {
      if (o.engineFocus === 'throw') throw new Error('no such state')
      return { value: { value: o.engineFocus, version: 1 } }
    }
    return seed !== undefined && e.key === 'snap' ? { value: { value: seed, version: 1 } } : next(e)
  })
  on('state.set', (_: any, e: any, next: any) => {
    if (e.key !== 'snap') return next(e)
    seed = undefined
    w.saved = e.value
    const hold = w.holdSet
    w.holdSet = null
    return hold ? hold().then(() => next(e)) : next(e)
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  on('ui.log', (_: any, e: any) => {
    w.logs.push(e)
    return { value: null }
  })
  on('classic.SessionStart', () => ({}))
  on('classic.UserPromptSubmit', async () => {
    const during = w.duringPrompt
    w.duringPrompt = null
    if (during) await during()
    return w.promptResult
  })
  for (const n of ['PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'PermissionRequest', 'Stop', 'StopFailure', 'SubagentStart', 'SubagentStop'])
    on(`classic.${n}`, () => (n === 'PermissionRequest' && o.permission ? o.permission() : {}))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('session.id', () => ({ value: w.sessionId }))
  on('session.root', () => ({ value: '/work/proj/' }))
  on('session.model', () => ({ value: 'claude-test' }))
  on('session.version', () => ({ value: { version: o.version ?? '9.9.9' } }))
  on('session.surfaces', () => ({ value: o.surfaces ?? [] }))
  on('session.usage', () => ({ value: w.usage }))
  on('process.run', (_: any, e: any) => {
    w.runs.push(e)
    return o.run ? o.run(e, w.runs) : { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('http.fetch', (_: any, e: any) => {
    const entry: Sent = { path: e.init?.socketPath, body: JSON.parse(e.init?.body ?? 'null'), init: { ...e.init, url: e.url } }
    w.sent.push(entry)
    return o.fetch ? o.fetch(e, w.sent) : { value: { status: 200, ok: true, text: '{}' } }
  })
  return w
}

// What a test raises, as the engine does
const start = ($: any, isInteractive = true) => $.session.start({ cwd: '/work/proj', surface: isInteractive ? 'terminal' : null, isInteractive })
const prompt = ($: any, extra: object = {}) => $.classic.UserPromptSubmit({ prompt: 'hi', ...extra })
const tool = ($: any, extra: object = {}) => $.classic.PostToolUse({ tool_name: 'Bash', tool_input: {}, tool_response: {}, tool_use_id: 't1', ...extra })
const toolFail = ($: any, extra: object = {}) => $.classic.PostToolUseFailure({ tool_name: 'Bash', tool_input: {}, tool_use_id: 't1', error: 'x', ...extra })
const perm = ($: any, extra: object = {}) => $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {}, ...extra })
const stop = ($: any, extra: object = {}) => $.classic.Stop({ stop_hook_active: false, ...extra })
const stopFail = ($: any) => $.classic.StopFailure({ error: 'server_error' })
const subStart = ($: any, id: string) => $.classic.SubagentStart({ agent_id: id, agent_type: 'general' })
const subStop = ($: any, id: string) => $.classic.SubagentStop({ agent_id: id, agent_transcript_path: '', agent_type: 'general', stop_hook_active: false })
const turn = ($: any, extra: object = {}) =>
  $.turn.complete({ answer: 'done', durationMs: 5, isAborted: false, turnId: 't', reason: 'answer', ...extra })
const word = (line: string | null | undefined) => line?.split(' ')[0]
const last = (w: ReturnType<typeof wire>) => w.sent[w.sent.length - 1]?.body
// A deferred answer for a fetch that is held until the test releases it
const holder = () => {
  const waiting: ((v: unknown) => void)[] = []
  return {
    hook: () => new Promise(res => waiting.push(res)),
    release: (v: unknown) => waiting.splice(0).forEach(r => r(v)),
    count: () => waiting.length,
  }
}
const ok = { value: { status: 200, ok: true, text: '{}' } }

// ---------------------------------------------------------------- pure

test('pure: hashing, agent keys and candidates', () => {
  expect(fnv1a64('lead@team-x')).toBe('51b7d7b2747dec59')
  expect(fnv1a64('é@x')).toBe('f86173c6f231cab1')
  expect(agentKey('a1B2c3')).toBe('a1B2c3')
  expect(agentKey('a'.repeat(64))).toBe('a'.repeat(64))
  expect(agentKey('a'.repeat(65))).toBe(`h${fnv1a64('a'.repeat(65))}`)
  expect(agentKey('lead@team-x')).toBe('h51b7d7b2747dec59')
  expect(agentKey('')).toBe(`h${fnv1a64('')}`)
  expect(/^h[0-9a-f]{16}$/.test(agentKey('é@x'))).toBe(true)
  expect(candidateIds(undefined)).toEqual(['com.halfmarblellc.upmonitor'])
  expect(candidateIds('')).toEqual(['com.halfmarblellc.upmonitor'])
  expect(candidateIds('com.a.b, com.c-d ,bad id!,com.a.b,/x')).toEqual(['com.halfmarblellc.upmonitor', 'com.a.b', 'com.c-d'])
  expect(candidateIds('a,b,c,d,e,f')).toEqual(['com.halfmarblellc.upmonitor', 'a', 'b', 'c', 'd'])
  expect(candidateIds('x'.repeat(65))).toEqual(['com.halfmarblellc.upmonitor'])
  expect(candidateIds(7)).toEqual(['com.halfmarblellc.upmonitor'])
  expect(candidateIds('.., ..., a..b, .a, a., com.a.b')).toEqual(['com.halfmarblellc.upmonitor', 'com.a.b'])
  expect(candidateIds('.')).toEqual(['com.halfmarblellc.upmonitor'])
  expect(socketPath('/home/u', 'com.x')).toBe('/home/u/Library/Containers/com.x/Data/m.sock')
  expect(lastPart('/a/b/')).toBe('b')
  expect(lastPart('/')).toBe(null)
})

test('pure: state changes', () => {
  const s0 = emptySnap()
  expect(applyWord(s0, undefined, 'idle', 5)?.main).toBe('idle 5')
  expect(applyWord(s0, undefined, null, 5)).toBe(null)
  const s1 = applyWord(s0, undefined, 'busy', 5)!
  expect(applyWord(s1, undefined, 'busy', 9)).toBe(null)
  expect(applyWord(s1, undefined, 'waiting', 9)?.main).toBe('waiting 9')
  const s2 = applyWord(s1, 'ag1', 'busy', 6)!
  expect(s2.agents).toEqual({ ag1: 'busy 6' })
  expect(applyWord(s2, 'ag1', 'busy', 7)).toBe(null)
  expect(applyWord(s2, 'ag1', null, 7)?.agents).toEqual({})
  expect(applyWord(s2, 'nope', null, 7)).toBe(null)
  expect(applyWord(s1, 'lead@team-x', 'busy', 6)?.agents).toEqual({ h51b7d7b2747dec59: 'busy 6' })
  expect(s2.main).toBe('busy 5')
  const cleared = afterClear({ ...s2, title: 'T', effort: 'max', seq: 4, interactive: true }, 50)
  expect(cleared).toEqual({ seq: 4, main: 'idle 50', agents: {}, effort: 'max', title: null, interactive: true, handoff: false, background: false, paused: false, done: false, your_turn: false })
})

test('pure: agents sent: old busy dropped, 64 latest kept', () => {
  const now = 100_000
  expect(agentsToSend({ a: `busy ${now - AGENT_BUSY_MAX_AGE_S}` }, now)).toEqual({ a: `busy ${now - AGENT_BUSY_MAX_AGE_S}` })
  expect(agentsToSend({ a: `busy ${now - AGENT_BUSY_MAX_AGE_S - 1}` }, now)).toEqual({})
  expect(agentsToSend({ w: `waiting ${now - 9000}` }, now)).toEqual({ w: `waiting ${now - 9000}` })
  const many: Record<string, string> = {}
  for (let i = 0; i < 70; i++) many[`a${i}`] = `busy ${now - 100 + i}`
  const sent = agentsToSend(many, now)
  expect(Object.keys(sent).length).toBe(64)
  expect('a69' in sent).toBe(true)
  expect('a6' in sent).toBe(true)
  expect('a5' in sent).toBe(false)
})

test('pure: agents sent past 64: a waiting one is kept first, the order stays the latest first, and rule 1 sees it', () => {
  const now = 100_000
  const many: Record<string, string> = { w: `waiting ${now - 500}` }
  for (let i = 0; i < 70; i++) many[`a${i}`] = `busy ${now - 100 + i}`
  const sent = agentsToSend(many, now)
  expect(Object.keys(sent).length).toBe(64)
  // the waiting one, the oldest of 71, is kept; of the busy ones the 63 latest
  expect(sent.w).toBe(`waiting ${now - 500}`)
  expect('a7' in sent).toBe(true)
  expect('a6' in sent).toBe(false)
  const order = Object.keys(sent)
  expect(order[0]).toBe('a69')
  expect(order[63]).toBe('w')
  // at 64 or fewer nothing is left out, whatever the words
  const few: Record<string, string> = { w: `waiting ${now - 500}` }
  for (let i = 0; i < 63; i++) few[`a${i}`] = `idle ${now - 100 + i}`
  expect(Object.keys(agentsToSend(few, now)).length).toBe(64)
  // rule 1: main busy with a call open, an agent waiting past the 64 latest: no step
  const calls = mkCalls(['c1', '', 'Bash', 'make', now - 10])
  expect(stepOf(calls, mkAgents(), mkSnap(`busy ${now - 20}`, many), 0, true, true, now)).toBe(null)
  // the same with the waiting one turned busy: the call is the step
  expect(stepOf(calls, mkAgents(), mkSnap(`busy ${now - 20}`, { ...many, w: `busy ${now - 500}` }), 0, true, true, now)).not.toBe(null)
})

test('pure: the record and the end message', () => {
  const base = {
    nowMs: 5_000_500,
    sessionId: 's',
    root: '/p/q/',
    model: 'm',
    version: 'v',
    title: null,
    effort: null,
    usage: { startedAt: 5_000_000, context: { window: 10 }, rateLimits: [] },
  }
  const r = buildRecord(base)
  expect(r.written_at).toBe(5000)
  expect(r.project).toBe('q')
  expect(r.model).toEqual({ id: 'm' })
  expect(r.context_window).toEqual({ used_percentage: null, context_window_size: 10, used_tokens: null })
  expect(r.cost).toEqual({ total_cost_usd: null, total_duration_ms: 500 })
  expect('rate_limits' in r).toBe(false)
  const r2 = buildRecord({ ...base, usage: { ...base.usage, rateLimits: [{ kind: 'five_hour', percentUsed: 1 }, { kind: 'x', percentUsed: 2 }] } })
  expect(r2.rate_limits).toEqual({ five_hour: { used_percentage: 1, resets_at: null } })
  expect(buildEnd(3, 'sid')).toEqual({ v: 1, kind: 'end', seq: 3, mod: '1.31.0', session_id: 'sid' })
})

// ---------------------------------------------------------------- the hooks and the sender

test('start: the first update has main null and the whole record', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  const s = w.sent[0]!
  expect(s.path).toBe(SOCK)
  expect(s.init.url).toBe('http://localhost/v1/session')
  expect(s.init.method).toBe('POST')
  expect(s.init.headers['content-type']).toBe('application/json')
  expect(Object.keys(s.body)).toEqual(['v', 'kind', 'seq', 'mod', 'reply_max', 'reads_tabs', 'can_update', 'interactive', 'record', 'state'])
  expect(s.body).toMatchObject({ v: 1, kind: 'update', seq: 1, mod: '1.31.0', interactive: true, state: { main: null, agents: {} } })
  expect(s.body.record).toEqual({
    v: 1,
    written_at: NOW / 1000,
    session_id: 'sess-1',
    session_name: null,
    project: 'proj',
    model: { id: 'claude-test' },
    effort: { level: null },
    context_window: { used_percentage: 7, context_window_size: 200_000, used_tokens: 14_000 },
    cost: { total_cost_usd: 2.5, total_duration_ms: 100_000 },
    rate_limits: {
      five_hour: { used_percentage: 12, resets_at: Date.parse('2026-10-23T12:00:00.000Z') / 1000 },
      seven_day: { used_percentage: 60, resets_at: Date.parse('2026-10-27T00:00:00.000Z') / 1000 },
    },
    version: '9.9.9',
  })
})

test('states: prompt busy, permission waiting, tool busy, stop idle', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  const seen: (string | undefined)[] = []
  for (const step of [() => prompt($), () => perm($), () => tool($), () => toolFail($), () => stop($), () => prompt($), () => stopFail($)]) {
    const n = w.sent.length
    await step()
    await w.clock.settle()
    seen.push(w.sent.length > n ? word(last(w).state.main) : 'no send')
  }
  // toolFail after tool: busy to busy, no change, no send
  expect(seen).toEqual(['busy', 'waiting', 'busy', 'no send', 'idle', 'busy', 'idle'])
  expect(w.sent.map(s => s.body.seq)).toEqual([1, 2, 3, 4, 5, 6, 7])
})

test('an Escape on a permission prompt gives only turn.complete (answer): main idle', async ($, on) => {
  const w = wire(on)
  await start($)
  await prompt($)
  await perm($)
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('waiting')
  await turn($, { reason: 'answer' })
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('idle')
})

for (const extra of [{ reason: 'answer' }, { reason: 'aborted', isAborted: true }, { reason: 'error' }]) {
  test(`a main turn.complete (${extra.reason}) makes main idle`, async ($, on) => {
    const w = wire(on)
    await prompt($)
    await w.clock.settle()
    expect(word(last(w).state.main)).toBe('busy')
    await turn($, extra)
    await w.clock.settle()
    expect(word(last(w).state.main)).toBe('idle')
  })
}

test('agents: start, permission, stop; a stopped agent gets no SubagentStop; main idle keeps a background agent', async ($, on) => {
  const w = wire(on)
  await start($)
  await subStart($, 'a1')
  await w.clock.settle()
  expect(Object.keys(last(w).state.agents)).toEqual(['a1'])
  expect(word(last(w).state.agents.a1)).toBe('busy')
  expect(last(w).state.main).toBe(null)
  await perm($, { agent_id: 'a1' })
  await w.clock.settle()
  expect(word(last(w).state.agents.a1)).toBe('waiting')
  expect(last(w).state.main).toBe(null)
  await subStop($, 'a1')
  await w.clock.settle()
  expect(last(w).state.agents).toEqual({})
  // stopped: SubagentStart, then turn.complete with its agentId and no SubagentStop
  await subStart($, 'a2')
  await w.clock.settle()
  expect(Object.keys(last(w).state.agents)).toEqual(['a2'])
  await turn($, { agentId: 'a2', reason: 'aborted', isAborted: true })
  await w.clock.settle()
  expect(last(w).state.agents).toEqual({})
  // an Escape in the main thread leaves a background agent running
  await subStart($, 'a3')
  await prompt($)
  await turn($, { reason: 'aborted', isAborted: true })
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('idle')
  expect(Object.keys(last(w).state.agents)).toEqual(['a3'])
  // a subagent's own tool event adds it, and a main-thread Stop with an agent id does not idle main
  await tool($, { agent_id: 'a4' })
  await w.clock.settle()
  expect(Object.keys(last(w).state.agents).sort()).toEqual(['a3', 'a4'])
  await stop($, { agent_id: 'a4' })
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('idle')
})

test('the name: the result sessionTitle before e.session_title; SessionStart gives one too', async ($, on) => {
  const w = wire(on)
  await start($)
  await $.classic.SessionStart({ source: 'startup', session_title: 'Started' })
  await w.clock.settle()
  expect(last(w).record.session_name).toBe('Started')
  w.promptResult = { sessionTitle: 'From hook' }
  await prompt($, { session_title: 'Old' })
  await w.clock.settle()
  expect(last(w).record.session_name).toBe('From hook')
  w.promptResult = {}
  await prompt($, { session_title: 'Renamed' })
  await w.clock.settle()
  expect(last(w).record.session_name).toBe('Renamed')
  await prompt($, {})
  await w.clock.settle()
  expect(last(w).record.session_name).toBe('Renamed')
})

test('an agent seen only in a PostToolBatch adds none', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  const n = w.sent.length
  await $.classic.PostToolBatch({ tool_calls: [], agent_id: 'ghost' })
  await w.clock.settle()
  expect(w.sent.length).toBe(n)
  expect(last(w).state.agents).toEqual({})
})

test('an agent id outside [A-Za-z0-9]{1,64} is sent as h and 16 hex digits', async ($, on) => {
  const w = wire(on)
  await subStart($, 'lead@team-x')
  await subStart($, 'plain1')
  await w.clock.settle()
  expect(Object.keys(last(w).state.agents).sort()).toEqual(['h51b7d7b2747dec59', 'plain1'])
  await subStop($, 'lead@team-x')
  await w.clock.settle()
  expect(Object.keys(last(w).state.agents)).toEqual(['plain1'])
})

// Two hours of the clock run through the mod's timers: well under a second on an idle Mac, past the kit's 5 s on a busy one
test('a busy agent 2 h 1 min old is dropped from the message', { timeoutMs: 30_000 }, async ($, on) => {
  const w = wire(on)
  await start($)
  await subStart($, 'old')
  await w.clock.settle()
  await w.clock.advance(AGENT_BUSY_MAX_AGE_S * 1000)
  expect(Object.keys(last(w).state.agents)).toEqual(['old'])
  await w.clock.advance(61_000)
  expect(last(w).state.agents).toEqual({})
})

test('70 agents: the 64 latest are sent', async ($, on) => {
  const w = wire(on)
  await start($)
  for (let i = 0; i < 70; i++) {
    await subStart($, `ag${i}`)
    await w.clock.advance(1000)
  }
  await w.clock.settle()
  const agents = Object.keys(last(w).state.agents)
  expect(agents.length).toBe(64)
  expect(agents.includes('ag69')).toBe(true)
  expect(agents.includes('ag6')).toBe(true)
  expect(agents.includes('ag5')).toBe(false)
  expect(agents.includes('ag0')).toBe(false)
})

test('a send never answered: the next one starts 2 s later, the late answer is dropped', async ($, on) => {
  const h = holder()
  const w = wire(on, { fetch: () => h.hook() })
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  await prompt($)
  await w.clock.advance(1999)
  expect(w.sent.length).toBe(1)
  await w.clock.advance(1)
  expect(w.sent.length).toBe(2)
  expect(word(last(w).state.main)).toBe('busy')
  expect(last(w).seq).toBe(2)
  h.release(ok)
  await w.clock.settle()
  expect(w.sent.length).toBe(2)
})

test('coalescing: changes during a send are sent once more, as the latest snapshot', async ($, on) => {
  const h = holder()
  let first = true
  const w = wire(on, {
    fetch: () => {
      if (first) {
        first = false
        return h.hook()
      }
      return ok
    },
  })
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  await prompt($)
  await perm($)
  await tool($)
  await stop($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  h.release(ok)
  await w.clock.settle()
  expect(w.sent.length).toBe(2)
  expect(word(last(w).state.main)).toBe('idle')
  expect(last(w).seq).toBe(2)
})

test('heartbeat: a send every 10 s, seq rising', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  await w.clock.advance(9999)
  expect(w.sent.length).toBe(1)
  await w.clock.advance(1)
  expect(w.sent.length).toBe(2)
  await w.clock.advance(10_000)
  expect(w.sent.length).toBe(3)
  expect(w.sent.map(s => s.body.seq)).toEqual([1, 2, 3])
})

test('heartbeat starts at the first event when the mod was installed mid-session', async ($, on) => {
  const w = wire(on)
  await prompt($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  await w.clock.advance(10_000)
  expect(w.sent.length).toBe(2)
})

test('session.measure asks for a send', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  w.usage = { ...w.usage, context: { window: 200_000, percent: 8, tokens: 16_000 } }
  await $.session.measure({ context: w.usage.context, rateLimits: [], changed: [] })
  await w.clock.settle()
  expect(w.sent.length).toBe(2)
  expect(last(w).record.context_window.used_percentage).toBe(8)
})

// A plugin of the test's own, standing for the mod's two timer calls, so the clock's firing is checked apart from the
// mod: each timer's callback makes a fetch the test counts (the plugin is run in an environment of its own, so it
// cannot share a variable with the test)
const clockProbe = {
  name: 'clock-probe',
  register(on: any) {
    on('session.start', async ($: any, e: any, next: any) => {
      $.clock.after(2000, () => void $.http.fetch('http://clock-probe/after'))
      $.clock.every(10_000, () => void $.http.fetch('http://clock-probe/every'))
      return next(e)
    })
  },
}

test('the mocked clock fires $.clock.after at 2 s and $.clock.every at 10 s (positive control for the hold cases)', { plugins: [clockProbe] }, async ($, on) => {
  const w = wire(on)
  const count = (what: string) => w.sent.filter(s => s.init.url === `http://clock-probe/${what}`).length
  await start($)
  await w.clock.advance(1999)
  expect(count('after')).toBe(0)
  await w.clock.advance(1)
  expect(count('after')).toBe(1)
  await w.clock.advance(7999)
  expect(count('every')).toBe(0)
  await w.clock.advance(1)
  expect(count('every')).toBe(1)
  await w.clock.advance(10_000)
  expect(count('every')).toBe(2)
  expect(count('after')).toBe(1)
})

test('candidates: with no option only the release ID', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  expect(w.sent.map(s => s.path)).toEqual([SOCK])
})

test('candidates from the option', { options: { extraBundleIds: 'com.a.b, bad id!, com.c.d,com.e.f,com.g.h,com.i.j' } }, async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  const ids = w.sent.map(s => s.path.split('/')[5])
  expect(ids).toEqual(['com.halfmarblellc.upmonitor', 'com.a.b', 'com.c.d', 'com.e.f', 'com.g.h'])
  expect(new Set(w.sent.map(s => JSON.stringify(s.body))).size).toBe(1)
})

test('one candidate that never answers does not hold the others', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const h = holder()
  const w = wire(on, { fetch: e => (String(e.init.socketPath).includes('com.a.b') ? h.hook() : ok) })
  await start($)
  await w.clock.settle()
  expect(w.sent.map(s => s.path.split('/')[5])).toEqual(['com.halfmarblellc.upmonitor', 'com.a.b'])
  await prompt($)
  await w.clock.advance(1)
  expect(w.sent.length).toBe(2)
  await w.clock.advance(2000)
  expect(w.sent.length).toBe(4)
  expect(word(last(w).state.main)).toBe('busy')
})

test('a refused or failing send is caught and the next change sends again', async ($, on) => {
  let n = 0
  const w = wire(on, {
    fetch: () => {
      n += 1
      return n === 1 ? Promise.reject(new Error('connect ECONNREFUSED')) : ok
    },
  })
  await start($)
  await w.clock.settle()
  await prompt($)
  await w.clock.settle()
  expect(w.sent.length).toBe(2)
  expect(word(last(w).state.main)).toBe('busy')
})

test('no HOME: nothing is sent and no hook fails', async ($, on) => {
  const w = wire(on, { home: {} })
  await start($)
  await prompt($)
  await w.clock.settle()
  expect(w.sent.length).toBe(0)
})

test('interactive false: isInteractive false from session.start (a claude -p run)', async ($, on) => {
  const w = wire(on)
  await start($, false)
  await w.clock.settle()
  expect(last(w).interactive).toBe(false)
  await prompt($)
  await w.clock.settle()
  expect(last(w).interactive).toBe(false)
})

test('interactive true: isInteractive true from session.start, whatever the surfaces', async ($, on) => {
  const w = wire(on, { surfaces: [] })
  await start($, true)
  await w.clock.settle()
  expect(last(w).interactive).toBe(true)
})

test('interactive without session.start: from the surfaces', async ($, on) => {
  const w = wire(on, { surfaces: [{}] })
  await prompt($)
  await w.clock.settle()
  expect(last(w).interactive).toBe(true)
})

test('interactive without session.start and no surface: false', async ($, on) => {
  const w = wire(on, { surfaces: [] })
  await prompt($)
  await w.clock.settle()
  expect(last(w).interactive).toBe(false)
})

// A background session Claude Code's daemon runs (CLAUDE_CODE_SESSION_KIND=bg) is sent as interactive with surface
// daemon, so devTopBars gives it a marked row
test('interactive true: a background session (CLAUDE_CODE_SESSION_KIND bg), whatever session.start and the surfaces say', async ($, on) => {
  const w = wire(on, { surfaces: [{}], home: { HOME: '/home/t', CLAUDE_CODE_SESSION_KIND: 'bg' } })
  await start($, false)
  await w.clock.settle()
  expect(last(w).interactive).toBe(true)
  expect(last(w).surface).toBe('daemon')
  expect(last(w).record.session_id).toBe('sess-1')
  await prompt($)
  await w.clock.settle()
  expect(last(w).interactive).toBe(true)
  expect(last(w).surface).toBe('daemon')
})

test('interactive true: CLAUDE_CODE_SESSION_KIND other than bg changes nothing', async ($, on) => {
  const w = wire(on, { surfaces: [], home: { HOME: '/home/t', CLAUDE_CODE_SESSION_KIND: 'interactive' } })
  await start($, true)
  await w.clock.settle()
  expect(last(w).interactive).toBe(true)
})

test('effort: the main thread sets it, an agent does not', async ($, on) => {
  const w = wire(on)
  await tool($, { agent_id: 'ag1', effort: { level: 'low' } })
  await w.clock.settle()
  expect(last(w).record.effort).toEqual({ level: null })
  await tool($, { effort: { level: 'max' } })
  await w.clock.settle()
  expect(last(w).record.effort).toEqual({ level: 'max' })
  await perm($, { effort: { level: 'high' } })
  await w.clock.settle()
  expect(last(w).record.effort).toEqual({ level: 'high' })
  await stop($, { effort: { level: 'medium' } })
  await w.clock.settle()
  expect(last(w).record.effort).toEqual({ level: 'medium' })
})

test('end: one end message with only its five keys, then no more sends', async ($, on) => {
  const w = wire(on)
  await start($)
  await prompt($)
  await w.clock.settle()
  const n = w.sent.length
  const r = await $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  expect(r).toEqual({ sessionId: 'sess-1' })
  expect(w.sent.length).toBe(n + 1)
  expect(Object.keys(last(w))).toEqual(['v', 'kind', 'seq', 'mod', 'session_id'])
  expect(last(w)).toMatchObject({ kind: 'end', session_id: 'sess-1', seq: n + 1 })
  await prompt($)
  await w.clock.advance(60_000)
  expect(w.sent.length).toBe(n + 1)
})

for (const reason of ['clear', 'resume']) {
  test(`${reason}: end for the old id, the new id starts idle with no agents and no name`, async ($, on) => {
    const w = wire(on)
    await start($)
    await subStart($, 'ag1')
    w.promptResult = { sessionTitle: 'Old name' }
    await prompt($)
    await w.clock.settle()
    expect(last(w).record.session_name).toBe('Old name')
    await $.session.end({ reason: reason as any, sessionId: 'sess-1', resume: { id: 'sess-1' } })
    await w.clock.settle()
    expect(last(w)).toMatchObject({ kind: 'end', session_id: 'sess-1' })
    w.sessionId = 'sess-2'
    w.promptResult = {}
    await $.classic.SessionStart({ source: reason as any })
    await w.clock.settle()
    expect(last(w).kind).toBe('update')
    expect(last(w).record.session_id).toBe('sess-2')
    expect(last(w).record.session_name).toBe(null)
    expect(word(last(w).state.main)).toBe('idle')
    expect(last(w).state.agents).toEqual({})
    const n = w.sent.length
    await w.clock.advance(10_000)
    expect(w.sent.length).toBe(n + 1)
  })
}

test('the snapshot kept in $.state carries on after a reload', async ($, on) => {
  const w = wire(on, {
    seed: { seq: 41, main: `busy ${NOW / 1000}`, agents: { a9: `busy ${NOW / 1000}` }, effort: 'high', title: 'Kept', interactive: true },
  })
  await tool($)
  await w.clock.advance(10_000)
  expect(w.sent.length).toBe(1)
  expect(last(w)).toMatchObject({ seq: 42, interactive: true })
  expect(last(w).record).toMatchObject({ session_name: 'Kept', effort: { level: 'high' } })
  expect(Object.keys(last(w).state.agents)).toEqual(['a9'])
  expect(w.saved.seq).toBe(42)
})

test('every hook returns what the hooks beneath returned', async ($, on) => {
  const w = wire(on)
  w.promptResult = { sessionTitle: 'X', additionalContext: ['c'] }
  expect(await prompt($)).toEqual({ sessionTitle: 'X', additionalContext: ['c'] })
  expect(await turn($, { answer: 'kept' })).toEqual({ text: 'kept' })
  expect(await start($)).toEqual({ cwd: '/work/proj' })
  expect(await perm($)).toEqual({})
})

// ---------------------------------------------------------------- Terminal's tab bar (every title here is made up)

const US = '\x1f'
const t1 = '~/work/alpha — ✳ alpha:fix_parser — claude'
const t2 = '~/work/beta — ◐ beta:write_tests — claude'
const t3 = '/srv/gamma — ◑ gamma:release_notes — claude'
const asks = { value: { status: 200, ok: true, text: '{"tabs":true}' } }
const out = (...windows: string[][]) => windows.map(w => w.join(US) + '\n').join('')
const runOk = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
const runFail = (stderr: string) => ({ value: { exitCode: 1, stdout: '', stderr, isStdoutTruncated: false, isStderrTruncated: false } })
const TABS = { windows: [[{ n: 'alpha:fix_parser', f: 'alpha' }, { n: 'beta:write_tests', f: 'beta' }]] }

test('tabs pure: a title to n and f, for tabs of a tab group, with and without the window size', () => {
  expect(parseTitle(t1)).toEqual({ n: 'alpha:fix_parser', f: 'alpha' })
  expect(parseTitle(t2)).toEqual({ n: 'beta:write_tests', f: 'beta' })
  expect(parseTitle(t3)).toEqual({ n: 'gamma:release_notes', f: 'gamma' })
  expect(parseTitle('~/work/alpha — ✳ alpha:fix_parser — claude — 80×24')).toEqual({ n: 'alpha:fix_parser', f: 'alpha' })
})

test('tabs pure: a one-tab window starts with the folder name and ends with its size', () => {
  expect(parseTitle('alpha — ✳ alpha:fix_parser — 80×24')).toEqual({ n: 'alpha:fix_parser', f: 'alpha' })
  expect(parseTitle('alpha — ✳ alpha:fix_parser')).toEqual({ n: 'alpha:fix_parser', f: 'alpha' })
})

test('tabs pure: no mark, a mark outside the set, a mark with no space after it, and a mark in the first segment are not Claude Code tabs', () => {
  expect(parseTitle('~/work/alpha — zsh — 80×24')).toBe(null)
  expect(parseTitle('~/work/alpha — ✶ alpha:x — claude')).toBe(null)
  expect(parseTitle('~/work/alpha — ✳alpha:x — claude')).toBe(null)
  expect(parseTitle('✳ alpha:x — claude')).toBe(null)
  expect(parseTitle('')).toBe(null)
})

test('tabs pure: a session with no name shows "Claude Code" and is sent as that', () => {
  expect(parseTitle('~/work/alpha — ✳ Claude Code — claude')).toEqual({ n: 'Claude Code', f: 'alpha' })
})

test('tabs pure: a name is the segment after the mark, so one holding " — " stops at it; the name is trimmed', () => {
  expect(parseTitle('~/work/alpha — ✳ alpha:a — b — claude')).toEqual({ n: 'alpha:a', f: 'alpha' })
  expect(parseTitle('~/work/alpha — ✳   alpha:spaced   — claude')).toEqual({ n: 'alpha:spaced', f: 'alpha' })
})

test('tabs pure: f is the last part of a ~/ or / folder, the segment when it has no slash, else absent', () => {
  expect(parseTitle('~ — ✳ n1 — claude')).toEqual({ n: 'n1', f: '~' })
  expect(parseTitle('/ — ✳ n1 — claude')).toEqual({ n: 'n1' })
  expect(parseTitle('/srv/deep/dir/gamma — ✳ n1 — claude')).toEqual({ n: 'n1', f: 'gamma' })
  expect(parseTitle('alpha — ✳ n1 — claude')).toEqual({ n: 'n1', f: 'alpha' })
  expect(parseTitle('work/alpha — ✳ n1 — claude')).toEqual({ n: 'n1' })
})

test('tabs pure: n and f of 100 units are cut to 80', () => {
  const long = 'x'.repeat(100)
  const tab = parseTitle(`~/work/${long} — ✳ ${long} — claude`)!
  expect(tab.n).toBe('x'.repeat(80))
  expect(tab.f).toBe('x'.repeat(80))
  expect(parseTitle(`a — ✳ ${'é'.repeat(100)}`)!.n.length).toBe(80)
})

test('tabs pure: the cut never splits a surrogate pair, so the update stays valid JSON', () => {
  const split = parseTitle(`~/work/${'x'.repeat(79)}😀y — ✳ ${'x'.repeat(79)}😀y — claude`)!
  expect(split.n).toBe('x'.repeat(79))
  expect(split.f).toBe('x'.repeat(79))
  expect(JSON.stringify(split)).not.toContain('\\ud')
  const whole = parseTitle(`a — ✳ ${'x'.repeat(78)}😀y`)!
  expect(whole.n).toBe(`${'x'.repeat(78)}😀`)
})

test('tabs pure: the read to windows, one line a window, titles split by the unit separator', () => {
  expect(parseWindows(out([t1, t2], [t3]))).toEqual([
    [{ n: 'alpha:fix_parser', f: 'alpha' }, { n: 'beta:write_tests', f: 'beta' }],
    [{ n: 'gamma:release_notes', f: 'gamma' }],
  ])
  expect(parseWindows(out([t1, '~/work/alpha — zsh — 80×24', t2], ['~/x — zsh'], [t3]))).toEqual([
    [{ n: 'alpha:fix_parser', f: 'alpha' }, { n: 'beta:write_tests', f: 'beta' }],
    [{ n: 'gamma:release_notes', f: 'gamma' }],
  ])
  expect(parseWindows('')).toEqual([])
})

test('tabs pure: 17 windows give 16, and 49 tabs give 48', () => {
  const w17 = Array.from({ length: 17 }, (_, i) => [`~/work/w${i} — ✳ w${i}:n — claude`])
  const r17 = parseWindows(out(...w17))
  expect(r17.length).toBe(16)
  expect(r17[15]![0]!.n).toBe('w15:n')
  const row = (k: number) => Array.from({ length: 7 }, (_, i) => `~/work/a — ✳ a${k}_${i} — claude`)
  const r49 = parseWindows(out(row(0), row(1), row(2), row(3), row(4), row(5), row(6)))
  expect(r49.reduce((a, w) => a + w.length, 0)).toBe(48)
  expect(r49.length).toBe(7)
  expect(r49[6]!.length).toBe(6)
})

test('tabs pure: a refusal text of each kind, anything else an error', () => {
  expect(classifyExit('execution error: osascript is not allowed assistive access. (-25211)')).toEqual({ kind: 'refused', word: 'accessibility' })
  expect(classifyExit('execution error: Not authorized to send Apple events to System Events. (-1743)')).toEqual({ kind: 'refused', word: 'automation' })
  expect(classifyExit('syntax error (-2740)')).toEqual({ kind: 'error' })
  expect(classifyExit('')).toEqual({ kind: 'error' })
})

test('tabs pure: a rejected run is a timeout by its message or by taking the whole time, else an error', () => {
  expect(classifyReject('Error: process.run timed out after 1500 ms', 10)).toEqual({ kind: 'timeout' })
  expect(classifyReject('Error: killed', 1500)).toEqual({ kind: 'timeout' })
  expect(classifyReject('aborted: still running after 1500ms', 10)).toEqual({ kind: 'timeout' })
  expect(classifyReject('Error: spawn ENOENT', 3)).toEqual({ kind: 'error' })
})

test('tabs pure: the reading after each outcome', () => {
  const ok = (...w: string[][]) => ({ kind: 'ok' as const, stdout: out(...w) })
  // the first read, a window with no Claude Code tab: windows []
  expect(nextTabs(null, ok(['~/x — zsh']), 100)).toEqual({ read_at: 100, windows: [] })
  // no window at all before any reading: windows []
  expect(nextTabs(null, { kind: 'ok', stdout: '' }, 100)).toEqual({ read_at: 100, windows: [] })
  const good = nextTabs(null, ok([t1]), 101)!
  expect(good).toEqual({ read_at: 101, windows: [[{ n: 'alpha:fix_parser', f: 'alpha' }]] })
  // no window after a good reading: it stays as it was
  expect(nextTabs(good, { kind: 'ok', stdout: '' }, 150)).toEqual(good)
  // a timeout after a good reading: the same windows and read_at, stalled; a good read clears it
  const stalled = nextTabs(good, { kind: 'timeout' }, 160)!
  expect(stalled).toEqual({ ...good, stalled: 'timeout' })
  expect(nextTabs(stalled, { kind: 'ok', stdout: '' }, 170)).toEqual(good)
  expect(nextTabs(stalled, ok([t2]), 170)).toEqual({ read_at: 170, windows: [[{ n: 'beta:write_tests', f: 'beta' }]] })
  // before any reading: failed
  expect(nextTabs(null, { kind: 'timeout' }, 100)).toEqual({ read_at: 100, failed: 'timeout' })
  expect(nextTabs(null, { kind: 'error' }, 100)).toEqual({ read_at: 100, failed: 'error' })
  // an error after a good reading keeps it, with no stall
  expect(nextTabs(good, { kind: 'error' }, 160)).toEqual(good)
  // a refusal replaces the windows; a good read after it brings them back
  const refused = nextTabs(good, { kind: 'refused', word: 'accessibility' }, 160)!
  expect(refused).toEqual({ read_at: 160, refused: 'accessibility' })
  expect(nextTabs(refused, ok([t1]), 170)).toEqual({ read_at: 170, windows: [[{ n: 'alpha:fix_parser', f: 'alpha' }]] })
  expect(nextTabs(refused, { kind: 'ok', stdout: '' }, 170)).toEqual({ read_at: 170, windows: [] })
  // read_at alone is no change
  expect(tabsKey({ ...good, read_at: 999 })).toBe(tabsKey(good))
  expect(tabsKey(stalled)).not.toBe(tabsKey(good))
})

test('tabs pure: no window while Terminal is in front marks the kept windows from the second read in a row, until a window is found', () => {
  const front = { kind: 'ok' as const, stdout: '\x1e\n' }
  const away = { kind: 'ok' as const, stdout: '\n' }
  const good = nextTabs(null, { kind: 'ok', stdout: out([t1]) }, 101)!
  expect([emptyInFront(front), emptyInFront(away), emptyInFront({ kind: 'ok', stdout: out([t1]) }), emptyInFront({ kind: 'timeout' })]).toEqual([true, false, false, false])
  // one alone (the way back to Terminal's Space), or any with Terminal not in front: no mark
  expect(nextTabs(good, front, 103, false)).toEqual(good)
  expect(nextTabs(good, away, 103, true)).toEqual(good)
  const marked = nextTabs(good, front, 105, true)!
  expect(marked).toEqual({ ...good, empty: true })
  expect(tabsKey(marked)).not.toBe(tabsKey(good))
  // it stays while Terminal is not in front, through a timeout and an error
  expect(nextTabs(marked, away, 107, false)).toEqual(marked)
  expect(nextTabs(marked, { kind: 'timeout' }, 107)).toEqual({ ...marked, stalled: 'timeout' })
  expect(nextTabs(marked, { kind: 'error' }, 107)).toEqual(marked)
  // a window, a Claude Code tab in it or not, ends it; so does a refusal
  expect(nextTabs(marked, { kind: 'ok', stdout: out([t2]) }, 109)).toEqual({ read_at: 109, windows: [[{ n: 'beta:write_tests', f: 'beta' }]] })
  expect(nextTabs(marked, { kind: 'ok', stdout: out(['~/x — zsh']) }, 109)).toEqual({ read_at: 109, windows: [] })
  expect(nextTabs(marked, { kind: 'refused', word: 'automation' }, 109)).toEqual({ read_at: 109, refused: 'automation' })
  // before any reading
  expect(nextTabs(null, front, 100)).toEqual({ read_at: 100, windows: [] })
  expect(nextTabs({ read_at: 100, windows: [] }, front, 102, true)).toEqual({ read_at: 100, windows: [], empty: true })
})

test('tabs pure: the cadence is slow after a refusal or a timeout until a read succeeds', () => {
  expect(slowAfter({ kind: 'refused', word: 'automation' }, false)).toBe(true)
  expect(slowAfter({ kind: 'timeout' }, false)).toBe(true)
  expect(slowAfter({ kind: 'ok', stdout: '' }, true)).toBe(false)
  expect(slowAfter({ kind: 'error' }, true)).toBe(true)
  expect(slowAfter({ kind: 'error' }, false)).toBe(false)
})

test('tabs pure: the reply is a JSON object whose tabs is true, in at most 128 bytes (64 before 1.10.0)', () => {
  const tabs = (t: unknown) => parseReply(t).tabs
  expect(tabs('{"tabs":true}')).toBe(true)
  expect(tabs(' { "tabs" : true } ')).toBe(true)
  expect(tabs('{}')).toBe(false)
  expect(tabs('{"tabs":1}')).toBe(false)
  expect(tabs('{"tabs":"true"}')).toBe(false)
  expect(tabs('[{"tabs":true}]')).toBe(false)
  expect(tabs('true')).toBe(false)
  expect(tabs('not json')).toBe(false)
  expect(tabs('')).toBe(false)
  expect(tabs(undefined)).toBe(false)
  expect(tabs(`{"tabs":true,"x":"${'y'.repeat(120)}"}`)).toBe(false)
})

const TOKEN = '0123456789abcdef'
const TOKEN2 = 'fedcba9876543210'

test('update pure: the reply carries a token of 16 lowercase hex digits, with or without tabs', () => {
  expect(parseReply('{}')).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false })
  expect(parseReply('{"tabs":true}')).toEqual({ tabs: true, wait: false, update: null, asks: false, answers: false, permits: false })
  expect(parseReply(`{"update":"${TOKEN}"}`)).toEqual({ tabs: false, wait: false, update: TOKEN, asks: false, answers: false, permits: false })
  expect(parseReply(`{"tabs":true,"update":"${TOKEN}"}`)).toEqual({ tabs: true, wait: false, update: TOKEN, asks: false, answers: false, permits: false })
  for (const bad of ['0123456789ABCDEF', '0123456789abcde', '0123456789abcdef0', '0123456789abcdeg', '', ' 0123456789abcdef'])
    expect(parseReply(`{"update":"${bad}"}`).update).toBe(null)
  expect(parseReply('{"update":1234567890123456}').update).toBe(null)
  expect(parseReply('{"update":null}').update).toBe(null)
  expect(parseReply('["update"]').update).toBe(null)
  // 129 bytes (the limit is 128 since 1.10.0, 64 before): refused whole, the token with it
  const long = `{"update":"${TOKEN}","x":"${'y'.repeat(93)}"}`
  expect(long.length).toBe(129)
  expect(parseReply(long)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false })
  expect(parseReply(long.replace('y', '')).update).toBe(TOKEN)
})

// What the CLI prints with --json (shortened), one line each
const J_UP_TO_DATE =
  '{"command":"update","outcome":"ok","plugin":"usage-feed@halfmarble","pluginId":"usage-feed@halfmarble","scope":"user","message":"usage-feed is already at the latest version (0.3.0).","updateOutcome":"up_to_date","oldVersion":"0.3.0","newVersion":"0.3.0"}'
const J_MARKETPLACE =
  '{"command":"marketplace-update","outcome":"ok","marketplace":"halfmarble","message":"Refreshing marketplace cache (timeout: 120s)\u2026\nSuccessfully updated marketplace: halfmarble"}'
const J_UPDATED =
  '{"command":"update","outcome":"ok","plugin":"usage-feed@halfmarble","pluginId":"usage-feed@halfmarble","scope":"user","message":"Plugin \\"usage-feed\\" updated from 0.3.0 to 0.4.0 for scope user. Restart to apply changes.","updateOutcome":"updated","oldVersion":"0.3.0","newVersion":"0.4.0"}'
const J_NOT_FOUND =
  '{"command":"update","outcome":"failed","plugin":"nope@halfmarble","pluginId":"nope@halfmarble","message":"Plugin \\"nope\\" not found","failureCode":"not_found"}'
const FAIL_LINE = '\u2718 Failed to update plugin "nope@halfmarble": Plugin "nope" not found'

test('update pure: the update command\'s --json line gives the outcome and the bounded fields', () => {
  expect(parseUpdateJson(J_UPDATED + '\n', 0)).toEqual({ outcome: 'updated', old_version: '0.3.0', new_version: '0.4.0' })
  expect(parseUpdateJson(J_UP_TO_DATE + '\n', 0)).toEqual({ outcome: 'up_to_date', old_version: '0.3.0', new_version: '0.3.0' })
  // a plain line after the JSON, as the CLI prints on a failure
  expect(parseUpdateJson(J_NOT_FOUND + '\n' + FAIL_LINE + '\n', 1)).toEqual({ outcome: 'failed', failure_code: 'not_found' })
  // the last JSON line of the right command wins
  expect(parseUpdateJson(J_MARKETPLACE + '\n' + J_UPDATED + '\n', 0).outcome).toBe('updated')
  expect(parseUpdateJson(J_UPDATED + '\n' + J_MARKETPLACE + '\n', 0).outcome).toBe('updated')
  // bad versions and codes are left out, whatever the CLI said
  const odd = JSON.stringify({ command: 'update', outcome: 'ok', updateOutcome: 'updated', oldVersion: '1.0', newVersion: '1.2.3-beta' })
  expect(parseUpdateJson(odd, 0)).toEqual({ outcome: 'updated' })
  const longVer = JSON.stringify({ command: 'update', outcome: 'ok', updateOutcome: 'updated', newVersion: `${'1'.repeat(40)}.0.0` })
  expect(parseUpdateJson(longVer, 0)).toEqual({ outcome: 'updated' })
  const badCode = (c: unknown) => JSON.stringify({ command: 'update', outcome: 'failed', failureCode: c })
  expect(parseUpdateJson(badCode('Not Found/../x'), 1)).toEqual({ outcome: 'failed', failure_code: 'failed' })
  expect(parseUpdateJson(badCode('a'.repeat(33)), 1)).toEqual({ outcome: 'failed', failure_code: 'failed' })
  expect(parseUpdateJson(badCode(7), 1)).toEqual({ outcome: 'failed', failure_code: 'failed' })
  const unread = { outcome: 'failed', failure_code: 'unreadable' }
  expect(parseUpdateJson('', 0)).toEqual(unread)
  expect(parseUpdateJson('garbage\n{not json\n', 0)).toEqual(unread)
  expect(parseUpdateJson(J_MARKETPLACE, 0)).toEqual(unread)
  expect(parseUpdateJson('[1]', 0)).toEqual(unread)
  expect(parseUpdateJson(J_UPDATED, 1)).toEqual(unread)
  expect(parseUpdateJson(JSON.stringify({ command: 'update', outcome: 'ok', updateOutcome: 'other' }), 0)).toEqual(unread)
})

test('update pure: the marketplace command failing gives marketplace_ and its code', () => {
  expect(marketplaceFailure(J_MARKETPLACE + '\n', 0)).toBe(null)
  const nf = JSON.stringify({ command: 'marketplace-update', outcome: 'failed', failureCode: 'not_found', message: "Marketplace 'halfmarble' not found" })
  expect(marketplaceFailure(nf + '\n', 1)).toBe('marketplace_not_found')
  expect(marketplaceFailure(JSON.stringify({ command: 'marketplace-update', outcome: 'failed' }), 1)).toBe('marketplace_failed')
  // exit status other than 0 with nothing readable
  expect(marketplaceFailure('', 1)).toBe('marketplace_failed')
  expect(marketplaceFailure('plain text', 2)).toBe('marketplace_failed')
  // exit 0 with nothing readable goes on to the plugin command
  expect(marketplaceFailure('', 0)).toBe(null)
  // the prefix and the code together stay within 32 bytes; a code over 32 is no code
  const failed = (c: string) => JSON.stringify({ command: 'marketplace-update', outcome: 'failed', failureCode: c })
  expect(marketplaceFailure(failed('x'.repeat(30)), 1)).toBe(`marketplace_${'x'.repeat(20)}`)
  expect(marketplaceFailure(failed('x'.repeat(33)), 1)).toBe('marketplace_failed')
  expect(UPDATE_MARKETPLACE_ARGV).toEqual(['claude', 'plugin', 'marketplace', 'update', 'halfmarble', '--json'])
  expect(UPDATE_PLUGIN_ARGV).toEqual(['claude', 'plugin', 'update', 'usage-feed@halfmarble', '--json'])
})

test('update pure: a rejected run is a timeout or not started', () => {
  expect(updateRejectCode('Error: process.run timed out after 120000 ms', 10)).toBe('timeout')
  expect(updateRejectCode('spawn ENOENT', 120_000)).toBe('timeout')
  expect(updateRejectCode('spawn ENOENT', 5)).toBe('not_started')
})

test('update pure: every update says can_update; update_result is carried when there is one, and survives dropped tabs', () => {
  const snap = { ...emptySnap(), seq: 1 }
  const rec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: null, effort: null })
  expect(buildUpdate(snap, true, rec, 1)).toMatchObject({ can_update: true })
  expect(buildUpdate(snap, true, rec, 1)).not.toHaveProperty('update_result')
  const r = { token: TOKEN, outcome: 'updated' as const, old_version: '1.2.0', new_version: '1.2.1' }
  const u = buildUpdate(snap, true, rec, 1, true, null, r)
  expect(u).toMatchObject({ can_update: true, reads_tabs: true, update_result: r })
  const big = buildUpdate(snap, true, rec, 1, true, { read_at: 5, windows: Array.from({ length: 16 }, () => Array.from({ length: 3 }, () => ({ n: '字'.repeat(80), f: '字'.repeat(80) }))) }, r)
  const t = updateText(big)
  expect(t.droppedTabs).toBe(true)
  expect(JSON.parse(t.text)).toMatchObject({ can_update: true, update_result: r })
})

test('tabs pure: reads_tabs and tabs in the update; tabs past 16,000 bytes are dropped, 3-byte units counted as bytes', () => {
  const snap = { ...emptySnap(), seq: 1 }
  const rec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: null, effort: null })
  expect(buildUpdate(snap, true, rec, 1)).not.toHaveProperty('reads_tabs')
  expect(buildUpdate(snap, true, rec, 1)).not.toHaveProperty('tabs')
  const small = buildUpdate(snap, true, rec, 1, true, { read_at: 5, ...TABS })
  expect(small).toMatchObject({ mod: '1.31.0', reads_tabs: true, tabs: { read_at: 5, ...TABS } })
  expect(updateText(small)).toEqual({ text: JSON.stringify(small), droppedTabs: false })
  const big = buildUpdate(snap, true, rec, 1, true, {
    read_at: 5,
    windows: Array.from({ length: 16 }, () => Array.from({ length: 3 }, () => ({ n: '字'.repeat(80), f: '字'.repeat(80) }))),
  })
  const r = updateText(big)
  expect(r.droppedTabs).toBe(true)
  expect(JSON.parse(r.text)).not.toHaveProperty('tabs')
  expect(JSON.parse(r.text)).toMatchObject({ reads_tabs: true, kind: 'update' })
})

test('tabs pure: TABS_SCRIPT joins titles by the unit separator and falls back to the window name', () => {
  expect(TABS_SCRIPT).toContain('character id 31')
  expect(TABS_SCRIPT).toContain('title of every radio button of tab group 1 of w')
  expect(TABS_SCRIPT).toContain('name of w')
  expect(TABS_SCRIPT).toContain('if out is "" and frontmost then set out to character id 30')
  expect(TABS_SCRIPT.endsWith('return out\n')).toBe(true)
})

test('tabs: every update says reads_tabs; a reply of {} starts no read and adds no tabs', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  await w.clock.advance(30_000)
  expect(w.sent.length).toBeGreaterThan(1)
  for (const s of w.sent) {
    expect(s.body.reads_tabs).toBe(true)
    expect(s.body).not.toHaveProperty('tabs')
  }
  expect(w.runs.length).toBe(0)
})

test('tabs: a 200 with {"tabs":true} starts the read every 2 s by osascript, and the next update carries the windows', async ($, on) => {
  const w = wire(on, { fetch: () => asks, run: () => runOk(out([t1, t2])) })
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBe(1)
  expect(w.sent[0]!.body).not.toHaveProperty('tabs')
  expect(w.runs.length).toBe(0)
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(1)
  expect(w.runs[0].argv).toEqual(['/usr/bin/osascript', '-e', TABS_SCRIPT])
  expect(w.runs[0].init.timeoutMs).toBe(1500)
  // the first reading is a change: sent at once, without waiting for the heartbeat
  expect(w.sent.length).toBe(2)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, ...TABS })
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(2)
  // the same windows are no change; the heartbeat carries them
  expect(w.sent.length).toBe(2)
  await w.clock.advance(6000)
  expect(w.runs.length).toBe(5)
  expect(w.sent.length).toBe(3)
  expect(last(w).tabs.windows).toEqual(TABS.windows)
  expect(last(w).tabs.read_at).toBeGreaterThanOrEqual(NOW / 1000 + 8)
})

test('tabs: a change of windows is sent at once', async ($, on) => {
  let reading = out([t1])
  const w = wire(on, { fetch: () => asks, run: () => runOk(reading) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(w.sent.length).toBe(2)
  expect(last(w).tabs.windows).toEqual([[{ n: 'alpha:fix_parser', f: 'alpha' }]])
  reading = out([t2, t1])
  await w.clock.advance(2000)
  expect(w.sent.length).toBe(3)
  expect(last(w).tabs.windows).toEqual([[{ n: 'beta:write_tests', f: 'beta' }, { n: 'alpha:fix_parser', f: 'alpha' }]])
})

for (const [what, reply] of [
  ['a body that is not JSON', { value: { status: 200, ok: true, text: 'tabs' } }],
  ['tabs not true', { value: { status: 200, ok: true, text: '{"tabs":"yes"}' } }],
  ['a status other than 200', { value: { status: 204, ok: true, text: '{"tabs":true}' } }],
  ['a refusal', { value: { status: 500, ok: false, text: '{"tabs":true}' } }],
] as const) {
  test(`tabs: a reply with ${what} asks nothing`, async ($, on) => {
    const w = wire(on, { fetch: () => reply, run: () => runOk(out([t1])) })
    await start($)
    await w.clock.settle()
    await w.clock.advance(6000)
    expect(w.runs.length).toBe(0)
    expect(last(w)).not.toHaveProperty('tabs')
  })
}

test('tabs: two candidates, one asking: the read starts', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const w = wire(on, { fetch: e => (String(e.init.socketPath).includes('com.a.b') ? asks : ok), run: () => runOk(out([t1])) })
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBe(2)
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(1)
  expect(w.sent[w.sent.length - 1]!.body.tabs.windows).toEqual([[{ n: 'alpha:fix_parser', f: 'alpha' }]])
})

test('tabs: when a send gets no ask the read stops and the reading is forgotten', async ($, on) => {
  let asking = true
  const w = wire(on, { fetch: () => (asking ? asks : ok), run: () => runOk(out([t1])) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(1)
  expect(last(w)).toHaveProperty('tabs')
  asking = false
  await w.clock.advance(8000)
  // the heartbeat at 10 s was the send that got {}
  const n = w.runs.length
  expect(last(w)).toHaveProperty('tabs')
  await w.clock.advance(10_000)
  expect(w.runs.length).toBe(n)
  expect(last(w)).not.toHaveProperty('tabs')
  expect(last(w).reads_tabs).toBe(true)
})

test('tabs: an app gone (a send that fails) turns the ask off', async ($, on) => {
  let gone = false
  const w = wire(on, {
    fetch: () => {
      if (gone) throw new Error('ECONNREFUSED')
      return asks
    },
    run: () => runOk(out([t1])),
  })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  const n = w.runs.length
  gone = true
  await w.clock.advance(10_000)
  const m = w.runs.length
  await w.clock.advance(10_000)
  expect(w.runs.length).toBe(m)
  expect(m).toBeGreaterThanOrEqual(n)
})

test('tabs: one read in flight at most, a tick during a read is skipped', async ($, on) => {
  const h = holder()
  const w = wire(on, { fetch: () => asks, run: () => h.hook() })
  await start($)
  await w.clock.settle()
  await w.clock.advance(10_000)
  expect(w.runs.length).toBe(1)
  h.release(runOk(out([t1])))
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(2)
  // No read stays held at this test's end; the next test is the one that leaves a read held
  h.release(runOk(out([t1])))
  await w.clock.settle()
})

test('tabs: a read is left held when its test ends (this test cannot fail by itself: a rejection the mod left unhandled fails the file after its last test, on some runs only)', async ($, on) => {
  const w = wire(on, { fetch: () => asks, run: () => new Promise(() => undefined) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(10_000)
  expect(w.runs.length).toBe(1)
  // The read is left held on purpose, as one is when the module unloads mid-read: the engine rejects it once this test's
  // environment goes and refuses the call the mod makes next. A rejection nothing handled there fails the file after its
  // last test (on some runs only: it must arrive while the file still runs), so this test shows nothing by itself.
})

test('tabs: Accessibility refused: refused "accessibility", then one read every 30 s until a read succeeds', async ($, on) => {
  let fail = true
  const w = wire(on, {
    fetch: () => asks,
    run: () => (fail ? runFail('execution error: osascript is not allowed assistive access. (-25211)') : runOk(out([t1]))),
  })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(1)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, refused: 'accessibility' })
  await w.clock.advance(28_000)
  expect(w.runs.length).toBe(1)
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(2)
  await w.clock.advance(28_000)
  expect(w.runs.length).toBe(2)
  fail = false
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(3)
  expect(last(w).tabs.windows).toEqual([[{ n: 'alpha:fix_parser', f: 'alpha' }]])
  expect(last(w).tabs).not.toHaveProperty('refused')
  // the cadence is back to 2 s
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(4)
})

test('tabs: Apple Events refused: refused "automation"', async ($, on) => {
  const w = wire(on, { fetch: () => asks, run: () => runFail('execution error: Not authorized to send Apple events to System Events. (-1743)') })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, refused: 'automation' })
})

test('tabs: a timeout before any reading is failed "timeout", then the slow cadence', async ($, on) => {
  const w = wire(on, {
    fetch: () => asks,
    run: () => ({ deny: 'process.run timed out after 1500 ms' }),
  })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, failed: 'timeout' })
  await w.clock.advance(28_000)
  expect(w.runs.length).toBe(1)
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(2)
})

test('tabs: another failure is failed "error" and keeps the 2 s cadence', async ($, on) => {
  const w = wire(on, {
    fetch: () => asks,
    run: () => ({ deny: 'spawn ENOENT' }),
  })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, failed: 'error' })
  await w.clock.advance(4000)
  expect(w.runs.length).toBe(3)
})

test('tabs: a timeout after a good reading sends stalled beside the kept windows; the next good read removes it', async ($, on) => {
  let mode: 'ok' | 'timeout' = 'ok'
  const w = wire(on, {
    fetch: () => asks,
    run: () => {
      if (mode === 'timeout') return { deny: 'timed out' }
      return runOk(out([t1, t2]))
    },
  })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, ...TABS })
  mode = 'timeout'
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, ...TABS, stalled: 'timeout' })
  mode = 'ok'
  // slow cadence after the timeout: the next read is 30 s after the timed-out one
  await w.clock.advance(28_000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, ...TABS, stalled: 'timeout' })
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 34, ...TABS })
})

test('tabs: a read with no window keeps the last reading', async ($, on) => {
  let reading = out([t1, t2])
  const w = wire(on, { fetch: () => asks, run: () => runOk(reading) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  const n = w.sent.length
  reading = ''
  await w.clock.advance(2000)
  expect(w.sent.length).toBe(n)
  await w.clock.advance(6000)
  expect(last(w).tabs.windows).toEqual(TABS.windows)
})

test('tabs: two reads in a row with no window while Terminal is in front send the kept windows as empty at once; a window ends it', async ($, on) => {
  let reading = out([t1, t2])
  const w = wire(on, { fetch: () => asks, run: () => runOk(reading) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  const n = w.sent.length
  // front, away, front: never two in a row
  for (const r of ['\x1e\n', '\n', '\x1e\n']) {
    reading = r
    await w.clock.advance(2000)
  }
  expect(w.sent.slice(n).every(s => s.body.tabs.empty === undefined)).toBe(true)
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 2, ...TABS, empty: true })
  reading = '\n'
  await w.clock.advance(12_000)
  expect(last(w).tabs.empty).toBe(true)
  reading = out([t1])
  await w.clock.advance(2000)
  expect(last(w).tabs).toEqual({ read_at: NOW / 1000 + 24, windows: [[{ n: 'alpha:fix_parser', f: 'alpha' }]] })
})

test('tabs: when the asking ends, an empty read with Terminal in front before it does not count as the first of two after it', async ($, on) => {
  let asking = true
  let reading = out([t1, t2])
  const w = wire(on, { fetch: () => (asking ? asks : { value: { status: 200, ok: true, text: '{}' } }), run: () => runOk(reading) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  reading = '\x1e\n'
  asking = false
  // the second empty read sends the mark at once, and the reply to that send ends the asking
  await w.clock.advance(12_000)
  const runs = w.runs.length
  asking = true
  while (w.runs.length === runs) await w.clock.advance(1000)
  await w.clock.settle()
  expect(last(w).tabs).toEqual({ read_at: expect.any(Number), windows: [] })
  await w.clock.advance(2000)
  expect(last(w).tabs.empty).toBe(true)
})

test('tabs: a body that would pass 16,000 bytes is sent without tabs', async ($, on) => {
  const name = '字'.repeat(80)
  const titles = Array.from({ length: 16 }, (_, i) => [0, 1, 2].map(j => `~/work/${name} — ✳ ${name} — claude`))
  const w = wire(on, { fetch: () => asks, run: () => runOk(out(...titles)) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(1)
  expect(w.sent.length).toBe(2)
  expect(last(w)).not.toHaveProperty('tabs')
  expect(last(w).reads_tabs).toBe(true)
})

test('tabs: session.end stops the reader', async ($, on) => {
  const w = wire(on, { fetch: () => asks, run: () => runOk(out([t1])) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(2000)
  expect(w.runs.length).toBe(1)
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  await w.clock.advance(10_000)
  expect(w.runs.length).toBe(1)
})

test('tabs: nothing of a title is written to $.state', async ($, on) => {
  const w = wire(on, { fetch: () => asks, run: () => runOk(out([t1])) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(4000)
  expect(JSON.stringify(w.saved)).not.toContain('fix_parser')
})

// ---------------------------------------------------------------- the update devTopBars asks for

const tokenReply = (t: string, tabs = false) => ({ value: { status: 200, ok: true, text: JSON.stringify(tabs ? { tabs: true, update: t } : { update: t }) } })
const updateRuns = (w: ReturnType<typeof wire>) => w.runs.filter(r => r.argv[0] === 'claude')
const cliOk = (stdout: string) => runOk(stdout + '\n')

// The two commands answered as the CLI does, each by its argv
const cli = (e: any) => (e.argv[2] === 'marketplace' ? cliOk(J_MARKETPLACE) : cliOk(J_UPDATED))

test('update: a 200 with a token runs the marketplace update, then the plugin update, once; both with --json and 120 s', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: cli })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).map(r => r.argv)).toEqual([UPDATE_MARKETPLACE_ARGV, UPDATE_PLUGIN_ARGV])
  expect(updateRuns(w).map(r => r.init.timeoutMs)).toEqual([120000, 120000])
  // the result is a change: sent at once, with the token the app gave
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'updated', old_version: '0.3.0', new_version: '0.4.0' })
  expect(last(w).can_update).toBe(true)
  // the same token again, on later replies: nothing runs, and the result stays in each message
  await w.clock.advance(30_000)
  expect(updateRuns(w).length).toBe(2)
  expect(last(w).update_result.token).toBe(TOKEN)
  expect(w.sent.length).toBeGreaterThan(2)
})

test('update: a token beside tabs starts both the update and the read', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN, true), run: e => (e.argv[0] === 'claude' ? cli(e) : runOk(out([t1]))) })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(2)
  await w.clock.advance(2000)
  expect(w.runs.some(r => r.argv[0] === '/usr/bin/osascript')).toBe(true)
})

test('update: a reply without a token, or with a bad one, runs nothing and adds no result', async ($, on) => {
  let text = '{}'
  const w = wire(on, { fetch: () => ({ value: { status: 200, ok: true, text } }), run: cli })
  await start($)
  await w.clock.settle()
  text = '{"update":"ABCDEF0123456789"}'
  await w.clock.advance(10_000)
  expect(w.runs.length).toBe(0)
  for (const s of w.sent) expect(s.body).not.toHaveProperty('update_result')
})

test('update: a token in a reply that is not a 200 runs nothing', async ($, on) => {
  const w = wire(on, { fetch: () => ({ value: { status: 500, ok: false, text: `{"update":"${TOKEN}"}` } }), run: cli })
  await start($)
  await w.clock.settle()
  expect(w.runs.length).toBe(0)
})

test('update: a new token while the first is running runs nothing; after it ends, the new token runs', async ($, on) => {
  let token = TOKEN
  const h = holder()
  const w = wire(on, { fetch: () => tokenReply(token), run: e => (e.argv[2] === 'marketplace' ? h.hook() : cliOk(J_UPDATED)) })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(1)
  token = TOKEN2
  await w.clock.advance(10_000)
  expect(updateRuns(w).length).toBe(1)
  h.release(cliOk(J_MARKETPLACE))
  await w.clock.settle()
  // the first token's result went out, and the reply to it carried the second token, which now runs
  expect(w.sent.some(s => s.body.update_result?.token === TOKEN)).toBe(true)
  expect(updateRuns(w).length).toBe(3)
  h.release(cliOk(J_MARKETPLACE))
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(4)
  expect(last(w).update_result.token).toBe(TOKEN2)
})

test('update: the marketplace command failing skips the plugin command', async ($, on) => {
  const nf = JSON.stringify({ command: 'marketplace-update', outcome: 'failed', failureCode: 'not_found' })
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: () => ({ value: { exitCode: 1, stdout: nf + '\n', stderr: 'x', isStdoutTruncated: false, isStderrTruncated: false } }) })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).map(r => r.argv)).toEqual([UPDATE_MARKETPLACE_ARGV])
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'failed', failure_code: 'marketplace_not_found' })
})

test('update: the plugin command failing is failed with its code', async ($, on) => {
  const w = wire(on, {
    fetch: () => tokenReply(TOKEN),
    run: e => (e.argv[2] === 'marketplace' ? cliOk(J_MARKETPLACE) : runFail(FAIL_LINE)),
  })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(2)
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'failed', failure_code: 'unreadable' })
})

test('update: an up-to-date answer is sent as up_to_date', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: e => (e.argv[2] === 'marketplace' ? cliOk(J_MARKETPLACE) : cliOk(J_UP_TO_DATE)) })
  await start($)
  await w.clock.settle()
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'up_to_date', old_version: '0.3.0', new_version: '0.3.0' })
})

test('update: a rejected run is timeout, or not_started when it never began', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: () => ({ deny: 'process.run timed out after 120000 ms' }) })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(1)
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'failed', failure_code: 'timeout' })
})

test('update: a command that cannot start is not_started', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: () => ({ deny: 'spawn claude ENOENT' }) })
  await start($)
  await w.clock.settle()
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'failed', failure_code: 'not_started' })
})

test('update: the plugin command rejected after the marketplace worked is timeout', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: e => (e.argv[2] === 'marketplace' ? cliOk(J_MARKETPLACE) : { deny: 'timed out' }) })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(2)
  expect(last(w).update_result).toEqual({ token: TOKEN, outcome: 'failed', failure_code: 'timeout' })
})

test('update: a message is not delayed while the runs hang, and the late result is sent after', async ($, on) => {
  const h = holder()
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: () => h.hook() })
  await start($)
  await w.clock.settle()
  expect(updateRuns(w).length).toBe(1)
  // the session's events and the heartbeat still send, without a result
  const n = w.sent.length
  await prompt($)
  await w.clock.settle()
  expect(w.sent.length).toBe(n + 1)
  expect(word(last(w).state.main)).toBe('busy')
  await w.clock.advance(10_000)
  expect(w.sent.length).toBeGreaterThan(n + 1)
  for (const s of w.sent) expect(s.body).not.toHaveProperty('update_result')
  expect(updateRuns(w).length).toBe(1)
  h.release(cliOk(J_MARKETPLACE))
  await w.clock.settle()
  h.release(cliOk(J_UPDATED))
  await w.clock.settle()
  expect(last(w).update_result.outcome).toBe('updated')
})

test('update: nothing of the commands\' output is sent beyond the bounded fields', async ($, on) => {
  const w = wire(on, { fetch: () => tokenReply(TOKEN), run: cli })
  await start($)
  await w.clock.settle()
  expect(Object.keys(last(w).update_result).sort()).toEqual(['new_version', 'old_version', 'outcome', 'token'])
  expect(JSON.stringify(w.sent)).not.toContain('Restart to apply')
  expect(JSON.stringify(w.saved)).not.toContain('update_result')
})

test('update: after session.end no update starts', async ($, on) => {
  let sessionOver = false
  const w = wire(on, { fetch: () => (sessionOver ? tokenReply(TOKEN) : ok), run: cli })
  await start($)
  await w.clock.settle()
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  sessionOver = true
  await w.clock.advance(20_000)
  expect(updateRuns(w).length).toBe(0)
})

test('wait pure: the reply says wait true only as the boolean, and the longest reply fits 64 bytes', () => {
  expect(parseReply('{"wait":true}')).toEqual({ tabs: false, wait: true, update: null, asks: false, answers: false, permits: false })
  expect(parseReply('{"wait":false}').wait).toBe(false)
  expect(parseReply('{"tabs":true}').wait).toBe(false)
  expect(parseReply('{"wait":1}').wait).toBe(false)
  expect(parseReply('{"wait":"true"}').wait).toBe(false)
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}"}`
  expect(longest.length).toBe(53)
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: false, answers: false, permits: false })
})

test('asks pure: the reply says asks only as an integer of 2 or more; the longest reply is 62 bytes and parses whole', () => {
  const asks = (t: unknown) => parseReply(t).asks
  expect(asks('{"asks":2}')).toBe(true)
  expect(asks('{"asks":3}')).toBe(true)
  expect(asks('{"asks":2.0}')).toBe(true)
  expect(asks(' { "asks" : 2 } ')).toBe(true)
  for (const legacy of ['{}', '{"asks":1}', '{"asks":0}', '{"asks":-2}', '{"asks":"2"}', '{"asks":2.5}', '{"asks":null}', '{"asks":true}', '{"asks":[2]}', '{"asks":{}}', '[2]', 'not json'])
    expect([legacy, asks(legacy)]).toEqual([legacy, false])
  expect(asks(undefined)).toBe(false)
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":2}`
  expect(longest.length).toBe(62)
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: false, permits: false })
  // 129 bytes: refused whole, asks with it
  const over = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":2,"x":"${'y'.repeat(70)}"}`
  expect(over.length).toBeGreaterThan(128)
  expect(parseReply(over)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false })
})

test('wait pure: the answer to a GET is select, none or bad', () => {
  expect(parseWaitReply('{"select":true}')).toBe('select')
  expect(parseWaitReply(' { "select" : true } ')).toBe('select')
  expect(parseWaitReply('{}')).toBe('none')
  expect(parseWaitReply('{"select":false}')).toBe('bad')
  expect(parseWaitReply('{"select":1}')).toBe('bad')
  expect(parseWaitReply('{"select":true,"x":1}')).toBe('bad')
  expect(parseWaitReply('{"x":1}')).toBe('bad')
  expect(parseWaitReply('[]')).toBe('bad')
  expect(parseWaitReply('not json')).toBe('bad')
  expect(parseWaitReply('')).toBe('bad')
  expect(parseWaitReply(undefined)).toBe('bad')
  expect(parseWaitReply(`{"select":true,"x":"${'y'.repeat(60)}"}`)).toBe('bad')
})

test('wait pure: the tty comes only from Apple_Terminal and ttys with 1 to 4 digits', () => {
  expect(parseTtyLine('Apple_Terminal ttys012\n')).toBe('/dev/ttys012')
  expect(parseTtyLine('Apple_Terminal ttys7')).toBe('/dev/ttys7')
  expect(parseTtyLine('Apple_Terminal ttys0123\n')).toBe('/dev/ttys0123')
  expect(parseTtyLine('Apple_Terminal ??\n')).toBe(null)
  expect(parseTtyLine('Apple_Terminal \n')).toBe(null)
  expect(parseTtyLine('')).toBe(null)
  expect(parseTtyLine('Apple_Terminal ttys1; rm\n')).toBe(null)
  expect(parseTtyLine('Apple_Terminal ttys12345\n')).toBe(null)
  expect(parseTtyLine('Apple_Terminal ttys\n')).toBe(null)
  expect(parseTtyLine('Apple_Terminal ttys1" & do shell script "x\n')).toBe(null)
  expect(parseTtyLine('iTerm.app ttys012\n')).toBe(null)
  expect(parseTtyLine(' ttys012\n')).toBe(null)
  expect(parseTtyLine('Apple_Terminal2 ttys012\n')).toBe(null)
  expect(parseTtyLine('Apple_Terminal ttys012\nx')).toBe(null)
  expect(parseTtyLine(undefined)).toBe(null)
})

test('wait pure: the select script holds the tty once and no other input', () => {
  const argv = selectScript('/dev/ttys012')
  expect(argv.filter((_, i) => i % 2 === 0).every(x => x === '-e')).toBe(true)
  const lines = argv.filter((_, i) => i % 2 === 1)
  expect(lines.filter(l => l.includes('/dev/ttys012')).length).toBe(1)
  expect(lines).toEqual([
    'tell application "Terminal"',
    'repeat with w in windows',
    'if tty of tab 1 of w is "/dev/ttys012" then',
    'set index of w to 1',
    'activate',
    'return "ok"',
    'end if',
    'end repeat',
    'return "none"',
    'end tell',
  ])
  expect(selectScript('/dev/ttys7').join('\n')).not.toContain('ttys012')
})

test('wait pure: the constants', () => {
  expect(WAIT_RACE_MS).toBe(28000)
  expect(TTY_SCRIPT[0]).toBe('/bin/sh')
  expect(TTY_SCRIPT[2]).toContain('ps -o tty= -p $PPID')
})

test('pure: isHandoff', () => {
  expect(isHandoff('Everything is committed. Start it in `~/work/alpha` with:\n\n```\nContinue step 2.\n```\n\nSources: x')).toBe(true)
  expect(isHandoff('Start the next session in `~/work/beta` with:\n\n```\nLand stage 2.\n```')).toBe(true)
  expect(isHandoff('If you want a fresh session, start it in `~/work/beta` with:\n\n```\nTake the next item.\n```')).toBe(true)
  expect(isHandoff('Otherwise, start fresh with:\n\n```text\ncd ~/x\nContinue.\n```')).toBe(true)
  expect(isHandoff('Start a new session in `~/work/beta` with this prompt:\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Saved. Prompt for the next session:\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('For your next task, start a fresh session in `~/work/beta`:\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Starting prompt:\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Please continue in a fresh session:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Everything is pushed. Prompts for the fresh sessions:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('This session is large, so start a fresh one. Everything is committed. To continue:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('To start the build session that makes the change:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('To get there, start a session in the worktree with this prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('The docs question, for a session started in the docs folder:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('**Session 2**, started in `~/work/beta`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('When you are ready, start in `~/work/beta`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Open Claude Code in `~/x` and paste this into the prompt to start:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Run `claude` in `~/x`; then type this at the prompt for the build work:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Open a terminal in `~/work/beta`, run `claude`, and paste this into the prompt to start the work:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Suggested next prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Everything is committed. Start prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Prompt to use once the merge is in:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('State is committed; here is the prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('To go on, start fresh:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff("If you'd rather start it by hand, use this prompt:" + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Paste one of two prompts below:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff("The same prompt, if you'd rather paste it:" + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('The prompt is queued there. Type `go` in that folder:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('That loads the queued prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Start it with:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In a new Terminal tab, start a new session in `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In a new Terminal tab, start a new Claude Code session in `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('The list is without the finished item. Please start a fresh session for the next one:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff("If you'd rather start it by hand, copy this prompt:" + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Everything is committed. To go on, use these two prompts:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Use the following two short prompts:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Paste this short handoff prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Paste this handoff prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff("State is committed; here's the prompt:" + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Copy one of two prompts above:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In a new Terminal tab, start a new Claude Code review session in `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Launch Claude Code in `~/work/beta` and paste this:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('To start the review session a second time, give it this:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Start the session a bit later in the worktree folder:' + '\n\n```\nGo on.\n```')).toBe(true)
  // One word of a list in the matcher each, in model.ts's order: each line fails when its word is dropped from its list
  expect(isHandoff('Resume the session with:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Begin fresh with:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Notes for a new session:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Notes for the next session:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Notes for the new sessions:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Notes for the next sessions:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('This session is full, so open a new one:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('This session is full, so open the next one:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('For a session started from the docs folder:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('**Session 2**, started from `~/work/beta`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('When you are ready, start from `~/work/beta`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Open Claude Code from `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Prompt for the review work:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Prompt to start the review:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Or, by hand, use that prompt:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Use one of two prompts below:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('This prompt, if you would rather paste it:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('That prompt, if you would rather paste it:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('The prompt, if you would rather paste it:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('The same prompt, if you would rather paste this:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('The same prompt, if you would rather paste that:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In another Terminal tab, start a fresh session in `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In another Terminal tab, start the next session in `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In another Terminal tab, start a new session from `~/x`:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Start it with:' + '\n\n```txt\nGo on.\n```')).toBe(true)
  expect(isHandoff('Start it with:' + '\n\n```plaintext\nGo on.\n```')).toBe(true)
  // Two that are not list words: the optional "ing" of "starting fresh", and a folder written without backticks
  expect(isHandoff('Starting fresh is best here:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('Start in ~/work/beta:' + '\n\n```\nGo on.\n```')).toBe(true)
  expect(isHandoff('In a second new Terminal tab, start session B with the same command:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('In a second Terminal tab, start a new session and type:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('This is what the new rows look like. These are the three sessions, rebuilt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Start it later. The session list now reads:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Start-up of the session took 3 s:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('To start, type this in session A:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff("The new sessions' rows now read:" + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Use the following system prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Here is the prompt the reviewer got:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('This session started in the main checkout; its log:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('If the prompt asks for a key, paste:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Paste this at the prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Copy it into the prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('At the prompt, paste:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Use this at the prompt to reload:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Paste this in the prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Copy this to the prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Paste this into your prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Open the app and paste this into its prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff("Paste this into Claude Code's prompt below:" + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff("Paste this into Claude's prompt below:" + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Paste this into the input prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Paste this at the prompt, then copy it into the prompt:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Run this in the prompt to start it next to the headless ones:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('You can do it here without starting a new session:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Run it here, without opening a new session:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Do it in place, without needing a new session; type:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('Session 2 ended. It started in the main checkout; its log:' + '\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('1. In a new Terminal tab, start the test session:\n\n```\ncd ~/x\n```')).toBe(false)
  expect(isHandoff('You can close it right now without a new session by typing this here:\n\n```\ngit push\n```')).toBe(false)
  expect(isHandoff('Type this at the prompt:\n\n```\n/reload-plugins\n```')).toBe(false)
  expect(isHandoff('In session A, type:\n\n```\nhi\n```')).toBe(false)
  expect(isHandoff('You can confirm it yourself with:\n\n```bash\ngit status\n```')).toBe(false)
  expect(isHandoff('Either file comes back with:\n\n```\ngit show a:b\n```')).toBe(false)
  expect(isHandoff('Proven it can fail: it failed with:\n\n```\nXCTAssertTrue failed\n```')).toBe(false)
  expect(isHandoff('Start the server with:\n\n```bash\nnpm start\n```')).toBe(false)
  expect(isHandoff('Start a new session with: the prompt below.')).toBe(false)
  expect(isHandoff('')).toBe(false)
  expect(isHandoff(undefined)).toBe(false)
  expect(isHandoff(42)).toBe(false)
})

test('states: a Stop whose reply hands off sends handoff until the next prompt', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  const handoff = 'Start the next session in `~/work/beta` with:\n\n```\nGo on.\n```'
  const seen: string[] = []
  const steps = [
    () => prompt($),
    () => stop($, { last_assistant_message: handoff }),
    () => turn($),
    () => stop($, { agent_id: 'a1', last_assistant_message: 'Done.' }),
    () => stopFail($),
    () => prompt($),
    () => stop($, { last_assistant_message: handoff }),
    () => stop($, { last_assistant_message: 'Short reply.' }),
  ]
  for (const step of steps) {
    const n = w.sent.length
    await step()
    await w.clock.settle()
    seen.push(w.sent.length > n ? `${word(last(w).state.main)}/${last(w).state.handoff === true}` : 'no send')
  }
  expect(seen).toEqual(['busy/false', 'idle/true', 'no send', 'no send', 'no send', 'busy/false', 'idle/true', 'idle/false'])
})

test('pure: handoff in the snapshot', () => {
  expect(emptySnap().handoff).toBe(false)
  const idle = { ...emptySnap(), main: 'idle 5', handoff: true }
  const busy = applyWord(idle, undefined, 'busy', 9)!
  expect(busy.handoff).toBe(false)
  expect(busy.main).toBe('busy 9')
  expect(applyWord(idle, undefined, 'idle', 9)).toBe(null)
  expect(applyWord(idle, undefined, 'waiting', 9)?.handoff).toBe(false)
  expect(applyWord({ ...idle, main: 'busy 5' }, 'ag1', 'busy', 9)?.handoff).toBe(true)
  const same = applyWord({ ...idle, main: 'idle 5' }, undefined, 'idle', 9)
  expect(same).toBe(null)
  const set = applyHandoff({ ...emptySnap(), main: 'idle 5' }, true)!
  expect(set.handoff).toBe(true)
  expect(set.main).toBe('idle 5')
  expect(applyHandoff(set, true)).toBe(null)
  const { handoff: _h, ...old } = emptySnap()
  expect(applyHandoff(old, false)).toBe(null)
  expect(afterClear(set, 50).handoff).toBe(false)
  const rec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: null, effort: null })
  expect(buildUpdate(set, true, rec, 1).state).toMatchObject({ handoff: true })
  expect('handoff' in buildUpdate({ ...set, handoff: false }, true, rec, 1).state).toBe(false)
  expect('handoff' in buildUpdate(old, true, rec, 1).state).toBe(false)
})

test('pure: hasBackground', () => {
  expect(hasBackground({ background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: 'd' }] })).toBe(true)
  expect(hasBackground({ background_tasks: [], session_crons: [{}] })).toBe(true)
  expect(hasBackground({ background_tasks: [], session_crons: [] })).toBe(false)
  expect(hasBackground({})).toBe(false)
  expect(hasBackground({ background_tasks: 'x' })).toBe(false)
  expect(hasBackground({ background_tasks: 'x', session_crons: 3 })).toBe(false)
  expect(hasBackground(undefined)).toBe(false)
  expect(hasBackground(null)).toBe(false)
  expect(hasBackground(42)).toBe(false)
  for (const type of ['subagent', 'workflow', 'cloud session']) expect(hasBackground({ background_tasks: [{ type }] })).toBe(true)
  for (const type of ['monitor', 'dream', 'auto-mode scan', 'memory import', 'MCP task', 'teammate']) expect(hasBackground({ background_tasks: [{ type }] })).toBe(false)
  expect(hasBackground({ background_tasks: [{ type: 'dream' }, { type: 'shell' }] })).toBe(true)
  expect(hasBackground({ background_tasks: ['shell', 3, null, {}] })).toBe(false)
  expect(hasBackground({ background_tasks: [{ type: 'dream' }], session_crons: [{}] })).toBe(true)
  // A Monitor tool's task as Claude Code 2.1.329 lists it (a Stop input captured 2026-11-20): 'monitor' with its command.
  // A plugin's own monitor is listed the same way, so only the id tells them apart.
  const monitorTool = { id: 'bwzjmvexv', type: 'monitor', status: 'running', description: 'id probe 25s sleep', command: 'sleep 25; echo probe-done' }
  const pluginMonitor = { id: 'bplugin01', type: 'monitor', status: 'running', description: 'd', command: 'tail -f x.log' }
  const ids = new Set(['bwzjmvexv'])
  expect(hasBackground({ background_tasks: [monitorTool], session_crons: [] }, ids)).toBe(true)
  expect(hasBackground({ background_tasks: [pluginMonitor, monitorTool] }, ids)).toBe(true)
  expect(hasBackground({ background_tasks: [monitorTool], session_crons: [] })).toBe(false)
  expect(hasBackground({ background_tasks: [monitorTool] }, new Set(['other']))).toBe(false)
  expect(hasBackground({ background_tasks: [pluginMonitor] }, ids)).toBe(false)
  // A WebSocket Monitor the tool started carries no command (Stop captured 2026-11-20): counted by its id alone
  const wsMonitor = { id: 'sbbjwe32w', type: 'monitor', status: 'running', description: 'ws id probe' }
  expect(hasBackground({ background_tasks: [wsMonitor] }, new Set(['sbbjwe32w']))).toBe(true)
  expect(hasBackground({ background_tasks: [wsMonitor] }, ids)).toBe(false)
  // MCP monitors carry server and tool, WebSocket ones (ambient among them) nothing: not counted unless their id is one
  expect(hasBackground({ background_tasks: [{ id: 'm1', type: 'monitor', status: 'running', description: 'd', server: 's', tool: 't' }] }, ids)).toBe(false)
  for (const id of [undefined, null, 3, {}, ['bwzjmvexv']]) expect(hasBackground({ background_tasks: [{ type: 'monitor', id, command: 'x' }] }, ids)).toBe(false)
  // The id counts whatever the type (2.1.325 listed the Monitor tool's task as 'shell'); an uncounted type with another id does not
  expect(hasBackground({ background_tasks: [{ id: 'bwzjmvexv', type: 'dream' }] }, ids)).toBe(true)
  for (const type of ['dream', 'auto-mode scan', 'MCP task', 'teammate']) expect(hasBackground({ background_tasks: [{ type, id: 'x', command: 'x' }] }, ids)).toBe(false)
})

test('pure: monitorTaskId', () => {
  // A Monitor PostToolUse as Claude Code 2.1.329 gives it (captured 2026-11-20)
  const post = {
    hook_event_name: 'PostToolUse',
    tool_name: 'Monitor',
    tool_input: { description: 'id probe 25s sleep', timeout_ms: 300000, command: 'sleep 25; echo probe-done' },
    tool_response: { taskId: 'bwzjmvexv', timeoutMs: 300000, persistent: false },
    tool_use_id: 'toolu_018radvcph1Ex7YLCk393MR5',
  }
  expect(monitorTaskId(post)).toBe('bwzjmvexv')
  // A WebSocket Monitor's PostToolUse: a url instead of a command, the same taskId field
  expect(monitorTaskId({ ...post, tool_input: { description: 'ws id probe', timeout_ms: 300000, ws: { url: 'ws://127.0.0.1:48731/' } }, tool_response: { taskId: 'sbbjwe32w', timeoutMs: 300000, persistent: false } })).toBe('sbbjwe32w')
  expect(monitorTaskId({ ...post, tool_name: 'Bash' })).toBe(null)
  expect(monitorTaskId({ ...post, tool_name: 'monitor' })).toBe(null)
  expect(monitorTaskId({ ...post, tool_response: { task_id: 'bwzjmvexv' } })).toBe(null)
  for (const tool_response of [undefined, null, 'bwzjmvexv', 3, []]) expect(monitorTaskId({ ...post, tool_response })).toBe(null)
  for (const taskId of [undefined, null, 3, '', 'a'.repeat(65), 'a b', 'a/b', '../x']) expect(monitorTaskId({ ...post, tool_response: { taskId } })).toBe(null)
  expect(monitorTaskId({ ...post, tool_response: { taskId: 'a'.repeat(64) } })).toBe('a'.repeat(64))
  expect(monitorTaskId({ ...post, tool_response: { taskId: 'A-z_9' } })).toBe('A-z_9')
  for (const e of [undefined, null, 42, 'x']) expect(monitorTaskId(e)).toBe(null)
})

test('pure: keepMonitorId keeps the newest MONITOR_IDS_MAX', () => {
  const ids = new Set<string>()
  for (let i = 0; i < MONITOR_IDS_MAX + 2; i++) keepMonitorId(ids, `b${i}`)
  expect(ids.size).toBe(MONITOR_IDS_MAX)
  expect(ids.has('b0')).toBe(false)
  expect(ids.has('b1')).toBe(false)
  expect(ids.has('b2')).toBe(true)
  expect(ids.has(`b${MONITOR_IDS_MAX + 1}`)).toBe(true)
  // Kept again, an id becomes the newest
  keepMonitorId(ids, 'b2')
  keepMonitorId(ids, 'new')
  expect(ids.has('b2')).toBe(true)
  expect(ids.has('b3')).toBe(false)
  expect(ids.size).toBe(MONITOR_IDS_MAX)
})

test('states: a Stop with background work sends background until the next prompt', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  const work = [{ id: 'b1', type: 'shell', status: 'running', description: 'd' }]
  const seen: string[] = []
  const steps = [
    () => prompt($),
    () => stop($, { background_tasks: work }),
    () => turn($),
    () => stop($, { agent_id: 'a1', background_tasks: work }),
    () => prompt($),
    () => stop($, { session_crons: [{}] }),
    () => stop($, { background_tasks: [], session_crons: [] }),
  ]
  for (const step of steps) {
    const n = w.sent.length
    await step()
    await w.clock.settle()
    seen.push(w.sent.length > n ? `${word(last(w).state.main)}/${last(w).state.background === true}` : 'no send')
  }
  expect(seen).toEqual(['busy/false', 'idle/true', 'no send', 'no send', 'busy/false', 'idle/true', 'idle/false'])
})

test('states: a Stop sends background for a task the Monitor tool started, never for a plugin\'s own monitor', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  // The Monitor tool's task as Claude Code 2.1.329 lists it (Stop inputs captured 2026-11-20); a plugin's monitor as
  // read in 2.1.329's code and a subagent's taken to be the same: all 'monitor' with a command
  const monitorTool = { id: 'bwzjmvexv', type: 'monitor', status: 'running', description: 'd', command: 'sleep 25; echo probe-done' }
  const agentMonitor = { id: 'bagent001', type: 'monitor', status: 'running', description: 'd', command: 'sleep 9' }
  const pluginMonitor = { id: 'bplugin01', type: 'monitor', status: 'running', description: 'd', command: 'tail -f x.log' }
  const mcpMonitor = { id: 'm1', type: 'monitor', status: 'running', description: 'd', server: 's', tool: 't' }
  const monitorCall = (taskId: string, extra: object = {}) =>
    tool($, { tool_name: 'Monitor', tool_input: { command: 'x', description: 'd' }, tool_response: { taskId, timeoutMs: 300000, persistent: false }, ...extra })
  const seen: string[] = []
  // Each step's send, or "no send"; the tool calls between them are not recorded
  const record = async (step: () => Promise<unknown>) => {
    const n = w.sent.length
    await step()
    await w.clock.settle()
    seen.push(w.sent.length > n ? `${word(last(w).state.main)}/${last(w).state.background === true}` : 'no send')
  }
  const quiet = async (step: () => Promise<unknown>) => {
    await step()
    await w.clock.settle()
  }
  await record(() => prompt($))
  await record(() => stop($, { background_tasks: [pluginMonitor, mcpMonitor], session_crons: [] }))
  await record(() => prompt($))
  // A taskId from another tool is not noted
  await quiet(() => tool($, { tool_response: { taskId: 'bplugin01' } }))
  await quiet(() => monitorCall('bwzjmvexv'))
  await record(() => stop($, { background_tasks: [pluginMonitor, monitorTool], session_crons: [] }))
  await record(() => prompt($))
  await record(() => stop($, { background_tasks: [pluginMonitor], session_crons: [] }))
  await record(() => prompt($))
  // A subagent's Monitor call is noted too
  await quiet(() => monitorCall('bagent001', { agent_id: 'a1' }))
  await record(() => stop($, { background_tasks: [agentMonitor], session_crons: [] }))
  expect(seen).toEqual(['busy/false', 'idle/false', 'busy/false', 'idle/true', 'busy/false', 'idle/false', 'busy/false', 'idle/true'])
})

test('the Monitor task ids are never written to $.state or sent', async ($, on) => {
  const w = wire(on)
  await start($)
  await prompt($)
  await tool($, { tool_name: 'Monitor', tool_input: { command: 'sleep 1' }, tool_response: { taskId: 'bsecret01' } })
  await stop($, { background_tasks: [{ id: 'bsecret01', type: 'monitor', status: 'running', description: 'd', command: 'sleep 1' }] })
  await w.clock.settle()
  expect(last(w).state.background).toBe(true)
  expect(JSON.stringify(w.saved)).not.toContain('bsecret01')
  for (const s of w.sent) expect(JSON.stringify(s.body)).not.toContain('bsecret01')
})

test('pure: background in the snapshot', () => {
  expect(emptySnap().background).toBe(false)
  const idle = { ...emptySnap(), main: 'idle 5', background: true }
  const busy = applyWord(idle, undefined, 'busy', 9)!
  expect(busy.background).toBe(false)
  expect(busy.main).toBe('busy 9')
  expect(applyWord(idle, undefined, 'idle', 9)).toBe(null)
  expect(applyWord(idle, undefined, 'waiting', 9)?.background).toBe(false)
  expect(applyWord({ ...idle, main: 'busy 5' }, 'ag1', 'busy', 9)?.background).toBe(true)
  const set = applyBackground({ ...emptySnap(), main: 'idle 5' }, true)!
  expect(set.background).toBe(true)
  expect(set.main).toBe('idle 5')
  expect(applyBackground(set, true)).toBe(null)
  const { background: _b, ...old } = emptySnap()
  expect(applyBackground(old, false)).toBe(null)
  expect(applyBackground(old, true)?.background).toBe(true)
  expect(afterClear(set, 50).background).toBe(false)
  const rec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: null, effort: null })
  expect(buildUpdate(set, true, rec, 1).state).toMatchObject({ background: true })
  expect('background' in buildUpdate({ ...set, background: false }, true, rec, 1).state).toBe(false)
  expect('background' in buildUpdate(old, true, rec, 1).state).toBe(false)
})

// ---------------------------------------------------------------- the ask and the surface

const bytes = (s: string) => new TextEncoder().encode(s).length
const q = (question: string, labels: string[], multiSelect = false, header = 'HDR-SECRET') => ({
  question,
  header,
  multiSelect,
  options: labels.map(label => ({ label, description: 'DESC-SECRET' })),
})
const askPerm = ($: any, extra: object = {}) => perm($, { tool_name: 'AskUserQuestion', tool_input: { questions: [q('Which one?', ['A', 'B'])] }, ...extra })
const ASKED: Ask = { kind: 'question', questions: [{ question: 'Which one?', options: ['A', 'B'], multi: false }] }
const recOf = () => buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: null, effort: null })

test('ask pure: a permission sends the tool name only, never its input', () => {
  const a = askOf({ tool_name: 'Bash', tool_input: { command: 'curl -H "token: CMD-SECRET" x', description: 'd' } })
  expect(a).toEqual({ kind: 'permission', tool: 'Bash' })
  expect(JSON.stringify(a)).not.toContain('CMD-SECRET')
  expect(askOf({ tool_name: 'mcp__' + 'x'.repeat(100) })).toEqual({ kind: 'permission', tool: 'mcp__' + 'x'.repeat(ASK_LABEL_MAX - 6) + '…' })
  expect(askOf({ tool_input: {} })).toBe(null)
  expect(askOf({ tool_name: '' })).toBe(null)
  expect(askOf(null)).toBe(null)
})

test('ask pure: a question keeps 4 questions of 4 options, each text cut with "…"; no header or description', () => {
  const long = 'q'.repeat(ASK_QUESTION_MAX + 1)
  const label = 'l'.repeat(ASK_LABEL_MAX + 1)
  const five = ['1', '2', '3', '4', '5']
  const a = askOf({
    tool_name: 'AskUserQuestion',
    tool_input: { questions: [q(long, [label, ...five], true), q('b', five), q('c', []), q('d', ['x']), q('e', ['y'])] },
  })
  expect(a?.kind).toBe('question')
  if (a?.kind !== 'question') return
  expect(a.questions.length).toBe(ASK_QUESTIONS_MAX)
  expect(a.questions.map(x => x.question)).toEqual(['q'.repeat(ASK_QUESTION_MAX - 1) + '…', 'b', 'c', 'd'])
  expect(a.questions[0]!.question.length).toBe(ASK_QUESTION_MAX)
  expect(a.questions[0]!.options).toEqual(['l'.repeat(ASK_LABEL_MAX - 1) + '…', '1', '2', '3'])
  expect(a.questions[1]!.options.length).toBe(ASK_OPTIONS_MAX)
  expect(a.questions[0]!.multi).toBe(true)
  expect(a.questions[1]!.multi).toBe(false)
  expect(JSON.stringify(a)).not.toContain('SECRET')
  // a question at its bound is kept whole
  expect(askOf({ tool_name: 'AskUserQuestion', tool_input: { questions: [q('q'.repeat(ASK_QUESTION_MAX), [])] } })).toEqual({
    kind: 'question',
    questions: [{ question: 'q'.repeat(ASK_QUESTION_MAX), options: [], multi: false }],
  })
})

test('ask pure: malformed question input gives a question with what is valid, or none', () => {
  expect(askOf({ tool_name: 'AskUserQuestion' })).toEqual({ kind: 'question', questions: [] })
  expect(askOf({ tool_name: 'AskUserQuestion', tool_input: 'x' })).toEqual({ kind: 'question', questions: [] })
  expect(askOf({ tool_name: 'AskUserQuestion', tool_input: { questions: [null, 3, { question: 7 }, { question: 'ok', options: [null, { label: 2 }, { label: 'L' }] }] } })).toEqual({
    kind: 'question',
    questions: [{ question: 'ok', options: ['L'], multi: false }],
  })
})

test('ask pure: cutText never cuts through a surrogate pair, and a lone half becomes U+FFFD', () => {
  const s = 'a'.repeat(ASK_QUESTION_MAX - 2) + '😀'.repeat(5)
  const c = cutText(s, ASK_QUESTION_MAX)
  expect(c).toBe('a'.repeat(ASK_QUESTION_MAX - 2) + '…')
  expect(cutText('😀'.repeat(3), 6)).toBe('😀😀😀')
  expect(cutText('x\ud83dy\ude00', 10)).toBe('x�y�')
  expect(JSON.stringify(cutText('\ud83d', 5))).toBe('"�"')
})

test('ask pure: pruneAsks forgets an ask whose agent no longer waits; asksToSend gives the waiting ones, 8 agents at most', () => {
  const p: Ask = { kind: 'permission', tool: 'Bash' }
  const asks = new Map<string, Ask>([['', p], ['a1', p], ['a2', p], ['gone', p]])
  const snap = { ...emptySnap(), main: 'busy 5', agents: { a1: 'waiting 5', a2: 'busy 5' } }
  pruneAsks(asks, snap)
  expect([...asks.keys()]).toEqual(['a1'])
  expect(asksToSend(asks, snap, 10)).toEqual({ main: null, agents: { a1: p } })
  const many = new Map<string, Ask>([['', p]])
  const agents: Record<string, string> = {}
  for (let i = 0; i < 12; i++) {
    many.set(`a${i}`, p)
    agents[`a${i}`] = `waiting ${100 + i}`
  }
  const sent = asksToSend(many, { ...emptySnap(), main: 'waiting 1', agents }, 200)
  expect(sent.main).toEqual(p)
  expect(Object.keys(sent.agents).length).toBe(ASK_AGENTS_MAX)
  expect(Object.keys(sent.agents)).toContain('a11')
  expect(Object.keys(sent.agents)).not.toContain('a0')
  expect(askKey(undefined)).toBe('')
  expect(askKey('ag1')).toBe('ag1')
  expect(askKey('x@team')).toBe(agentKey('x@team'))
})

test('surface pure: the entry point first, then the surfaces; daemon in the background, none for claude -p', () => {
  expect(surfaceOf('claude-desktop', [], false)).toBe('desktop')
  expect(surfaceOf('cli', [], false)).toBe('terminal')
  expect(surfaceOf('sdk-cli', [], false)).toBe(null)
  expect(surfaceOf(undefined, ['desktop'], false)).toBe('desktop')
  expect(surfaceOf(undefined, ['terminal'], false)).toBe('terminal')
  expect(surfaceOf(undefined, [{}], false)).toBe(null)
  expect(surfaceOf('claude-desktop', ['desktop'], true)).toBe('daemon')
  expect(surfaceOf('cli', ['terminal'], true)).toBe('daemon')
  // the entry point wins over the surfaces
  expect(surfaceOf('cli', ['desktop'], false)).toBe('terminal')
  expect(surfaceOf('claude-desktop', ['terminal'], false)).toBe('desktop')
})

test('ask body: a 4-question, 4-option ask with every text at its bound, in 3-byte characters, is sent whole under 64,000 bytes on the full wire', () => {
  const big = askOf({
    tool_name: 'AskUserQuestion',
    tool_input: { questions: Array.from({ length: 4 }, () => q('字'.repeat(ASK_QUESTION_MAX + 50), Array.from({ length: 4 }, () => '字'.repeat(ASK_LABEL_MAX + 50)), true)) },
  })!
  expect(big.kind === 'question' && big.questions.map(x => x.question.length)).toEqual([2000, 2000, 2000, 2000])
  const u = buildUpdate({ ...emptySnap(), seq: 1, main: 'waiting 1' }, true, recOf(), 1, true, null, null, { asks: { main: big, agents: {} }, surface: 'desktop' })
  const t = updateText(u, WIRE_FULL)
  expect(bytes(t.text)).toBeGreaterThan(BODY_MAX_BYTES_LEGACY)
  expect(bytes(t.text)).toBeLessThanOrEqual(BODY_MAX_BYTES_FULL)
  expect(JSON.parse(t.text).state.ask).toEqual(big)
  expect(JSON.parse(t.text).surface).toBe('desktop')
  // the legacy wire sends the same ask with each question cut to 300 units, the whole of it under 16,000 bytes
  const l = updateText(u)
  expect(bytes(l.text)).toBeLessThanOrEqual(BODY_MAX_BYTES_LEGACY)
  const sent = JSON.parse(l.text).state.ask
  expect(sent.questions.map((x: { question: string }) => x.question)).toEqual(Array.from({ length: 4 }, () => '字'.repeat(ASK_QUESTION_LEGACY_MAX - 1) + '…'))
  expect(sent.questions[0].options).toEqual(big.kind === 'question' ? big.questions[0]!.options : [])
  expect(updateText(u, WIRE_LEGACY)).toEqual(l)
})

test('ask body: legacy, past 16,000 bytes: tabs go first, then the subagents\' asks, then the main question is cut shorter, then its text', () => {
  // control characters: each is sent as \u00XX, 6 bytes
  const heavy = (n: number) => '\u0001'.repeat(n)
  const worst = askOf({
    tool_name: 'AskUserQuestion',
    tool_input: { questions: Array.from({ length: 4 }, () => q(heavy(ASK_QUESTION_LEGACY_MAX), Array.from({ length: 4 }, () => heavy(ASK_LABEL_MAX)))) },
  })!
  const small: Ask = { kind: 'question', questions: [{ question: 'Which?', options: ['A'], multi: false }] }
  const snap = { ...emptySnap(), seq: 1, main: 'waiting 1' }
  const bigTabs = { read_at: 5, windows: Array.from({ length: 16 }, () => Array.from({ length: 3 }, () => ({ n: '字'.repeat(80), f: '字'.repeat(80) }))) }
  // 1. tabs alone over: tabs go, the asks stay
  const a = updateText(buildUpdate(snap, true, recOf(), 1, true, bigTabs, null, { asks: { main: small, agents: { a1: small } } }))
  expect(a.droppedTabs).toBe(true)
  expect(JSON.parse(a.text).state).toMatchObject({ ask: small, agent_asks: { a1: small } })
  // 2. the subagents' asks over: they go, the main ask stays whole
  const agents = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`a${i}`, worst]))
  const b = updateText(buildUpdate(snap, true, recOf(), 1, true, null, null, { asks: { main: small, agents } }))
  expect(b.droppedTabs).toBe(false)
  expect(JSON.parse(b.text).state.ask).toEqual(small)
  expect(JSON.parse(b.text).state).not.toHaveProperty('agent_asks')
  expect(bytes(b.text)).toBeLessThanOrEqual(16_000)
  // 3. the worst main ask alone fits (6-byte escapes in every text); with 64 agents of 64-character keys it is over, and
  // its questions are cut to one shorter length, none emptied; a permission is never cut
  const alone = updateText(buildUpdate(snap, true, recOf(), 1, false, null, null, { asks: { main: worst, agents: {} } }))
  expect(JSON.parse(alone.text).state.ask).toEqual(worst)
  const crowd = { ...snap, agents: Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`${'k'.repeat(62)}${String(i).padStart(2, '0')}`, 'busy 1'])) }
  expect(bytes(JSON.stringify(buildUpdate(crowd, true, recOf(), 1, false, null, null, { asks: { main: worst, agents: {} } })))).toBeGreaterThan(16_000)
  const c = updateText(buildUpdate(crowd, true, recOf(), 1, false, null, null, { asks: { main: worst, agents: {} } }))
  const cut = JSON.parse(c.text).state.ask.questions.map((x: { question: string }) => x.question)
  expect(cut.length).toBe(4)
  expect(cut[0].length).toBeGreaterThan(0)
  expect(cut[0].length).toBeLessThan(ASK_QUESTION_LEGACY_MAX)
  expect(cut.every((x: string) => x === cut[0])).toBe(true)
  expect(cut[0].endsWith('…')).toBe(true)
  expect(bytes(c.text)).toBeLessThanOrEqual(16_000)
  const perm1: Ask = { kind: 'permission', tool: 'Bash' }
  const d = updateText(buildUpdate(snap, true, recOf(), 1, true, bigTabs, null, { asks: { main: perm1, agents } }))
  expect(JSON.parse(d.text).state.ask).toEqual(perm1)
  // 4. still over after every drop (a long session name): the last step keeps a permission whole
  const longRec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: 'n'.repeat(17_000), effort: null })
  const e = updateText(buildUpdate(snap, true, longRec, 1, false, null, null, { asks: { main: perm1, agents } }))
  expect(JSON.parse(e.text).state.ask).toEqual(perm1)
  expect(JSON.parse(e.text).state).not.toHaveProperty('agent_asks')
  expect(JSON.parse(updateText(buildUpdate(snap, true, longRec, 1, false, null, null, { asks: { main: worst, agents: {} } })).text).state.ask).toEqual({ kind: 'question', questions: [] })
})

test('ask: a prompt that names no tool, after one that set an ask, leaves no ask while still waiting', async ($, on) => {
  const w = wire(on)
  await start($)
  await askPerm($)
  await w.clock.settle()
  expect(last(w).state.ask).toEqual(ASKED)
  await perm($, { tool_name: undefined })
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('waiting')
  expect(last(w).state.ask).toBe(null)
})

test('ask pure: a question of 2,000 units is kept whole, one of 2,001 is cut to 1,999 and "…"; constants', () => {
  expect([ASK_QUESTION_MAX, ASK_QUESTION_LEGACY_MAX, ASK_LABEL_MAX]).toEqual([2000, 300, 80])
  expect([BODY_MAX_BYTES_LEGACY, BODY_MAX_BYTES_FULL, MOD_VERSION]).toEqual([16_000, 64_000, '1.31.0'])
  expect(WIRE_LEGACY).toEqual({ questionMax: 300, bodyMax: 16_000 })
  expect(WIRE_FULL).toEqual({ questionMax: 2000, bodyMax: 64_000 })
  const one = (text: string) => {
    const a = askOf({ tool_name: 'AskUserQuestion', tool_input: { questions: [q(text, [])] } })
    return a?.kind === 'question' ? a.questions[0]!.question : null
  }
  expect(one('q'.repeat(2000))).toBe('q'.repeat(2000))
  expect(one('q'.repeat(2001))).toBe('q'.repeat(1999) + '…')
  // 1,000 emoji are 2,000 units: kept; one more cuts before a pair is split
  expect(one('😀'.repeat(1000))).toBe('😀'.repeat(1000))
  expect(one('😀'.repeat(1001))).toBe('😀'.repeat(999) + '…')
  // an option's label stays at 80
  const a = askOf({ tool_name: 'AskUserQuestion', tool_input: { questions: [q('Q', ['l'.repeat(81)])] } })
  expect(a?.kind === 'question' && a.questions[0]!.options).toEqual(['l'.repeat(79) + '…'])
})

test('ask pure: cutting at 2,000 and then at 300 is cutting at 300 (the asks are kept at 2,000 and cut at send time)', () => {
  const pieces = ['a', '字', '😀', '\ud83d', '\ude00', '\u0001', 'é']
  let seed = 12345
  const rnd = (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed % n
  }
  for (let i = 0; i < 400; i++) {
    let s = ''
    const n = [5, 299, 300, 301, 302, 1999, 2000, 2001, 2002, 2600][rnd(10)]!
    for (let k = 0; k < n; k++) s += pieces[rnd(pieces.length)]
    expect(cutText(cutText(s, ASK_QUESTION_MAX), ASK_QUESTION_LEGACY_MAX)).toBe(cutText(s, ASK_QUESTION_LEGACY_MAX))
  }
  // a pair across both cuts
  for (const lead of [297, 298, 299, 300, 1997, 1998, 1999, 2000]) {
    const s = 'a'.repeat(lead) + '😀'.repeat(8)
    expect([lead, cutText(cutText(s, 2000), 300)]).toEqual([lead, cutText(s, 300)])
  }
})

// The 1.6.0 output for the same input, captured from 1.6.0's own code; only
// the mod's version differs. A: a 305-unit question, a 90-unit label, a subagent's permission and tabs, whole. B: CJK
// questions cut to 300 and tabs over the limit, tabs dropped. C: eight subagents' asks over the limit, dropped. D: an
// emoji pair across the cut at 300 and a lone surrogate half.
const V160 = (text: string) => text.replace('"mod":"1.31.0","reply_max":128', '"mod":"1.6.0"')
const LEGACY_A =
  '{"v":1,"kind":"update","seq":1,"mod":"1.6.0","reads_tabs":true,"can_update":true,"interactive":true,"surface":"terminal","record":{"v":1,"written_at":1700000000,"session_id":"s","session_name":null,"project":"x","model":{"id":"m"},"effort":{"level":null},"context_window":{"used_percentage":null,"context_window_size":1,"used_tokens":null},"cost":{"total_cost_usd":null,"total_duration_ms":0},"version":"v"},"state":{"main":"waiting 1","agents":{"a1":"waiting 1"},"ask":{"kind":"question","questions":[{"question":"Qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq…","options":["A","lllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllll…","C"],"multi":true},{"question":"Second?","options":["x","y"],"multi":false}]},"agent_asks":{"a1":{"kind":"permission","tool":"Bash"}}},"tabs":{"read_at":5,"windows":[[{"n":"one","f":"p"}]]}}'
const legacyCase = (name: 'A' | 'B' | 'C' | 'D') => {
  const ev = (qs: unknown[]) => ({ tool_name: 'AskUserQuestion', tool_input: { questions: qs } })
  const snap = { ...emptySnap(), seq: 1, main: 'waiting 1' }
  const heavy = (n: number) => '\u0001'.repeat(n)
  const bigTabs = { read_at: 5, windows: Array.from({ length: 16 }, () => Array.from({ length: 3 }, () => ({ n: '字'.repeat(80), f: '字'.repeat(80) }))) }
  if (name === 'A') {
    const a = askOf(ev([q('Q' + 'q'.repeat(304), ['A', 'l'.repeat(90), 'C'], true), q('Second?', ['x', 'y'])]))!
    const perm1 = askOf({ tool_name: 'Bash', tool_input: {} })!
    const s = { ...snap, agents: { a1: 'waiting 1' } }
    return updateText(buildUpdate(s, true, recOf(), 1, true, { read_at: 5, windows: [[{ n: 'one', f: 'p' }]] }, null, { asks: asksToSend(new Map([['', a], ['a1', perm1]]), s, 10), surface: 'terminal' }))
  }
  if (name === 'B') {
    const b = askOf(ev(Array.from({ length: 4 }, () => q('字'.repeat(350), Array.from({ length: 4 }, () => '字'.repeat(130)), true))))!
    return updateText(buildUpdate(snap, true, recOf(), 1, true, bigTabs, null, { asks: { main: b, agents: {} }, surface: 'desktop' }))
  }
  if (name === 'C') {
    const worst = askOf(ev(Array.from({ length: 4 }, () => q(heavy(305), Array.from({ length: 4 }, () => heavy(90))))))!
    const agents = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`a${i}`, worst]))
    return updateText(buildUpdate(snap, true, recOf(), 1, true, null, null, { asks: { main: askOf(ev([q('Which?', ['A'])]))!, agents } }))
  }
  const d = askOf(ev([q('a'.repeat(298) + '😀'.repeat(5), ['L']), q('x\ud83dy\ude00 tail ' + 'z'.repeat(400), [])]))!
  return updateText(buildUpdate(snap, true, recOf(), 1, false, null, null, { asks: { main: d, agents: {} } }))
}

test('legacy wire: the body is byte-identical to 1.6.0\'s for the same input (a question stored at 2,000 and cut to 300 at send time)', () => {
  const a = legacyCase('A')
  expect(a.droppedTabs).toBe(false)
  expect(V160(a.text)).toBe(LEGACY_A)
  expect(bytes(a.text)).toBe(1126)
  const b = legacyCase('B')
  expect(b.droppedTabs).toBe(true)
  expect([bytes(b.text), fnv1a64(V160(b.text))]).toEqual([8157, '3afd1b50231ea40f'])
  const c = legacyCase('C')
  expect(c.droppedTabs).toBe(false)
  expect([bytes(c.text), fnv1a64(V160(c.text))]).toEqual([537, '8058b79d07f339b1'])
  expect(JSON.parse(c.text).state).not.toHaveProperty('agent_asks')
  const d = legacyCase('D')
  expect(d.droppedTabs).toBe(false)
  expect([bytes(d.text), fnv1a64(V160(d.text))]).toEqual([1163, 'e4f283074333949d'])
})

const waitingSnap = { ...emptySnap(), seq: 1, main: 'waiting 1' }
const askOfQuestions = (qs: { text: string; labels?: string[] }[]): Ask =>
  askOf({ tool_name: 'AskUserQuestion', tool_input: { questions: qs.map(x => q(x.text, x.labels ?? [])) } })!
const questionsOf = (text: string): string[] => JSON.parse(text).state.ask.questions.map((x: { question: string }) => x.question)
const cjk = (n: number) => '字'.repeat(n)
const bigTabs = { read_at: 5, windows: Array.from({ length: 16 }, () => Array.from({ length: 3 }, () => ({ n: cjk(80), f: cjk(80) }))) }
const labels4 = Array.from({ length: 4 }, () => cjk(80))

test('full wire: the overflow order is tabs, subagents\' asks cut to 300, subagents\' asks dropped, main questions cut to one length, last empty', () => {
  const main = askOfQuestions(Array.from({ length: 4 }, () => ({ text: cjk(2000), labels: labels4 })))
  const agentAsk = askOfQuestions(Array.from({ length: 4 }, () => ({ text: cjk(2000), labels: labels4 })))
  const one = askOfQuestions([{ text: cjk(2000) }])
  const build = (agents: Record<string, Ask>, tabs: typeof bigTabs | null, rec = recOf(), ask: Ask = main) =>
    buildUpdate(waitingSnap, true, rec, 1, true, tabs, null, { asks: { main: ask, agents } })
  const agents8 = (a: Ask) => Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`a${i}`, a]))
  // nothing over: whole
  const whole = updateText(build({}, null), WIRE_FULL)
  expect(whole.droppedTabs).toBe(false)
  expect(JSON.parse(whole.text).state.ask).toEqual(main)
  expect(bytes(whole.text)).toBeLessThanOrEqual(BODY_MAX_BYTES_FULL)
  // 1. tabs alone push it over: tabs go, both asks stay whole
  const tabsOver = build({ a0: agentAsk }, bigTabs)
  expect(bytes(JSON.stringify(tabsOver))).toBeGreaterThan(BODY_MAX_BYTES_FULL)
  const t1 = updateText(tabsOver, WIRE_FULL)
  expect(t1.droppedTabs).toBe(true)
  expect(JSON.parse(t1.text)).not.toHaveProperty('tabs')
  expect(JSON.parse(t1.text).state.ask).toEqual(main)
  expect(JSON.parse(t1.text).state.agent_asks).toEqual({ a0: agentAsk })
  // 2. still over without tabs: the subagents' questions are cut to 300, the main thread's stay whole
  const agentsOver = build(agents8(one), bigTabs)
  expect(bytes(JSON.stringify({ ...agentsOver, tabs: undefined }))).toBeGreaterThan(BODY_MAX_BYTES_FULL)
  const t2 = updateText(agentsOver, WIRE_FULL)
  expect(t2.droppedTabs).toBe(true)
  expect(JSON.parse(t2.text).state.ask).toEqual(main)
  expect(Object.keys(JSON.parse(t2.text).state.agent_asks).length).toBe(8)
  expect(questionsOf(JSON.stringify({ state: { ask: JSON.parse(t2.text).state.agent_asks.a3 } }))).toEqual([cjk(299) + '…'])
  expect(bytes(t2.text)).toBeLessThanOrEqual(BODY_MAX_BYTES_FULL)
  // 3. cut agents still over: the subagents' asks are dropped, the main thread's stay whole
  const t3 = updateText(build(agents8(agentAsk), null), WIRE_FULL)
  expect(JSON.parse(t3.text).state).not.toHaveProperty('agent_asks')
  expect(JSON.parse(t3.text).state.ask).toEqual(main)
  expect(bytes(t3.text)).toBeLessThanOrEqual(BODY_MAX_BYTES_FULL)
  // 4. the main questions over alone: cut to one shared length, the longest that fits, none emptied
  const heavy = '\u0001'
  const worst = askOfQuestions(Array.from({ length: 4 }, () => ({ text: heavy.repeat(2000), labels: Array.from({ length: 4 }, () => heavy.repeat(80)) })))
  const longRec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: 'n'.repeat(10_000), effort: null })
  const over = build(agents8(agentAsk), bigTabs, longRec, worst)
  const t4 = updateText(over, WIRE_FULL)
  const qs = questionsOf(t4.text)
  expect(qs.length).toBe(4)
  const cap = qs[0]!.length
  expect(cap).toBeGreaterThan(1)
  expect(cap).toBeLessThan(2000)
  expect(qs.every(x => x === heavy.repeat(cap - 1) + '…')).toBe(true)
  expect(bytes(t4.text)).toBeLessThanOrEqual(BODY_MAX_BYTES_FULL)
  expect(JSON.parse(t4.text).state).not.toHaveProperty('agent_asks')
  expect(JSON.parse(t4.text)).not.toHaveProperty('tabs')
  // one unit more would not fit
  const widerAsk: Ask = { kind: 'question', questions: (worst as Extract<Ask, { kind: 'question' }>).questions.map(x => ({ ...x, question: heavy.repeat(cap) + '…' })) }
  const widerText = JSON.stringify({ ...JSON.parse(t4.text), state: { ...JSON.parse(t4.text).state, ask: widerAsk } })
  expect(bytes(widerText)).toBeGreaterThan(BODY_MAX_BYTES_FULL)
  // a short question beside long ones keeps its own text; only the long ones share the cap
  const mixed = askOfQuestions([{ text: 'Which?' }, { text: heavy.repeat(2000), labels: labels4 }, { text: heavy.repeat(2000), labels: labels4 }, { text: heavy.repeat(2000), labels: labels4 }])
  const tm = questionsOf(updateText(build({}, null, longRec, mixed), WIRE_FULL).text)
  expect(tm[0]).toBe('Which?')
  expect(tm[1]!.length).toBeGreaterThan(cap)
  // 5. last resort: the record alone is over: the questions are emptied
  const hugeRec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: 'n'.repeat(70_000), effort: null })
  expect(JSON.parse(updateText(build({}, null, hugeRec), WIRE_FULL).text).state.ask).toEqual({ kind: 'question', questions: [] })
  // a permission is never cut
  const perm1: Ask = { kind: 'permission', tool: 'Bash' }
  expect(JSON.parse(updateText(build(agents8(agentAsk), bigTabs, hugeRec, perm1), WIRE_FULL).text).state.ask).toEqual(perm1)
})

// Many generated messages, each built and measured: under a second on an idle Mac, past the kit's 5 s on a busy one
test('wire property: a legacy candidate never gets a question over 300 units or a body over 16,000 bytes; a full one never over 2,000 or 64,000', { timeoutMs: 30_000 }, () => {
  let seed = 987654321
  const rnd = (n: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed % n
  }
  const alphabets = [['a', 'b', ' ', 'z'], ['字', '漢'], ['😀', '🎉', 'a'], ['\u0001', '\u001f', '"', '\\'], ['a', '字', '😀', '\u0001', 'é', '\ud83d']]
  const text = (n: number): string => {
    const al = alphabets[rnd(alphabets.length)]!
    let s = ''
    for (let i = 0; i < n; i++) s += al[rnd(al.length)]
    return s
  }
  const lens = [1, 80, 299, 300, 301, 700, 1999, 2000, 2001, 2600]
  const randomAsk = (): Ask => {
    if (rnd(5) === 0) return { kind: 'permission', tool: 'Bash' }
    const n = 1 + rnd(4)
    return askOfQuestions(Array.from({ length: n }, () => ({ text: text(lens[rnd(lens.length)]!), labels: Array.from({ length: rnd(5) }, () => text(1 + rnd(120))) })))
  }
  let cutLegacy = 0
  let cutFull = 0
  for (let i = 0; i < 300; i++) {
    const agents: Record<string, Ask> = {}
    for (let k = 0; k < rnd(9); k++) agents[`a${k}`] = randomAsk()
    const rec = buildRecord({ nowMs: NOW, sessionId: 's', root: '/r/x', model: 'm', version: 'v', usage: { startedAt: NOW, context: { window: 1 }, rateLimits: [] }, title: rnd(4) === 0 ? text(rnd(1500)) : 't', effort: null })
    const tabs = rnd(2) === 0 ? bigTabs : null
    const u = buildUpdate(waitingSnap, true, rec, 1, tabs !== null, tabs, null, { asks: { main: randomAsk(), agents } })
    for (const wire of [WIRE_LEGACY, WIRE_FULL]) {
      const t = updateText(u, wire)
      const body = JSON.parse(t.text)
      expect(bytes(t.text)).toBeLessThanOrEqual(wire.bodyMax)
      const all: Ask[] = [body.state.ask, ...Object.values<Ask>(body.state.agent_asks ?? {})].filter(a => a !== null)
      for (const a of all) {
        if (a.kind !== 'question') continue
        for (const x of a.questions) {
          expect(x.question.length).toBeLessThanOrEqual(wire.questionMax)
          expect(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(x.question)).toBe(false)
        }
      }
      if (wire === WIRE_LEGACY && all.some(a => a.kind === 'question' && a.questions.some(x => x.question.endsWith('…')))) cutLegacy += 1
      if (wire === WIRE_FULL && all.some(a => a.kind === 'question' && a.questions.some(x => x.question.length > ASK_QUESTION_LEGACY_MAX))) cutFull += 1
    }
  }
  // the property was exercised where it matters: cuts happened, and long questions went whole on the full wire
  expect(cutLegacy).toBeGreaterThan(20)
  expect(cutFull).toBeGreaterThan(20)
})

test('hasLongQuestion: a question over 300 units, the main thread\'s or a subagent\'s', () => {
  const short = askOfQuestions([{ text: 'q'.repeat(300) }])
  const long = askOfQuestions([{ text: 'q'.repeat(301) }])
  expect(hasLongQuestion({ main: null, agents: {} })).toBe(false)
  expect(hasLongQuestion({ main: short, agents: { a: { kind: 'permission', tool: 'Bash' } } })).toBe(false)
  expect(hasLongQuestion({ main: long, agents: {} })).toBe(true)
  expect(hasLongQuestion({ main: null, agents: { a: long } })).toBe(true)
})

test('ask: every update carries state.ask, null when none waits; agent_asks only when a subagent has one', () => {
  const u = buildUpdate({ ...emptySnap(), seq: 1 }, true, recOf(), 1)
  expect(u.state.ask).toBe(null)
  expect(u.state).not.toHaveProperty('agent_asks')
  expect(u).not.toHaveProperty('surface')
})

test('ask: the main thread\'s question is sent while it waits, and cleared by each event that moves it', async ($, on) => {
  const w = wire(on)
  await start($)
  const clears: [string, () => Promise<unknown>][] = [
    ['PostToolUse', () => tool($, { tool_name: 'AskUserQuestion' })],
    ['PostToolUseFailure', () => toolFail($, { tool_name: 'AskUserQuestion' })],
    ['UserPromptSubmit', () => prompt($)],
    ['Stop', () => stop($)],
    ['StopFailure', () => stopFail($)],
    ['turn.complete', () => turn($)],
  ]
  for (const [name, clear] of clears) {
    await askPerm($)
    await w.clock.settle()
    expect([name, word(last(w).state.main), last(w).state.ask]).toEqual([name, 'waiting', ASKED])
    await clear()
    await w.clock.settle()
    expect([name, word(last(w).state.main) === 'waiting', last(w).state.ask]).toEqual([name, false, null])
  }
})

test('ask pure: keepsQuestion: another tool\'s end leaves a waiting question; the question\'s own end, a permission or a thread that does not wait does not', () => {
  const s = { ...emptySnap(), main: 'waiting 5', agents: { ag1: 'waiting 5', ag2: 'busy 5' } }
  const asks = new Map<string, Ask>([['', ASKED], [askKey('ag1'), ASKED], [askKey('ag2'), ASKED]])
  expect(keepsQuestion(s, asks, undefined, 'Bash')).toBe(true)
  expect(keepsQuestion(s, asks, '', 'Read')).toBe(true)
  expect(keepsQuestion(s, asks, undefined, undefined)).toBe(true)
  expect(keepsQuestion(s, asks, undefined, 'AskUserQuestion')).toBe(false)
  expect(keepsQuestion(s, asks, 'ag1', 'Bash')).toBe(true)
  expect(keepsQuestion(s, asks, 'ag2', 'Bash')).toBe(false)
  expect(keepsQuestion({ ...s, main: 'busy 6' }, asks, undefined, 'Bash')).toBe(false)
  expect(keepsQuestion(s, new Map<string, Ask>([['', { kind: 'permission', tool: 'Bash' }]]), undefined, 'Read')).toBe(false)
  expect(keepsQuestion(s, new Map<string, Ask>(), undefined, 'Bash')).toBe(false)
})

test('ask: a tool call that ends while the main thread waits at its question (sent before it in the same reply) leaves the word and the ask; the question\'s own end moves it; a permission is as before', async ($, on) => {
  const w = wire(on)
  await start($)
  await askPerm($)
  await w.clock.settle()
  const n = w.sent.length
  await tool($, { tool_name: 'Bash' })
  await toolFail($, { tool_name: 'Read' })
  await w.clock.settle()
  // nothing changed, so nothing is sent; the heartbeat still carries the question
  expect(w.sent.length).toBe(n)
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect([word(last(w).state.main), last(w).state.ask]).toEqual(['waiting', ASKED])
  await tool($, { tool_name: 'AskUserQuestion' })
  await w.clock.settle()
  expect([word(last(w).state.main), last(w).state.ask]).toEqual(['busy', null])
  // a permission's ask: any tool's end moves it, as before
  await perm($, { tool_name: 'Bash', tool_input: { command: 'ls' } })
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('waiting')
  await tool($, { tool_name: 'Read' })
  await w.clock.settle()
  expect([word(last(w).state.main), last(w).state.ask]).toEqual(['busy', null])
  // a subagent's question: another tool of that agent leaves it; its own end moves it
  await subStart($, 'ag1')
  await askPerm($, { agent_id: 'ag1' })
  await w.clock.settle()
  await tool($, { agent_id: 'ag1', tool_name: 'Bash' })
  await w.clock.settle()
  expect([word(last(w).state.agents.ag1), last(w).state.agent_asks]).toEqual(['waiting', { ag1: ASKED }])
  await tool($, { agent_id: 'ag1', tool_name: 'AskUserQuestion' })
  await w.clock.settle()
  expect([word(last(w).state.agents.ag1), last(w).state.agent_asks]).toEqual(['busy', undefined])
})

test('ask: a subagent\'s ask is sent under its key, and cleared by each event that moves it or ends it', async ($, on) => {
  const w = wire(on)
  await start($)
  const clears: [string, () => Promise<unknown>][] = [
    ['PostToolUse', () => tool($, { agent_id: 'ag1', tool_name: 'AskUserQuestion' })],
    ['PostToolUseFailure', () => toolFail($, { agent_id: 'ag1', tool_name: 'AskUserQuestion' })],
    ['SubagentStart', () => subStart($, 'ag1')],
    ['SubagentStop', () => subStop($, 'ag1')],
    ['turn.complete', () => turn($, { agentId: 'ag1' })],
  ]
  for (const [name, clear] of clears) {
    await subStart($, 'ag1')
    await askPerm($, { agent_id: 'ag1' })
    await w.clock.settle()
    expect([name, word(last(w).state.agents.ag1), last(w).state.agent_asks, last(w).state.ask]).toEqual([name, 'waiting', { ag1: ASKED }, null])
    await clear()
    await w.clock.settle()
    expect([name, last(w).state.agent_asks]).toEqual([name, undefined])
  }
})

test('ask: a second prompt while already waiting sends the new ask; a permission sends the tool name only', async ($, on) => {
  const w = wire(on)
  await start($)
  await askPerm($)
  await w.clock.settle()
  const n = w.sent.length
  await perm($, { tool_name: 'Bash', tool_input: { command: 'echo CMD-SECRET' } })
  await w.clock.settle()
  expect(w.sent.length).toBe(n + 1)
  expect(last(w).state.ask).toEqual({ kind: 'permission', tool: 'Bash' })
  expect(JSON.stringify(w.sent.map(s => s.body))).not.toContain('CMD-SECRET')
  // the same ask again changes nothing and sends nothing
  await perm($, { tool_name: 'Bash', tool_input: { command: 'echo other' } })
  await w.clock.settle()
  expect(w.sent.length).toBe(n + 1)
})

test('ask: the question\'s text is never written to $.state', async ($, on) => {
  const w = wire(on)
  await start($)
  await perm($, { tool_name: 'AskUserQuestion', tool_input: { questions: [q('Q-SECRET?', ['L-SECRET'])] } })
  await w.clock.settle()
  expect(JSON.stringify(last(w).state.ask)).toContain('Q-SECRET')
  expect(JSON.stringify(w.saved)).not.toContain('SECRET')
  expect(w.saved.main.split(' ')[0]).toBe('waiting')
})

test('ask: the heartbeat keeps sending the ask while it waits', async ($, on) => {
  const w = wire(on)
  await start($)
  await askPerm($)
  await w.clock.settle()
  const n = w.sent.length
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(w.sent.length).toBe(n + 1)
  expect(last(w).state.ask).toEqual(ASKED)
})

// The wire of each app: the reply's {"asks":2} turns full text on for that app, anything else turns it off
const replyOf = (text: string, status = 200) => ({ value: { status, ok: status === 200, text } })
const ASKS_REPLY = replyOf('{"asks":2}')
const longAsk = (n: number, text = 'q') => ({ tool_name: 'AskUserQuestion', tool_input: { questions: [q(text.repeat(n), ['A', 'B'])] } })
const askLens = (w: ReturnType<typeof wire>, id?: string) =>
  w.sent.filter(s => id === undefined || s.path.includes(`/${id}/`)).map(s => (s.body.state.ask?.questions?.[0]?.question as string | undefined)?.length)

test('wire: a send is legacy until the reply says asks 2; then the waiting question goes again at once, whole', async ($, on) => {
  const w = wire(on, { fetch: () => ASKS_REPLY })
  await perm($, longAsk(1109))
  await w.clock.settle()
  // the first send had no reply yet: cut to 300; the reply flipped the app to full and a question over 300 waits: a second send
  expect(askLens(w)).toEqual([300, 1109])
  expect(w.sent[1]!.body.state.ask.questions[0].question).toBe('q'.repeat(1109))
  expect(w.sent[0]!.body.state.ask.questions[0].question).toBe('q'.repeat(299) + '…')
  // it stays full: the heartbeat sends the whole text
  await w.clock.advance(10_000)
  expect(askLens(w)).toEqual([300, 1109, 1109])
})

test('wire: an app that never says asks 2 is sent 300 units, the heartbeat too', async ($, on) => {
  const w = wire(on)
  await perm($, longAsk(1109))
  await w.clock.settle()
  await w.clock.advance(10_000)
  await w.clock.advance(10_000)
  expect(askLens(w)).toEqual([300, 300, 300])
})

for (const reply of ['{"asks":1}', '{"asks":"2"}', '{"asks":2.5}', '{"asks":null}', '{"asks":true}', 'not json']) {
  test(`wire: a reply of ${reply} leaves the app on the legacy wire`, async ($, on) => {
    const w = wire(on, { fetch: () => replyOf(reply) })
    await perm($, longAsk(1109))
    await w.clock.settle()
    await w.clock.advance(10_000)
    expect(askLens(w)).toEqual([300, 300])
  })
}

test('wire: a 200 that carries asks 2 only counts on a 200; a 413 with the same body does not', async ($, on) => {
  const w = wire(on, { fetch: () => replyOf('{"asks":2}', 413) })
  await perm($, longAsk(1109))
  await w.clock.settle()
  await w.clock.advance(10_000)
  expect(askLens(w)).toEqual([300, 300])
})

test('wire: after a 413 the app is legacy again, and the next reply with asks 2 sends full text once more, not sooner than 10 s', async ($, on) => {
  let n = 0
  const w = wire(on, {
    fetch: () => {
      n += 1
      return n === 2 ? replyOf('', 413) : ASKS_REPLY
    },
  })
  await perm($, longAsk(1109))
  await w.clock.settle()
  // send 1 legacy, flip, send 2 full: refused with 413
  expect(askLens(w)).toEqual([300, 1109])
  // within 10 s of the failure: a changed ask is sent legacy, and its reply's asks 2 does not send again at once
  await w.clock.advance(1000)
  await perm($, longAsk(1110))
  await w.clock.settle()
  expect(askLens(w)).toEqual([300, 1109, 300])
  // the heartbeat: legacy has been the wire since the 413, so this one is cut; its reply makes the app full again
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(askLens(w)).toEqual([300, 1109, 300, 1110])
})

for (const failure of ['timeout', 'refused']) {
  test(`wire: a ${failure} puts a full app back on the legacy wire`, async ($, on) => {
    let n = 0
    const w = wire(on, {
      fetch: () => {
        n += 1
        if (n === 2) return failure === 'timeout' ? new Promise(() => undefined) : Promise.reject(new Error('connect ECONNREFUSED'))
        return ASKS_REPLY
      },
    })
    await perm($, longAsk(1109))
    await w.clock.advance(2000)
    await w.clock.settle()
    expect(askLens(w).slice(0, 2)).toEqual([300, 1109])
    await w.clock.advance(10_000)
    await w.clock.settle()
    expect(askLens(w)[2]).toBe(300)
  })
}

test('wire: each app is sent its own text', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const w = wire(on, { fetch: e => (String(e.init.socketPath).includes('com.a.b') ? ASKS_REPLY : ok) })
  await perm($, longAsk(1109))
  await w.clock.settle()
  // send 1: both legacy. com.a.b says asks 2, a question over 300 waits: send 2, com.a.b full and the release app still legacy
  expect(askLens(w, 'com.halfmarblellc.upmonitor')).toEqual([300, 300])
  expect(askLens(w, 'com.a.b')).toEqual([300, 1109])
  await w.clock.advance(10_000)
  expect(askLens(w, 'com.halfmarblellc.upmonitor')).toEqual([300, 300, 300])
  expect(askLens(w, 'com.a.b')).toEqual([300, 1109, 1109])
})

test('wire: a question of 300 units or less flips an app to full with no extra send', async ($, on) => {
  const w = wire(on, { fetch: () => ASKS_REPLY })
  await perm($, longAsk(300))
  await w.clock.settle()
  expect(askLens(w)).toEqual([300])
  await perm($, longAsk(301))
  await w.clock.settle()
  expect(askLens(w)).toEqual([300, 301])
})

test('wire: the end message goes to every app, whatever its wire', async ($, on) => {
  const w = wire(on, { fetch: () => ASKS_REPLY })
  await start($)
  await w.clock.settle()
  const n = w.sent.length
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  expect(w.sent.slice(n).map(s => s.body.kind)).toEqual(['end'])
})

test('surface: desktop, terminal or absent, from CLAUDE_CODE_ENTRYPOINT; interactive is unchanged', async ($, on) => {
  const w = wire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' } })
  await start($, false)
  await w.clock.settle()
  expect(last(w).surface).toBe('desktop')
  expect(last(w).interactive).toBe(false)
  expect(Object.keys(last(w))).toEqual(['v', 'kind', 'seq', 'mod', 'reply_max', 'reads_tabs', 'can_update', 'interactive', 'surface', 'record', 'state'])
})

test('surface: terminal for cli', async ($, on) => {
  const w = wire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli' } })
  await start($)
  await w.clock.settle()
  expect(last(w).surface).toBe('terminal')
})

test('surface: none for claude -p (sdk-cli)', async ($, on) => {
  const w = wire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' } })
  await start($, false)
  await w.clock.settle()
  expect(last(w)).not.toHaveProperty('surface')
})

test('surface: daemon for a background session, whatever the entry point', async ($, on) => {
  const w = wire(on, { surfaces: ['terminal'], home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_CODE_SESSION_KIND: 'bg' } })
  await start($)
  await w.clock.settle()
  expect(last(w).surface).toBe('daemon')
  expect(last(w).interactive).toBe(true)
})

test('surface: daemon for a background session with no entry point and no surfaces', async ($, on) => {
  const w = wire(on, { surfaces: [], home: { HOME: '/home/t', CLAUDE_CODE_SESSION_KIND: 'bg' } })
  await prompt($)
  await w.clock.settle()
  expect(last(w).surface).toBe('daemon')
  expect(last(w).interactive).toBe(true)
  expect(Object.keys(last(w))).toEqual(['v', 'kind', 'seq', 'mod', 'reply_max', 'reads_tabs', 'can_update', 'interactive', 'surface', 'record', 'state'])
})

test('surface: from the surfaces when there is no entry point (a desktop session after its attach)', async ($, on) => {
  const w = wire(on, { surfaces: ['desktop'] })
  await start($, false)
  await w.clock.settle()
  expect(last(w).surface).toBe('desktop')
})

// A snapshot saved without `interactive` (undefined, not null): the surfaces are read, as for null
test('surface: a saved snapshot without interactive reads the surfaces, whatever the entry point', async ($, on) => {
  const { interactive: _i, ...old } = emptySnap()
  const w = wire(on, { surfaces: ['terminal'], seed: old, home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli' } })
  await prompt($)
  await w.clock.settle()
  expect(last(w).interactive).toBe(true)
  expect(last(w).surface).toBe('terminal')
})

// ---------------------------------------------------------------- answering a question from the phone

const TOOL_IN = (qs: unknown[]) => ({ questions: qs })
const longLabel = (c: string) => c.repeat(100)

test('answer pure: constants', () => {
  expect([CC_MIN_ANSWER_VERSION, ANSWER_FETCH_TIMEOUT_MS, ANSWER_WAIT_MAX_MS]).toEqual(['2.1.337', 30000, 7200000])
  expect(WIRE_ANSWERS).toEqual({ questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL, ids: true })
})

test('answer pure: the reply says answers only as an integer of 3 or more (asks stays true from 2)', () => {
  const r = (t: unknown) => parseReply(t)
  expect([r('{"asks":2}').asks, r('{"asks":2}').answers]).toEqual([true, false])
  expect([r('{"asks":3}').asks, r('{"asks":3}').answers]).toEqual([true, true])
  expect([r('{"asks":4}').asks, r('{"asks":4}').answers]).toEqual([true, true])
  expect([r('{"asks":3.0}').answers, r(' { "asks" : 3 } ').answers]).toEqual([true, true])
  for (const bad of ['{"asks":3.5}', '{"asks":"3"}', '{"asks":null}', '{"asks":true}', '{"asks":[3]}', '{}', '{"asks":1}', 'not json', '[3]'])
    expect([bad, r(bad).answers]).toEqual([bad, false])
  expect(r(undefined).answers).toBe(false)
  expect(r('{"asks":3.5}').asks).toBe(false)
  // 127, 128 and 129 bytes: a reply is used whole up to 128 bytes (64 before 1.10.0) and refused whole past it
  const pad = (n: number) => `{"asks":3,"x":"${'y'.repeat(n)}"}`
  const at63 = pad(127 - pad(0).length)
  const at64 = pad(128 - pad(0).length)
  const at65 = pad(129 - pad(0).length)
  expect([at63.length, at64.length, at65.length]).toEqual([127, 128, 129])
  expect(r(at63).answers).toBe(true)
  expect(r(at64).answers).toBe(true)
  expect(r(at65)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false })
  // the longest reply the app sends, asks 3 in the place of asks 2, is still 62 bytes
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":3}`
  expect(longest.length).toBe(62)
  expect(r(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: true, permits: false })
})

test('answer pure: askIdOf is 16 lowercase hex digits and changes with each part', () => {
  const base = { sessionId: 's', askKey: '', nowMs: 5, counter: 1, questions: [{ question: 'Q' }] }
  const id = askIdOf(base)
  expect(/^[0-9a-f]{16}$/.test(id)).toBe(true)
  expect(askIdOf({ ...base })).toBe(id)
  expect(id).toBe(fnv1a64(`s\x1f\x1f5\x1f1\x1f${JSON.stringify(base.questions)}`))
  for (const other of [{ sessionId: 't' }, { askKey: 'a1' }, { nowMs: 6 }, { counter: 2 }, { questions: [{ question: 'R' }] }])
    expect(askIdOf({ ...base, ...other })).not.toBe(id)
})

test('answer pure: versionAtLeast, part by part', () => {
  expect(CC_MIN_ANSWER_VERSION).toBe('2.1.337')
  for (const [v, want] of [
    ['2.1.336', false],
    ['2.1.337', true],
    ['2.1.338', true],
    ['2.1.400', true],
    ['2.2.0', true],
    ['2.0.999', false],
    ['3.0.0', true],
    ['10.0.0', true],
    ['1.99.999', false],
    ['2.1.337-beta.1', true],
    ['2.1.336-beta.1', false],
    ['', false],
    ['garbage', false],
    ['2.1', false],
    ['2.1.x', false],
    ['v2.1.337', false],
    ['2.1.337.1', false],
    [undefined, false],
    [null, false],
    [2.1337, false],
  ] as [unknown, boolean][])
    expect([v, versionAtLeast(v)]).toEqual([v, want])
  expect(versionAtLeast('1.0.1', '1.0.0')).toBe(true)
  expect(versionAtLeast('1.0.0', 'junk')).toBe(false)
})

test('answer pure: answerableAsk', () => {
  const ok1 = q('One?', ['A', 'B'])
  expect(answerableAsk(TOOL_IN([ok1]))).toBe(true)
  expect(answerableAsk(TOOL_IN([ok1, q('Two?', ['A', 'B', 'C', 'D'], true)]))).toBe(true)
  expect(answerableAsk(TOOL_IN([q('1', ['a']), q('2', ['a']), q('3', ['a']), q('4', ['a'])]))).toBe(true)
  // the bounds
  expect(answerableAsk(TOOL_IN([q('1', ['a']), q('2', ['a']), q('3', ['a']), q('4', ['a']), q('5', ['a'])]))).toBe(false)
  expect(answerableAsk(TOOL_IN([q('1', ['a', 'b', 'c', 'd', 'e'])]))).toBe(false)
  expect(answerableAsk(TOOL_IN([]))).toBe(false)
  expect(answerableAsk(TOOL_IN([q('1', [])]))).toBe(false)
  // an empty question text or an empty label (exactly '': a space is a label)
  expect(answerableAsk(TOOL_IN([q('', ['A', 'B'])]))).toBe(false)
  expect(answerableAsk(TOOL_IN([q('Q?', ['A', '']), ]))).toBe(false)
  expect(answerableAsk(TOOL_IN([q('Q?', ['', 'B'], true)]))).toBe(false)
  expect(answerableAsk(TOOL_IN([q('Q?', [' ', 'B'])]))).toBe(true)
  expect(answerableAsk(TOOL_IN([q(' ', ['A'])]))).toBe(true)
  expect(answersFrom(TOOL_IN([q('Q?', ['A', ''])]), [[0]])).toBeNull()
  // a label that is not a string, an option that is not an object, a question that is not a string
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }, { label: 2 }] }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }, { description: 'x' }] }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }, 'B'] }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([{ question: 7, options: [{ label: 'A' }] }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: 'AB' }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([null]))).toBe(false)
  // multiSelect: absent or a boolean
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }] }]))).toBe(true)
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }], multiSelect: 'true' }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }], multiSelect: 1 }]))).toBe(false)
  expect(answerableAsk(TOOL_IN([{ question: 'Q', options: [{ label: 'A' }], multiSelect: null }]))).toBe(false)
  // two questions with the same text
  expect(answerableAsk(TOOL_IN([q('Same?', ['A']), q('Same?', ['B'])]))).toBe(false)
  // ", " in a label: a problem in a multiSelect question only
  expect(answerableAsk(TOOL_IN([q('M?', ['A, B', 'C'], true)]))).toBe(false)
  expect(answerableAsk(TOOL_IN([q('S?', ['A, B', 'C'], false)]))).toBe(true)
  expect(answerableAsk(TOOL_IN([q('M?', ['A,B', 'C'], true)]))).toBe(true)
  // not a tool input
  for (const bad of [undefined, null, 'x', 4, [], {}, { questions: 'Q' }, { questions: {} }]) expect([bad, answerableAsk(bad)]).toEqual([bad, false])
})

test('answer pure: parseAnswerReply', () => {
  const r = parseAnswerReply
  expect(r('{}')).toEqual({ kind: 'none' })
  expect(r(' { } ')).toEqual({ kind: 'none' })
  expect(r('{"gone":true}')).toEqual({ kind: 'gone' })
  expect(r('{"pick":[[1]]}')).toEqual({ kind: 'pick', pick: [[1]] })
  expect(r('{"pick":[[1],[0,2]]}')).toEqual({ kind: 'pick', pick: [[1], [0, 2]] })
  const max = '{"pick":[[0,1,2,3],[0,1,2,3],[0,1,2,3],[0,1,2,3]]}'
  expect(bytes(max)).toBe(50)
  expect(r(max)).toEqual({ kind: 'pick', pick: [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3]] })
  for (const bad of [
    '{"gone":false}',
    '{"gone":1}',
    '{"gone":true,"pick":[[0]]}',
    '{"pick":[[0]],"x":1}',
    '{"x":1}',
    '{"select":true}',
    '{"pick":[]}',
    '{"pick":[[]]}',
    '{"pick":[[4]]}',
    '{"pick":[[-1]]}',
    '{"pick":[[1.5]]}',
    '{"pick":[["1"]]}',
    '{"pick":[[null]]}',
    '{"pick":[[true]]}',
    '{"pick":[0]}',
    '{"pick":0}',
    '{"pick":"[[0]]"}',
    '{"pick":null}',
    '{"pick":[[0,1,2,3,0]]}',
    '{"pick":[[0],[0],[0],[0],[0]]}',
    '[]',
    '[[0]]',
    'null',
    '3',
    'not json',
    '',
  ])
    expect([bad, r(bad)]).toEqual([bad, { kind: 'bad' }])
  expect(r(undefined)).toEqual({ kind: 'bad' })
  expect(r(5)).toEqual({ kind: 'bad' })
  // the 64-byte limit: a reply of 64 bytes is read, one of 65 is not, whatever it says
  const padded = (n: number) => `{"pick":[[0]]${' '.repeat(n)}}`
  expect(r(padded(64 - padded(0).length)).kind).toBe('pick')
  expect(bytes(padded(65 - padded(0).length))).toBe(65)
  expect(r(padded(65 - padded(0).length))).toEqual({ kind: 'bad' })
  expect(r(`{${' '.repeat(62)}}`)).toEqual({ kind: 'none' })
  expect(r(`{${' '.repeat(63)}}`)).toEqual({ kind: 'bad' })
})

test('answer pure: answersFrom maps option numbers to the original labels', () => {
  const one = TOOL_IN([q('Which letter?', ['A', 'B', 'C'])])
  expect(answersFrom(one, [[1]])).toEqual({ 'Which letter?': 'B' })
  expect(answersFrom(one, [[0]])).toEqual({ 'Which letter?': 'A' })
  const two = TOOL_IN([q('Which letter?', ['A', 'B', 'C']), q('Which colours?', ['Red', 'Green', 'Blue', 'Pink'], true)])
  expect(answersFrom(two, [[1], [0, 2]])).toEqual({ 'Which letter?': 'B', 'Which colours?': 'Red, Blue' })
  expect(answersFrom(two, [[2], [3]])).toEqual({ 'Which letter?': 'C', 'Which colours?': 'Pink' })
  expect(answersFrom(two, [[0], [0, 1, 2, 3]])).toEqual({ 'Which letter?': 'A', 'Which colours?': 'Red, Green, Blue, Pink' })
  // labels longer than 80 units come back whole, not as the cut text the app was sent
  const long = TOOL_IN([q('L?', [longLabel('a'), longLabel('b')]), q('M?', [longLabel('c'), longLabel('d'), longLabel('e')], true)])
  expect(answersFrom(long, [[1], [0, 2]])).toEqual({ 'L?': longLabel('b'), 'M?': `${longLabel('c')}, ${longLabel('e')}` })
  expect(longLabel('b').length).toBeGreaterThan(ASK_LABEL_MAX)
  // the tool_input is not changed
  const before = JSON.stringify(two)
  answersFrom(two, [[1], [0, 2]])
  expect(JSON.stringify(two)).toBe(before)
  // a mismatch gives null: out of range, negative, not whole, wrong type
  for (const bad of [[[3], [0]], [[0], [4]], [[-1], [0]], [[0.5], [0]], [['0'], [0]], [[null], [0]], [[0], [1e9]]]) expect([bad, answersFrom(two, bad)]).toEqual([bad, null])
  // the wrong number of questions
  for (const bad of [[], [[0]], [[0], [0], [0]]]) expect([bad, answersFrom(two, bad)]).toEqual([bad, null])
  // two picks on a single choice, none on a multi or on a single
  expect(answersFrom(two, [[0, 1], [0]])).toBeNull()
  expect(answersFrom(two, [[0], []])).toBeNull()
  expect(answersFrom(two, [[], [0]])).toBeNull()
  // one canonical form: ascending and distinct
  expect(answersFrom(two, [[0], [2, 0]])).toBeNull()
  expect(answersFrom(two, [[0], [0, 0]])).toBeNull()
  expect(answersFrom(two, [[0], [1, 1, 2]])).toBeNull()
  // not arrays
  for (const bad of [null, undefined, 'x', 0, {}, [0], [[0], 0], [0, [0]]]) expect([bad, answersFrom(two, bad)]).toEqual([bad, null])
  // a tool_input that is not answerable gives null whatever the pick
  expect(answersFrom(TOOL_IN([q('M?', ['A, B', 'C'], true)]), [[0]])).toBeNull()
  expect(answersFrom(TOOL_IN([q('Same?', ['A']), q('Same?', ['B'])]), [[0], [0]])).toBeNull()
  expect(answersFrom(TOOL_IN([q('Q?', ['A', 'B', 'C', 'D', 'E'])]), [[0]])).toBeNull()
  expect(answersFrom(undefined, [[0]])).toBeNull()
  // a label of a single choice may hold ", "
  expect(answersFrom(TOOL_IN([q('S?', ['A, B', 'C'])]), [[0]])).toEqual({ 'S?': 'A, B' })
})

test('answer pure: the id is in the full-wire text only for an answers app, and in no other', () => {
  const withId = (id: string | undefined): ReturnType<typeof buildUpdate> =>
    buildUpdate({ ...emptySnap(), main: 'waiting 1' }, true, recOf(), 2, false, null, null, {
      asks: { main: { ...ASKED, ...(id !== undefined ? { id } : {}) }, agents: { a1: { kind: 'question', questions: ASKED.kind === 'question' ? ASKED.questions : [] } } },
    })
  const ID = '0123456789abcdef'
  const idOf = (text: string) => JSON.parse(text).state.ask.id
  expect(idOf(updateText(withId(ID), WIRE_ANSWERS).text)).toBe(ID)
  expect(idOf(updateText(withId(ID), WIRE_FULL).text)).toBeUndefined()
  expect(idOf(updateText(withId(ID), WIRE_LEGACY).text)).toBeUndefined()
  expect(idOf(updateText(withId(ID)).text)).toBeUndefined()
  // an ask with no id is the same text on every wire
  expect(updateText(withId(undefined), WIRE_ANSWERS).text).toBe(updateText(withId(undefined), WIRE_FULL).text)
  // an app that does not serve answers gets the bytes of an ask with no id
  expect(updateText(withId(ID), WIRE_FULL).text).toBe(updateText(withId(undefined), WIRE_FULL).text)
  expect(updateText(withId(ID), WIRE_LEGACY).text).toBe(updateText(withId(undefined), WIRE_LEGACY).text)
  // an agent's ask never carries one
  expect(JSON.parse(updateText(withId(ID), WIRE_ANSWERS).text).state.agent_asks.a1.id).toBeUndefined()
  // the id survives the cut of a long question and the shortening of a big body
  const long = buildUpdate({ ...emptySnap(), main: 'waiting 1' }, true, recOf(), 2, false, null, null, {
    asks: { main: { kind: 'question', id: ID, questions: [{ question: 'q'.repeat(2000), options: ['A'], multi: false }] }, agents: {} },
  })
  expect(idOf(updateText(long, WIRE_ANSWERS).text)).toBe(ID)
  expect(JSON.parse(updateText(long, WIRE_ANSWERS).text).state.ask.questions[0].question.length).toBe(2000)
})

// The mod through the kit: a terminal session, an app that says asks 3, and the app's GET /v1/answer/<id>
const ASK3 = replyOf('{"asks":3}')
const CLI = { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli' }
const isGet = (e: any) => String(e.url).includes('/v1/answer/')
const posts = (w: ReturnType<typeof wire>) => w.sent.filter(s => !String(s.init.url).includes('/v1/answer/'))
const gets = (w: ReturnType<typeof wire>) => w.sent.filter(s => String(s.init.url).includes('/v1/answer/'))
const pickReply = (pick: unknown) => replyOf(JSON.stringify({ pick }))
const TWO = TOOL_IN([q('Which letter?', ['A', longLabel('B'), 'C']), q('Which colours?', ['Red', 'Green', 'Blue'], true)])
const twoPerm = ($: any, extra: object = {}) => perm($, { tool_name: 'AskUserQuestion', tool_input: TWO, ...extra })
// the app has said asks 3 before the question comes, as it does in its first reply
const ready = async ($: any, w: ReturnType<typeof wire>) => {
  await start($)
  await w.clock.settle()
}
// The question posts' asks, oldest first
const questionAsks = (w: ReturnType<typeof wire>) => posts(w).filter(s => s.body.state?.ask?.kind === 'question').map(s => s.body.state.ask)
// A stand-in for devTopBars' side of the answers wire, as the app keeps it: the id of the main question in the newest
// update it took is the open one; a GET for an id is held while that id is open (or was never seen), and answered gone as
// soon as an update comes that no longer carries it. `mode` says what the next updates get: 'ok' (taken, the reply says
// asks 3), 'asks2' (taken, the reply says asks 2), 'held' (never answered, not taken) or 'refused' (a 500, not taken).
const macApp = () => {
  let open = ''
  const seen = new Set<string>()
  let parked: { id: string; answer: (v: unknown) => void }[] = []
  const app = {
    mode: 'ok' as 'ok' | 'asks2' | 'held' | 'refused',
    gone: 0,
    open: () => open,
    parked: () => parked.length,
    // answer every held GET, as the app does with a pick or when its hold runs out
    answer: (v: unknown) => parked.splice(0).forEach(p => p.answer(v)),
    fetch: (e: any) => {
      if (isGet(e)) {
        const id = String(e.url).split('/').pop()!
        return new Promise(answer => {
          parked.push({ id, answer })
          sweep()
        })
      }
      if (app.mode === 'held') return new Promise(() => undefined)
      if (app.mode === 'refused') return replyOf('{}', 500)
      const ask = JSON.parse(e.init?.body ?? 'null')?.state?.ask
      open = ask?.kind === 'question' && typeof ask.id === 'string' ? ask.id : ''
      if (open !== '') seen.add(open)
      sweep()
      return app.mode === 'asks2' ? ASKS_REPLY : ASK3
    },
  }
  const sweep = () => {
    const stay = parked.filter(p => p.id === open || !seen.has(p.id))
    const leave = parked.filter(p => !stay.includes(p))
    parked = stay
    for (const p of leave) {
      app.gone += 1
      p.answer(replyOf('{"gone":true}'))
    }
  }
  return app
}

test('answer: a pick from the app is returned as the tool\'s answers, with the original labels and questions', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[1], [0, 2]]) : ASK3) })
  await ready($, w)
  const r = await twoPerm($)
  await w.clock.settle()
  expect(r).toEqual({
    decision: { behavior: 'allow', updatedInput: { ...TWO, answers: { 'Which letter?': longLabel('B'), 'Which colours?': 'Red, Blue' } } },
  })
  // one GET, to the release app's socket, for the id the update carried
  expect(gets(w).length).toBe(1)
  expect(gets(w)[0]!.path).toBe(SOCK)
  expect(gets(w)[0]!.init).toMatchObject({ method: 'GET', timeoutMs: 30000 })
  const ask = posts(w).filter(s => s.body.state?.ask?.kind === 'question').pop()!.body.state.ask
  expect(/^[0-9a-f]{16}$/.test(ask.id)).toBe(true)
  expect(gets(w)[0]!.init.url).toBe(`http://localhost/v1/answer/${ask.id}`)
  // what was sent is cut (80 units), what came back is whole
  expect(ask.questions[0].options[1].length).toBe(ASK_LABEL_MAX)
  await w.clock.settle()
})

test('answer: after a {} that held 25 s the next GET follows; a pick ends the loop', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK3) })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  await w.clock.advance(25_000)
  h.release(replyOf('{}'))
  await w.clock.settle()
  expect(gets(w).length).toBe(2)
  h.release(pickReply([[0], [1]]))
  const r: any = await p
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': 'A', 'Which colours?': 'Green' })
  expect(gets(w).length).toBe(2)
  await w.clock.settle()
})

test('answer: the id is made once per question, differs between questions, and never goes to $.state', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? replyOf('{"gone":true}') : ASK3) })
  await ready($, w)
  await twoPerm($)
  await twoPerm($)
  const urls = gets(w).map(g => g.init.url)
  expect(urls.length).toBe(2)
  expect(urls[0]).not.toBe(urls[1])
  expect(JSON.stringify(w.saved)).not.toMatch(/[0-9a-f]{16}/)
  await w.clock.settle()
})

for (const [name, reply] of [
  ['gone', replyOf('{"gone":true}')],
  ['a non-200', replyOf('{}', 503)],
  ['a reply that does not parse', replyOf('nope')],
  ['a reply with extra keys', replyOf('{"pick":[[0],[0]],"x":1}')],
  ['an out-of-range pick', pickReply([[3], [0]])],
  ['a pick of the wrong size', pickReply([[0]])],
  ['two picks on a single choice', pickReply([[0, 1], [0]])],
  ['no pick on a multi', pickReply([[0], []])],
  ['an unsorted pick', pickReply([[0], [2, 0]])],
  ['a {} that came back at once', replyOf('{}')],
] as [string, unknown][]) {
  test(`answer: ${name} ends the wait with what the hooks beneath returned`, async ($, on) => {
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? reply : ASK3) })
    await ready($, w)
    const r = await twoPerm($)
    expect(r).toEqual({})
    expect(gets(w).length).toBe(1)
    // whatever ended it, the question stands and the sends after it carry it without its id
    await w.clock.settle()
    expect(questionAsks(w).length).toBeGreaterThan(0)
    expect(questionAsks(w).pop().id).toBeUndefined()
    await w.clock.advance(10_000)
    await w.clock.settle()
    expect(questionAsks(w).pop().id).toBeUndefined()
    expect(gets(w).length).toBe(1)
  })
}

test('answer: a refused fetch ends the wait, and the sends after it carry the question without its id', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? Promise.reject(new Error('connect ECONNREFUSED')) : ASK3) })
  await ready($, w)
  expect(await twoPerm($)).toEqual({})
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
  expect(questionAsks(w).length).toBeGreaterThan(0)
  expect(questionAsks(w).pop().id).toBeUndefined()
})

// The two-hour end has this test of the function only. A test through the hook, which has two hours' 720 heartbeats to
// pass while the hook waits, took 3.7 s of the 5 s a test gets.
test('answer pure: the wait for one question ends after two hours', () => {
  expect(answerWaitOver(1000, 1000)).toBe(false)
  expect(answerWaitOver(1000, 1000 + ANSWER_WAIT_MAX_MS - 1)).toBe(false)
  expect(answerWaitOver(1000, 1000 + ANSWER_WAIT_MAX_MS)).toBe(true)
  expect(answerWaitOver(1000, 1000 + 2 * ANSWER_WAIT_MAX_MS)).toBe(true)
  expect(answerWaitOver(1000, Number.NaN)).toBe(true)
})

for (const [name, stopIt] of [
  ['the question answered at the terminal (PostToolUse)', ($: any) => tool($, { tool_name: 'AskUserQuestion', tool_input: TWO })],
  ['the question ended (PostToolUseFailure)', ($: any) => toolFail($, { tool_name: 'AskUserQuestion', tool_input: TWO })],
  ['the turn ending (an Escape)', ($: any) => turn($)],
  ['the session ending', ($: any) => $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })],
  // a clear leaves the sender open (the process goes on), so only the stop ends this wait
  ['the session clearing', ($: any) => $.session.end({ reason: 'clear', sessionId: 'sess-1' })],
  ['a new question of the main thread', ($: any) => perm($, { tool_name: 'Bash', tool_input: {} })],
  ['a new answerable question of the main thread', ($: any) => $.classic.PermissionRequest({ tool_name: 'AskUserQuestion', tool_input: TOOL_IN([q('Again?', ['A'])]) })],
] as [string, ($: any) => Promise<unknown>][]) {
  test(`answer: ${name} ends the wait, and a pick that arrives after it is not used`, async ($, on) => {
    const h = holder()
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK3) })
    await ready($, w)
    const p = twoPerm($)
    await w.clock.settle()
    expect(gets(w).length).toBe(1)
    const second = stopIt($)
    await w.clock.settle()
    h.release(pickReply([[0], [0]]))
    expect(await p).toEqual({})
    h.release(replyOf('{"gone":true}'))
    await second
  })
}

test('answer: a PostToolUse of another tool, or of a subagent, does not end the wait', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK3) })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  await tool($, { tool_name: 'Bash' })
  await tool($, { tool_name: 'AskUserQuestion', tool_input: TWO, agent_id: 'a1' })
  await turn($, { agentId: 'a1' })
  await w.clock.settle()
  h.release(pickReply([[2], [0]]))
  const r: any = await p
  expect(r.decision.updatedInput.answers['Which letter?']).toBe('C')
  await w.clock.settle()
})

for (const [name, reply] of [
  ['an app that says nothing of asks', ok],
  ['an app that says asks 2', ASKS_REPLY],
] as [string, unknown][])
  test(`answer: no id and no wait for ${name}`, async ($, on) => {
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[0], [0]]) : reply) })
    await ready($, w)
    expect(await twoPerm($)).toEqual({})
    await w.clock.settle()
    expect(gets(w).length).toBe(0)
    expect(posts(w).some(s => s.body.state?.ask?.kind === 'question')).toBe(true)
    for (const s of posts(w)) expect(s.body.state?.ask?.id).toBeUndefined()
  })

for (const entry of ['claude-desktop', 'sdk-cli'])
  test(`answer: no id and no wait on a session whose entry point is ${entry}`, async ($, on) => {
    const w = wire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: entry }, fetch: e => (isGet(e) ? pickReply([[0], [0]]) : ASK3) })
    await ready($, w)
    expect(await twoPerm($)).toEqual({})
    await w.clock.settle()
    expect(gets(w).length).toBe(0)
    expect(posts(w).some(s => s.body.state?.ask?.kind === 'question')).toBe(true)
    for (const s of posts(w)) expect(s.body.state?.ask?.id).toBeUndefined()
  })

test('answer: a Bash call sent before the question in the same reply, ending while it waits, keeps the ask and its id on the sends, and the phone\'s pick still answers it', async ($, on) => {
  const app = macApp()
  const w = wire(on, { home: CLI, fetch: e => app.fetch(e) })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  const id = app.open()
  expect(id).not.toBe('')
  expect(app.parked()).toBe(1)
  await tool($, { tool_name: 'Bash' })
  await w.clock.settle()
  const before = posts(w).length
  await w.clock.advance(10_000)
  await w.clock.settle()
  // the heartbeat after it still carries the question with its id: the app keeps the GET held, never answers it gone
  expect(posts(w).length).toBeGreaterThan(before)
  const lastPost = posts(w)[posts(w).length - 1]!.body
  expect([word(lastPost.state.main), lastPost.state.ask?.id]).toEqual(['waiting', id])
  expect([app.open(), app.gone, app.parked()]).toEqual([id, 0, 1])
  app.answer(pickReply([[0], [1]]))
  const r: any = await p
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': 'A', 'Which colours?': 'Green' })
  await w.clock.settle()
})

test('answer: an empty label or question text gets no id and no wait', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[0]]) : ASK3) })
  await ready($, w)
  expect(await perm($, { tool_name: 'AskUserQuestion', tool_input: TOOL_IN([q('Q?', ['A', ''])]) })).toEqual({})
  expect(await perm($, { tool_name: 'AskUserQuestion', tool_input: TOOL_IN([q('', ['A', 'B'])]) })).toEqual({})
  await w.clock.settle()
  expect(gets(w).length).toBe(0)
  expect(posts(w).some(s => s.body.state?.ask?.kind === 'question')).toBe(true)
  for (const s of posts(w)) expect(s.body.state?.ask?.id).toBeUndefined()
  await w.clock.settle()
})

test('answer: no wait on a question that cannot be answered by number, a subagent\'s question, or a permission', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[0]]) : ASK3) })
  await ready($, w)
  const five = TOOL_IN([q('1', ['a']), q('2', ['a']), q('3', ['a']), q('4', ['a']), q('5', ['a'])])
  expect(await perm($, { tool_name: 'AskUserQuestion', tool_input: five })).toEqual({})
  expect(await perm($, { tool_name: 'AskUserQuestion', tool_input: TWO, agent_id: 'a1' })).toEqual({})
  expect(await perm($, { tool_name: 'Bash', tool_input: {} })).toEqual({})
  expect(await perm($, { tool_name: 'AskUserQuestion', tool_input: TOOL_IN([q('M?', ['A, B', 'C'], true)]) })).toEqual({})
  await w.clock.settle()
  expect(gets(w).length).toBe(0)
  for (const s of posts(w)) {
    expect(s.body.state?.ask?.id).toBeUndefined()
    for (const a of Object.values(s.body.state?.agent_asks ?? {})) expect((a as any).id).toBeUndefined()
  }
  await w.clock.settle()
})

const LONG_Q = 'q'.repeat(400)
const LONG = TOOL_IN([q(LONG_Q, ['A', 'B', 'C'])])
const longPerm = ($: any) => perm($, { tool_name: 'AskUserQuestion', tool_input: LONG })

for (const [name, mode] of [
  ['gets no reply (the 2 s timeout)', 'held'],
  ['is refused (a 500)', 'refused'],
] as [string, 'held' | 'refused'][])
  test(`answer: one heartbeat send that ${name} during a wait leaves the question whole and with its id on the next send, and the wait goes on to a pick`, async ($, on) => {
    const app = macApp()
    const w = wire(on, { home: CLI, fetch: app.fetch })
    await ready($, w)
    const p = longPerm($)
    await w.clock.settle()
    const id = app.open()
    expect(/^[0-9a-f]{16}$/.test(id)).toBe(true)
    expect(app.parked()).toBe(1)
    // the heartbeat at 10 s fails; the one at 20 s is taken again
    app.mode = mode
    await w.clock.advance(10_000)
    await w.clock.settle()
    await w.clock.advance(2000)
    await w.clock.settle()
    app.mode = 'ok'
    const before = posts(w).length
    await w.clock.advance(8000)
    await w.clock.settle()
    const after = posts(w).slice(before)
    expect(after.length).toBeGreaterThan(0)
    for (const s of after) {
      expect(s.body.state.ask.id).toBe(id)
      expect(s.body.state.ask.questions[0].question.length).toBe(400)
    }
    // the app was never told the id is withdrawn: it still holds the one GET, and its pick is used
    expect(app.gone).toBe(0)
    expect(app.parked()).toBe(1)
    expect(gets(w).length).toBe(1)
    app.answer(pickReply([[2]]))
    const r: any = await p
    expect(r.decision.updatedInput.answers).toEqual({ [LONG_Q]: 'C' })
    await w.clock.settle()
  })

test('answer: while every heartbeat send fails, a wait that began goes on: the id stays on the sends, the next GET follows a {} and a later pick is taken', async ($, on) => {
  const app = macApp()
  const w = wire(on, { home: CLI, fetch: app.fetch })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  const id = app.open()
  expect(gets(w).length).toBe(1)
  app.mode = 'refused'
  const before = posts(w).length
  await w.clock.advance(25_000)
  await w.clock.settle()
  expect(posts(w).length).toBeGreaterThan(before + 1)
  for (const s of posts(w).slice(before)) expect(s.body.state.ask.id).toBe(id)
  // the app's hold ran out: the wait asks again although no reply lists the app as serving answers any more
  app.answer(replyOf('{}'))
  await w.clock.settle()
  expect(gets(w).length).toBe(2)
  app.answer(pickReply([[1], [2]]))
  const r: any = await p
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': longLabel('B'), 'Which colours?': 'Blue' })
  expect(app.gone).toBe(0)
  await w.clock.settle()
})

test('answer: once the wait is over, a send that fails puts the app back on the legacy wire: the next send carries a cut question and no id', async ($, on) => {
  const app = macApp()
  const w = wire(on, { home: CLI, fetch: app.fetch })
  await ready($, w)
  const p = longPerm($)
  await w.clock.settle()
  const id = app.open()
  app.answer(pickReply([[0]]))
  const r: any = await p
  expect(r.decision.updatedInput.answers).toEqual({ [LONG_Q]: 'A' })
  // the question stays on the sends, with its id, until its tool finishes
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(questionAsks(w).pop().id).toBe(id)
  app.mode = 'refused'
  await w.clock.advance(10_000)
  await w.clock.settle()
  app.mode = 'ok'
  const before = posts(w).length
  await w.clock.advance(10_000)
  await w.clock.settle()
  const next = posts(w)[before]!.body.state.ask
  expect(next.id).toBeUndefined()
  expect(next.questions[0].question.length).toBe(ASK_QUESTION_LEGACY_MAX)
})

test('answer: an app whose reply stops saying asks 3 during a wait gets the next send without the id, and the wait ends', async ($, on) => {
  const app = macApp()
  const w = wire(on, { home: CLI, fetch: app.fetch })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  const id = app.open()
  expect(app.parked()).toBe(1)
  // the update at 10 s still carries the id; its reply says asks 2. (devTopBars itself answers a held GET gone within
  // a second of no longer serving answers; this stand-in goes on holding it, so that what ends the wait here is the
  // mod's own rule alone: the next update goes without the id)
  app.mode = 'asks2'
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(questionAsks(w).pop().id).toBe(id)
  expect(app.gone).toBe(0)
  // the one at 20 s carries none, so the app answers the held GET gone and the wait ends
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(questionAsks(w).pop().id).toBeUndefined()
  expect(app.gone).toBe(1)
  expect(await p).toEqual({})
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
})

test('answer: an app that stops saying asks 3 is no longer waited on', async ($, on) => {
  let said = ASK3
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[0], [0]]) : said) })
  await ready($, w)
  said = ASKS_REPLY
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(await twoPerm($)).toEqual({})
  expect(gets(w).length).toBe(0)
  await w.clock.settle()
})

test('answer: with two apps, a pick from either is used, and both are asked for the same id', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const w = wire(on, {
    home: CLI,
    fetch: e => (isGet(e) ? (String(e.init.socketPath).includes('com.a.b') ? pickReply([[2], [1]]) : new Promise(() => undefined)) : ASK3),
  })
  await ready($, w)
  const r: any = await twoPerm($)
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': 'C', 'Which colours?': 'Green' })
  expect(gets(w).length).toBe(2)
  expect(new Set(gets(w).map(g => g.init.url)).size).toBe(1)
  await w.clock.settle()
})

test('answer: with two apps, one whose GET is refused at once and one that picks later, the pick is used', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const h = holder()
  const w = wire(on, {
    home: CLI,
    fetch: e => (isGet(e) ? (String(e.init.socketPath).includes('com.a.b') ? h.hook() : Promise.reject(new Error('connect ECONNREFUSED'))) : ASK3),
  })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  expect(gets(w).length).toBe(2)
  h.release(pickReply([[2], [1]]))
  const r: any = await p
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': 'C', 'Which colours?': 'Green' })
  expect(gets(w).length).toBe(2) // the refused app is not asked again
  await w.clock.settle()
})

test('answer: a wait that ends with no answer while the question stands withdraws its id from the sends after it', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK3) })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  const asks = () => posts(w).filter(s => s.body.state?.ask?.kind === 'question').map(s => s.body.state.ask)
  // the question went out with its id and the app holds the GET for it
  expect(gets(w).length).toBe(1)
  expect(/^[0-9a-f]{16}$/.test(asks().pop().id)).toBe(true)
  // the app says gone: the send after that carries the same question with no id, so that the app stops offering it for
  // an answer nobody waits for
  h.release(replyOf('{"gone":true}'))
  expect(await p).toEqual({})
  await w.clock.settle()
  expect(asks().pop().id).toBeUndefined()
  expect(asks().pop().questions.length).toBe(2)
  // the heartbeat after it carries none either, and no further GET is made
  const before = posts(w).length
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(posts(w).length).toBeGreaterThan(before)
  expect(asks().pop().id).toBeUndefined()
  expect(gets(w).length).toBe(1)
})

test('answer: when the hooks beneath answer the request, no GET is made and the sends after it carry the question without its id', async ($, on) => {
  const decision = { decision: { behavior: 'deny', message: 'no' } }
  const app = macApp()
  const w = wire(on, { home: CLI, fetch: app.fetch, permission: () => decision })
  await ready($, w)
  expect(await twoPerm($)).toEqual(decision)
  await w.clock.settle()
  expect(gets(w).length).toBe(0)
  expect(questionAsks(w).length).toBeGreaterThan(0)
  expect(questionAsks(w).pop().id).toBeUndefined()
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(questionAsks(w).pop().id).toBeUndefined()
  expect(app.open()).toBe('')
  expect(gets(w).length).toBe(0)
})

test('answer: a non-200 with an empty {} that was held over a second ends the wait (a held {} with a 200 would not)', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK3) })
  await ready($, w)
  const p = twoPerm($)
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  await w.clock.advance(5000)
  h.release(replyOf('{}', 503))
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  expect(await p).toEqual({})
  await w.clock.settle()
  expect(questionAsks(w).pop().id).toBeUndefined()
})

test('answer: an app that first says asks 3 while the question waits on the hooks beneath gets it again at once, with its id', async ($, on) => {
  const beneath = holder()
  let said: unknown = ok
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[0], [1]]) : said), permission: () => beneath.hook() })
  await ready($, w)
  said = ASK3
  const p = twoPerm($)
  await w.clock.settle()
  // no time has passed: the send that learned of asks 3 carried no id, the one it asked for carries it
  const sentIds = questionAsks(w).map(a => a.id)
  expect(sentIds.length).toBeGreaterThan(1)
  expect(sentIds[0]).toBeUndefined()
  expect(/^[0-9a-f]{16}$/.test(sentIds[sentIds.length - 1])).toBe(true)
  expect(gets(w).length).toBe(0)
  beneath.release({})
  const r: any = await p
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': 'A', 'Which colours?': 'Green' })
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
})

// ---------------------------------------------------------------- allowing or denying a tool from the phone

const CMD = 'git branch -D old'
const PERMIT_EVENT = (extra: object = {}) => ({ tool_name: 'Bash', tool_input: { command: CMD }, cwd: '/work/proj/sub', ...extra })
const BARE = { kind: 'permission', tool: 'Bash' }

test('permit pure: the lists, the bounds and the deny message', () => {
  expect([...PERMIT_TOOLS]).toEqual(['Bash', 'Write', 'Edit'])
  expect([...PERMIT_NEVER]).toEqual(['ExitPlanMode', 'EnterPlanMode'])
  for (const never of PERMIT_NEVER) expect([never, PERMIT_TOOLS.includes(never)]).toEqual([never, false])
  expect([PERMIT_TEXT_MAX, PERMIT_CWD_MAX]).toEqual([2000, 300])
  expect(PERMIT_DENY_MESSAGE).toBe('Denied from the phone. Do not do this another way; if it is needed, say so.')
  expect(WIRE_PERMITS).toEqual({ questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL, ids: true, permits: true })
})

test('permit pure: a Bash command alone, or with a description, is shown as the command itself', () => {
  expect(permitText('Bash', { command: 'ls -la' })).toBe('ls -la')
  expect(permitText('Bash', { command: 'ls -la', description: 'Something else entirely' })).toBe('ls -la')
  expect(permitText('Bash', { command: 'a\n\tb && c' })).toBe('a\n\tb && c')
  expect(permitText('Bash', { command: 'echo é 字 😀' })).toBe('echo é 字 😀')
  expect(permitText('Bash', { command: ' ' })).toBe(' ')
})

test('permit pure: a Bash with any other key, and every other listed tool, is shown as its whole input', () => {
  for (const extra of [{ timeout: 5000 }, { run_in_background: true }, { dangerouslyDisableSandbox: true }, { a_key_of_a_later_version: 1 }]) {
    const input = { command: 'ls', description: 'd', ...extra }
    expect(permitText('Bash', input)).toBe(JSON.stringify(input, null, 1))
  }
  expect(permitText('Bash', { command: 'sleep 60', run_in_background: true })).toBe('{\n "command": "sleep 60",\n "run_in_background": true\n}')
  // a command that is not a string, or no command at all: the whole input, never a guess
  expect(permitText('Bash', { command: 7 })).toBe('{\n "command": 7\n}')
  expect(permitText('Bash', { description: 'only this' })).toBe('{\n "description": "only this"\n}')
  expect(permitText('Write', { file_path: '/work/a.txt', content: 'one\ntwo\n' })).toBe('{\n "file_path": "/work/a.txt",\n "content": "one\\ntwo\\n"\n}')
  // an Edit: the four keys of its request, whole and in their order
  expect(permitText('Edit', { file_path: '/work/a.txt', old_string: 'beta', new_string: 'gamma', replace_all: false })).toBe(
    '{\n "file_path": "/work/a.txt",\n "old_string": "beta",\n "new_string": "gamma",\n "replace_all": false\n}',
  )
})

test('permit pure: a tool off the list, a named tool, and an input that is not an object or is empty are never answerable', () => {
  const input = { command: 'ls', file_path: '/x', plan: 'p' }
  for (const tool of ['MultiEdit', 'NotebookEdit', 'edit', 'Edit ', 'Read', 'AskUserQuestion', 'ExitPlanMode', 'EnterPlanMode', 'bash', 'BASH', 'Bash ', '', 'mcp__x__Bash', 'mcp__x__Edit', 7, null, undefined, ['Bash']])
    expect([tool, permitText(tool, input)]).toEqual([tool, null])
  for (const tool of ['Bash', 'Write', 'Edit'])
    for (const bad of [null, undefined, 'ls', 7, true, [], ['ls'], {}]) expect([tool, bad, permitText(tool, bad)]).toEqual([tool, bad, null])
  // an empty command shows nothing
  expect(permitText('Bash', { command: '' })).toBeNull()
  expect(permitText('Bash', { command: '', description: 'd' })).toBeNull()
})

test('permit pure: a tool named in PERMIT_NEVER is not answerable even while the list holds it', () => {
  const list = PERMIT_TOOLS as string[]
  const before = list.length
  list.push('Zzz', ...PERMIT_NEVER)
  try {
    // the control: the list is what permitText reads
    expect(permitText('Zzz', { plan: 'p' })).toBe(JSON.stringify({ plan: 'p' }, null, 1))
    for (const never of PERMIT_NEVER) expect([never, permitText(never, { plan: 'p' })]).toEqual([never, null])
  } finally {
    list.length = before
  }
  expect([...PERMIT_TOOLS]).toEqual(['Bash', 'Write', 'Edit'])
})

test('permit pure: the text is never cut: 2,000 units is answerable, 2,001 is not', () => {
  expect(permitText('Bash', { command: 'a'.repeat(2000) })?.length).toBe(2000)
  expect(permitText('Bash', { command: 'a'.repeat(2001) })).toBeNull()
  // the same for the whole-input form: its length is the JSON text's
  const fit = (n: number) => ({ file_path: '/f', content: 'c'.repeat(n) })
  const base = JSON.stringify(fit(0), null, 1).length
  expect(permitText('Write', fit(2000 - base))?.length).toBe(2000)
  expect(permitText('Write', fit(2001 - base))).toBeNull()
  const fitEdit = (n: number) => ({ file_path: '/f', old_string: 'o', new_string: 'n'.repeat(n), replace_all: false })
  const baseEdit = JSON.stringify(fitEdit(0), null, 1).length
  expect(permitText('Edit', fitEdit(2000 - baseEdit))?.length).toBe(2000)
  expect(permitText('Edit', fitEdit(2001 - baseEdit))).toBeNull()
  // an emoji is two units
  expect(permitText('Bash', { command: '😀'.repeat(1000) })?.length).toBe(2000)
  expect(permitText('Bash', { command: `a${'😀'.repeat(1000)}` })).toBeNull()
})

// One sample or more of each refused class. raw: JSON.stringify leaves it as it is (so the whole-input form is refused
// too); not raw: it writes an escape, which is shown as that escape
const REFUSED_SAMPLES: [string, string, boolean][] = [
  ['Cc bell', '\u0007', false],
  ['Cc carriage return', '\r', false],
  ['Cc escape', '\u001b', false],
  ['Cc nul', '\u0000', false],
  ['Cc delete', '\u007f', true],
  ['Cc next line (C1)', '\u0085', true],
  ['Cf zero-width space', '​', true],
  ['Cf right-to-left override', '‮', true],
  ['Cf right-to-left mark', '‏', true],
  ['Cf left-to-right isolate', '⁦', true],
  ['Cf byte order mark', '﻿', true],
  ['Cf soft hyphen', '­', true],
  ['Cf tag letter', '\u{e0041}', true],
  ['Zl line separator', ' ', true],
  ['Zp paragraph separator', ' ', true],
  ['Zs no-break space', '\u00a0', true],
  ['Zs Ogham space mark', '\u1680', true],
  ['Zs en quad', '\u2000', true],
  ['Zs hair space', '\u200a', true],
  ['Zs narrow no-break space', '\u202f', true],
  ['Zs medium mathematical space', '\u205f', true],
  ['Zs ideographic space', '\u3000', true],
  ['Lo Hangul choseong filler', '\u115f', true],
  ['Lo Hangul jungseong filler', '\u1160', true],
  ['Lo Hangul filler', '\u3164', true],
  ['Lo halfwidth Hangul filler', '\uffa0', true],
  ['So Braille pattern blank', '\u2800', true],
  ['So object replacement character', '\ufffc', true],
  ['DI combining grapheme joiner (Mn)', '\u034f', true],
  ['DI Khmer vowel inherent AQ (Mn)', '\u17b4', true],
  ['DI Mongolian free variation selector one (Mn)', '\u180b', true],
  ['DI variation selector-1 (Mn)', '\ufe00', true],
  ['DI variation selector-16 (Mn)', '\ufe0f', true],
  ['DI variation selector-17 (Mn, astral)', '\u{e0100}', true],
  ['DI unassigned U+2065', '\u2065', true],
  ['DI unassigned U+FFF0', '\ufff0', true],
  ['DI unassigned U+E0000 (astral)', '\u{e0000}', true],
  ['R Hebrew letter', 'א', true],
  ['R Hebrew presentation form', 'יִ', true],
  ['R Phoenician (astral)', '\u{10900}', true],
  ['R Adlam (astral)', '\u{1e900}', true],
  ['AL Arabic letter', 'ا', true],
  ['AL Syriac letter', 'ܐ', true],
  ['AL Arabic presentation form', 'ﺍ', true],
  ['AN Arabic-Indic digit', '٠', true],
  ['AN Arabic number sign', '؀', true],
  ['a lone high surrogate', '\ud83d', false],
  ['a lone low surrogate', '\ude00', false],
]

test('permit pure: a text with a refused character is not answerable, one sample or more of each class', () => {
  for (const [name, c, raw] of REFUSED_SAMPLES) {
    expect([name, permitText('Bash', { command: `echo a${c}b` })]).toEqual([name, null])
    expect([name, permitText('Bash', { command: c })]).toEqual([name, null])
    expect([name, hasRefused(`a${c}b`, true), hasRefused(`a${c}b`, false)]).toEqual([name, true, true])
    const whole = permitText('Write', { file_path: '/f', content: `a${c}b` })
    if (raw) expect([name, whole]).toEqual([name, null])
    else {
      // what is shown is the escape JSON.stringify wrote: no refused character is left in it
      expect([name, typeof whole, hasRefused(whole ?? '\u0007', true)]).toEqual([name, 'string', false])
      expect([name, whole?.includes('\\u') || whole?.includes('\\r')]).toEqual([name, true])
    }
    // in a key, too
    expect([name, raw, permitText('Write', { [`k${c}`]: 1 }) === null]).toEqual([name, raw, raw])
  }
  // newline and tab are allowed in a text, and in nothing else
  expect([hasRefused('a\n\tb', true), hasRefused('a\nb', false), hasRefused('a\tb', false)]).toEqual([false, true, true])
  // ordinary text of other scripts, the plain space, combining marks (Mn, Mc, Me) that are neither inside the
  // right-to-left blocks nor default-ignorable, the kin of the five refused by number (a Hangul syllable, a leading
  // jamo, a compatibility jamo, a halfwidth jamo, a Braille pattern with a dot), the replacement character U+FFFD, four
  // characters whose names say blank, null or filler and that are not default-ignorable (U+1D159, U+13441, U+13442,
  // U+16FE4), and a sign that can be an emoji, without a variation selector, are not refused
  for (const fine of ['plain', 'éüñ', '字漢', 'Жд', 'αβ', '😀', ' ', 'a b', 'e\u0301', '\u0915\u0903', 'a\u20dd', '\ud55c', '\u1100', '\u3131', '\uffa1', '\u2801', '\ufffd', '\u{1d159}', '\u{13441}', '\u{13442}', 'a\u{16fe4}', '\u26a0', '\u2764'])
    expect([fine, hasRefused(fine, false), permitText('Bash', { command: fine })]).toEqual([fine, false, fine])
})

test('permit pure: every space other than the plain one is refused, in a text, a folder and a key; the plain one is not', () => {
  // general category Zs, all of it but U+0020
  const spaces = [0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000]
  for (const cp of spaces) {
    const c = String.fromCodePoint(cp)
    expect([cp, hasRefused(`a${c}b`, true), hasRefused(`a${c}b`, false), hasRefused(c, true)]).toEqual([cp, true, true, true])
    expect([cp, permitText('Bash', { command: `rm -rf a${c}b` })]).toEqual([cp, null])
    expect([cp, permitText('Edit', { file_path: `/f${c}g`, old_string: 'o', new_string: 'n' })]).toEqual([cp, null])
    expect([cp, permitText('Write', { [`k${c}`]: 1 })]).toEqual([cp, null])
    expect([cp, permitOf(PERMIT_EVENT({ cwd: `/w/a${c}b` }))]).toEqual([cp, null])
  }
  // the same requests with the plain space are answerable
  expect(permitText('Bash', { command: 'rm -rf a b' })).toBe('rm -rf a b')
  expect(permitText('Edit', { file_path: '/f g', old_string: 'o', new_string: 'n' })).toBe('{\n "file_path": "/f g",\n "old_string": "o",\n "new_string": "n"\n}')
  expect(permitOf(PERMIT_EVENT({ cwd: '/w/a b' }))).toEqual({ text: CMD, cwd: '/w/a b' })
  // a newline or a tab beside a plain space stays allowed in a text
  expect(permitText('Bash', { command: 'a b\n\tc d' })).toBe('a b\n\tc d')
})

test('permit pure: the Hangul fillers and the Braille pattern blank are refused, in a text, a folder and a key; the code points beside them are not', () => {
  // not spaces in Unicode (general category Lo, and So for the last), refused by number: they draw as nothing or as a blank
  const blanks = [0x115f, 0x1160, 0x3164, 0xffa0, 0x2800]
  for (const cp of blanks) {
    const c = String.fromCodePoint(cp)
    expect([cp, hasRefused(`a${c}b`, true), hasRefused(`a${c}b`, false), hasRefused(c, true)]).toEqual([cp, true, true, true])
    expect([cp, permitText('Bash', { command: `rm -rf a${c}b` })]).toEqual([cp, null])
    expect([cp, permitText('Edit', { file_path: `/f${c}g`, old_string: 'o', new_string: 'n' })]).toEqual([cp, null])
    expect([cp, permitText('Write', { [`k${c}`]: 1 })]).toEqual([cp, null])
    expect([cp, permitOf(PERMIT_EVENT({ cwd: `/w/a${c}b` }))]).toEqual([cp, null])
  }
  // the eight code points next to them stay answerable, in a text, a folder and a key (U+115F and U+1160 are side by
  // side, so each of those two has one such neighbour, on its outer side)
  const beside = [0x115e, 0x1161, 0x3163, 0x3165, 0xff9f, 0xffa1, 0x27ff, 0x2801]
  for (const cp of beside) {
    const c = String.fromCodePoint(cp)
    expect([cp, hasRefused(`a${c}b`, true), hasRefused(`a${c}b`, false), hasRefused(c, true)]).toEqual([cp, false, false, false])
    expect([cp, permitText('Bash', { command: `rm -rf a${c}b` })]).toEqual([cp, `rm -rf a${c}b`])
    expect([cp, permitText('Write', { [`k${c}`]: 1 }) === null]).toEqual([cp, false])
    expect([cp, permitOf(PERMIT_EVENT({ cwd: `/w/a${c}b` }))]).toEqual([cp, { text: CMD, cwd: `/w/a${c}b` }])
  }
})

test('permit pure: the object replacement character and the default-ignorable characters are refused, in a text, a folder and a key; the code points beside them are not', () => {
  // U+FFFC (So) is refused by number; the rest by Unicode's property Default_Ignorable_Code_Point, walked here as the
  // seventeen ranges Unicode 17 gives it (4,174 code points; the format characters and the Hangul fillers among them
  // were refused before). A later Unicode may add to the property, never to this list
  const ranges: [number, number][] = [[0xad, 0xad], [0x34f, 0x34f], [0x61c, 0x61c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180f], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f], [0x3164, 0x3164], [0xfe00, 0xfe0f], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff0, 0xfff8], [0x1bca0, 0x1bca3], [0x1d173, 0x1d17a], [0xe0000, 0xe0fff]]
  let count = 0
  const allowed: number[] = []
  for (const [from, to] of ranges)
    for (let cp = from; cp <= to; cp++) {
      count++
      if (!hasRefused(String.fromCodePoint(cp), false)) allowed.push(cp)
    }
  expect([count, allowed]).toEqual([4174, []])
  // U+FFFC and the ends of each run of code points the property adds to what was refused, in a text, a folder and a key
  const added = [0xfffc, 0x34f, 0x17b4, 0x17b5, 0x180b, 0x180d, 0x180f, 0x2065, 0xfe00, 0xfe0f, 0xfff0, 0xfff8, 0xe0000, 0xe0002, 0xe001f, 0xe0080, 0xe0100, 0xe01ef, 0xe0fff]
  for (const cp of added) {
    const c = String.fromCodePoint(cp)
    expect([cp, hasRefused(`a${c}b`, true), hasRefused(`a${c}b`, false), hasRefused(c, true)]).toEqual([cp, true, true, true])
    expect([cp, permitText('Bash', { command: `rm -rf a${c}b` })]).toEqual([cp, null])
    expect([cp, permitText('Edit', { file_path: `/f${c}g`, old_string: 'o', new_string: 'n' })]).toEqual([cp, null])
    expect([cp, permitText('Write', { [`k${c}`]: 1 })]).toEqual([cp, null])
    expect([cp, permitOf(PERMIT_EVENT({ cwd: `/w/a${c}b` }))]).toEqual([cp, null])
  }
  // an emoji that carries the variation selector U+FE0F is refused; the same sign without the selector is not
  const sign = String.fromCodePoint(0x26a0)
  expect(permitText('Bash', { command: `echo ${sign}${String.fromCodePoint(0xfe0f)}` })).toBeNull()
  expect(permitText('Bash', { command: `echo ${sign}` })).toBe(`echo ${sign}`)
  // the code points next to those runs that no class refuses stay answerable, in a text, a folder and a key, and so do
  // the replacement character and four characters whose names say blank, null or filler
  const beside = [0x34e, 0x350, 0x17b3, 0x17b6, 0x180a, 0x1810, 0xfe10, 0xffef, 0xfffd, 0xdfffd, 0xe1000, 0x1d159, 0x13441, 0x13442, 0x16fe4]
  for (const cp of beside) {
    const c = String.fromCodePoint(cp)
    expect([cp, hasRefused(`a${c}b`, true), hasRefused(`a${c}b`, false), hasRefused(c, true)]).toEqual([cp, false, false, false])
    expect([cp, permitText('Bash', { command: `rm -rf a${c}b` })]).toEqual([cp, `rm -rf a${c}b`])
    expect([cp, permitText('Write', { [`k${c}`]: 1 }) === null]).toEqual([cp, false])
    expect([cp, permitOf(PERMIT_EVENT({ cwd: `/w/a${c}b` }))]).toEqual([cp, { text: CMD, cwd: `/w/a${c}b` }])
  }
})

test('permit pure: two surrogate halves with only newlines or tabs between them are two lone halves, refused', () => {
  for (const between of ['\n', '\t', '\n\n\t', '\t\n'])
    expect([between, permitText('Bash', { command: `echo \ud83d${between}\ude00` })]).toEqual([between, null])
  expect(permitText('Bash', { command: 'echo \ud83d\n\ude00', description: 'd' })).toBeNull()
  // a whole pair on each side of a newline or a tab is fine, and so are the newline and the tab themselves
  expect(permitText('Bash', { command: 'echo 😀\n😀\t😀' })).toBe('echo 😀\n😀\t😀')
  expect(permitText('Bash', { command: 'a\n\n\tb' })).toBe('a\n\n\tb')
})

test('permit pure: permitOf gives the text and the folder, and null without a usable folder or tool name', () => {
  expect(permitOf(PERMIT_EVENT())).toEqual({ text: CMD, cwd: '/work/proj/sub' })
  expect(permitOf(PERMIT_EVENT({ tool_name: 'Write', tool_input: { file_path: 'a', content: 'b' } }))).toEqual({
    text: '{\n "file_path": "a",\n "content": "b"\n}',
    cwd: '/work/proj/sub',
  })
  expect(permitOf(PERMIT_EVENT({ tool_name: 'Edit', tool_input: { file_path: 'a', old_string: 'b', new_string: 'c', replace_all: true } }))).toEqual({
    text: '{\n "file_path": "a",\n "old_string": "b",\n "new_string": "c",\n "replace_all": true\n}',
    cwd: '/work/proj/sub',
  })
  // only tool_name, tool_input and cwd are read
  expect(permitOf(PERMIT_EVENT({ agent_id: 'a1', permission_mode: 'auto', anything: { else: 1 } }))).toEqual({ text: CMD, cwd: '/work/proj/sub' })
  expect(permitOf(PERMIT_EVENT({ cwd: '/'.repeat(300) }))?.cwd.length).toBe(300)
  for (const cwd of [undefined, null, '', 7, ['/w'], '/'.repeat(301), '/w\nx', '/w\tx', ...REFUSED_SAMPLES.map(x => `/w/${x[1]}`)])
    expect([cwd, permitOf(PERMIT_EVENT({ cwd }))]).toEqual([cwd, null])
  for (const e of [null, undefined, 'x', 7, [], {}, { cwd: '/w' }, { tool_name: 'Bash', cwd: '/w' }, PERMIT_EVENT({ tool_name: 'Read' }), PERMIT_EVENT({ tool_input: {} })])
    expect([e, permitOf(e)]).toEqual([e, null])
})

test('permit pure: the id names one request: it changes with the tool, the input, the time and the counter', () => {
  const base = { sessionId: 's', askKey: '', nowMs: 5, counter: 1, questions: ['Bash', { command: CMD }] as unknown }
  const id = askIdOf(base)
  expect(/^[0-9a-f]{16}$/.test(id)).toBe(true)
  expect(askIdOf({ ...base })).toBe(id)
  for (const other of [{ counter: 2 }, { nowMs: 6 }, { sessionId: 't' }, { questions: ['Write', { command: CMD }] }, { questions: ['Bash', { command: `${CMD} ` }] }])
    expect([other, askIdOf({ ...base, ...other }) === id]).toEqual([other, false])
  // what the id is made over is what a PostToolUse is compared with
  expect(permitKey('Bash', { command: CMD })).toBe(JSON.stringify(['Bash', { command: CMD }]))
  expect(permitKey('Bash', { command: CMD })).not.toBe(permitKey('Bash', { command: CMD, timeout: 1 }))
  expect(permitKey('Bash', { command: CMD })).not.toBe(permitKey('Write', { command: CMD }))
  const loop: Record<string, unknown> = {}
  loop.self = loop
  expect(permitKey('Bash', loop)).toBe('')
})

test('permit pure: the answer reply is {"allow":true} or {"allow":false}, only that key and a boolean', () => {
  expect(parseAnswerReply('{"allow":true}')).toEqual({ kind: 'permit', allow: true })
  expect(parseAnswerReply('{"allow":false}')).toEqual({ kind: 'permit', allow: false })
  expect(parseAnswerReply(' { "allow" : true } ')).toEqual({ kind: 'permit', allow: true })
  for (const bad of ['{"allow":1}', '{"allow":0}', '{"allow":"true"}', '{"allow":null}', '{"allow":[true]}', '{"allow":true,"x":1}', '{"allow":true,"pick":[[0]]}', '{"allow":true,"gone":true}', '{"Allow":true}', '[{"allow":true}]', 'true'])
    expect([bad, parseAnswerReply(bad)]).toEqual([bad, { kind: 'bad' }])
  // the other replies are as they were
  expect(parseAnswerReply('{}')).toEqual({ kind: 'none' })
  expect(parseAnswerReply('{"gone":true}')).toEqual({ kind: 'gone' })
  expect(parseAnswerReply('{"pick":[[0]]}')).toEqual({ kind: 'pick', pick: [[0]] })
})

test('permit pure: the reply says permits only as an integer of 4 or more', () => {
  const r = (t: unknown) => parseReply(t)
  expect([r('{"asks":3}').answers, r('{"asks":3}').permits]).toEqual([true, false])
  expect([r('{"asks":4}').asks, r('{"asks":4}').answers, r('{"asks":4}').permits]).toEqual([true, true, true])
  expect(r('{"asks":5}').permits).toBe(true)
  for (const bad of ['{"asks":4.5}', '{"asks":"4"}', '{"asks":null}', '{"asks":true}', '{"asks":[4]}', '{}', '{"asks":2}', 'not json'])
    expect([bad, r(bad).permits]).toEqual([bad, false])
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":4}`
  expect(longest.length).toBe(62)
  expect(r(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: true, permits: true })
})

const PERMIT_ASK: Ask = { kind: 'permission', tool: 'Bash', text: CMD, cwd: '/work/proj', id: '0123456789abcdef' }
const permitUpdate = (main: Ask, agents: Record<string, Ask> = {}): ReturnType<typeof buildUpdate> =>
  buildUpdate({ ...emptySnap(), main: 'waiting 1' }, true, recOf(), 2, false, null, null, { asks: { main, agents } })
const askIn = (text: string) => JSON.parse(text).state.ask

test('permit pure: the text, the folder and the id go only to an app that takes permits; every other wire gets the tool\'s name', () => {
  expect(askIn(updateText(permitUpdate(PERMIT_ASK), WIRE_PERMITS).text)).toEqual(PERMIT_ASK)
  for (const wire of [WIRE_ANSWERS, WIRE_FULL, WIRE_LEGACY, undefined]) {
    const text = updateText(permitUpdate(PERMIT_ASK), wire).text
    expect(askIn(text)).toEqual(BARE)
    expect([text.includes(CMD), text.includes('/work/proj'), text.includes('0123456789abcdef')]).toEqual([false, false, false])
  }
  // a permission that is not a permit is the same text on every wire
  const plain = updateText(permitUpdate(BARE as Ask), WIRE_PERMITS).text
  for (const wire of [WIRE_ANSWERS, WIRE_FULL]) expect(updateText(permitUpdate(BARE as Ask), wire).text).toBe(plain)
  // an app that takes permits serves answers too: a question keeps its id there
  expect(askIn(updateText(permitUpdate({ ...ASKED, id: 'fedcba9876543210' } as Ask), WIRE_PERMITS).text).id).toBe('fedcba9876543210')
})

test('permit pure: past the body limit the text, the folder and the id are dropped together, never cut', () => {
  const long: Ask = { ...PERMIT_ASK, text: 'x'.repeat(2000) } as Ask
  const bareLength = updateText(permitUpdate(BARE as Ask), WIRE_PERMITS).text.length
  const whole = updateText(permitUpdate(long), WIRE_PERMITS).text
  expect(askIn(whole)).toEqual(long)
  // a limit the bare ask fits and the permit does not, by one byte and by many
  for (const bodyMax of [whole.length - 1, bareLength + 1000, bareLength]) {
    const text = updateText(permitUpdate(long), { ...WIRE_PERMITS, bodyMax }).text
    expect([bodyMax, askIn(text)]).toEqual([bodyMax, BARE])
    expect([bodyMax, text.includes('xxxx')]).toEqual([bodyMax, false])
  }
  // exactly at the limit it goes whole
  expect(askIn(updateText(permitUpdate(long), { ...WIRE_PERMITS, bodyMax: whole.length }).text)).toEqual(long)
  // the subagents' asks go before the permit does
  const agents = { a1: ASKED }
  const withAgents = updateText(permitUpdate(long, agents), WIRE_PERMITS).text
  const kept = JSON.parse(updateText(permitUpdate(long, agents), { ...WIRE_PERMITS, bodyMax: withAgents.length - 1 }).text).state
  expect([kept.agent_asks, kept.ask]).toEqual([undefined, long])
})

// The mod through the kit: a terminal session, an app that says asks 4, and the app's GET /v1/answer/<id>
const ASK4 = replyOf('{"asks":4}')
const ALLOW = replyOf('{"allow":true}')
const DENY = replyOf('{"allow":false}')
const permReq = ($: any, extra: object = {}) => $.classic.PermissionRequest(PERMIT_EVENT(extra))
const permissionAsks = (w: ReturnType<typeof wire>) => posts(w).filter(s => s.body.state?.ask?.kind === 'permission').map(s => s.body.state.ask)
const noPermitSent = (w: ReturnType<typeof wire>) => {
  for (const s of posts(w)) {
    const state = JSON.stringify(s.body.state ?? null)
    expect([state.includes('"text"'), state.includes('"cwd"'), state.includes('"id"'), state.includes(CMD)]).toEqual([false, false, false, false])
  }
}

test('permit: an allow from the app allows this one call and nothing else', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : ASK4) })
  await ready($, w)
  const r = await permReq($)
  expect(r).toEqual({ decision: { behavior: 'allow' } })
  expect(gets(w).length).toBe(1)
  expect(gets(w)[0]!.path).toBe(SOCK)
  expect(gets(w)[0]!.init).toMatchObject({ method: 'GET', timeoutMs: 30000 })
  await w.clock.settle()
  const ask = permissionAsks(w).find(a => a.id !== undefined)
  expect(ask).toEqual({ kind: 'permission', tool: 'Bash', text: CMD, cwd: '/work/proj/sub', id: ask.id })
  expect(/^[0-9a-f]{16}$/.test(ask.id)).toBe(true)
  expect(gets(w)[0]!.init.url).toBe(`http://localhost/v1/answer/${ask.id}`)
  // answered: the main thread is busy and its ask is gone, with no event of the tool's needed for that
  const last = posts(w).pop()!.body.state
  expect([word(last.main), last.ask]).toEqual(['busy', null])
  // nothing of the request is kept in $.state
  expect([JSON.stringify(w.saved).includes(CMD), /[0-9a-f]{16}/.test(JSON.stringify(w.saved))]).toEqual([false, false])
})

test('permit: a deny from the app denies with the fixed message and no interrupt, and the main thread is busy after it', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? DENY : ASK4) })
  await ready($, w)
  const r = await permReq($)
  expect(r).toEqual({ decision: { behavior: 'deny', message: 'Denied from the phone. Do not do this another way; if it is needed, say so.' } })
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
  const last = posts(w).pop()!.body.state
  expect([word(last.main), last.ask]).toEqual(['busy', null])
})

test('permit: a Write request is shown as its whole input and allowed the same way', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : ASK4) })
  await ready($, w)
  const input = { file_path: '/work/proj/a.txt', content: 'one\ntwo\n' }
  expect(await permReq($, { tool_name: 'Write', tool_input: input })).toEqual({ decision: { behavior: 'allow' } })
  await w.clock.settle()
  expect(permissionAsks(w).find(a => a.id !== undefined)).toMatchObject({ tool: 'Write', text: JSON.stringify(input, null, 1), cwd: '/work/proj/sub' })
})

const EDIT_INPUT = { file_path: '/work/proj/a.txt', old_string: 'beta', new_string: 'gamma', replace_all: false }

test('permit: an Edit request is shown as its whole input and allowed the same way', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : ASK4) })
  await ready($, w)
  expect(await permReq($, { tool_name: 'Edit', tool_input: EDIT_INPUT })).toEqual({ decision: { behavior: 'allow' } })
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
  expect(permissionAsks(w).find(a => a.id !== undefined)).toMatchObject({ tool: 'Edit', text: JSON.stringify(EDIT_INPUT, null, 1), cwd: '/work/proj/sub' })
})

test('permit: an Edit request is denied from the phone with the fixed message', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? DENY : ASK4) })
  await ready($, w)
  expect(await permReq($, { tool_name: 'Edit', tool_input: EDIT_INPUT })).toEqual({ decision: { behavior: 'deny', message: PERMIT_DENY_MESSAGE } })
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
})

test('permit: an Edit\'s wait is not ended by a PostToolUse of another Edit or of another tool with the same input', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
  await ready($, w)
  const p = permReq($, { tool_name: 'Edit', tool_input: EDIT_INPUT })
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  await tool($, { tool_name: 'Edit', tool_input: { ...EDIT_INPUT, replace_all: true } })
  await tool($, { tool_name: 'Edit', tool_input: { ...EDIT_INPUT, new_string: 'gamma ' } })
  await tool($, { tool_name: 'Write', tool_input: EDIT_INPUT })
  await toolFail($, { tool_name: 'Edit', tool_input: { file_path: EDIT_INPUT.file_path } })
  await tool($, { tool_name: 'Edit', tool_input: EDIT_INPUT, agent_id: 'a1' })
  await w.clock.settle()
  h.release(DENY)
  expect(await p).toEqual({ decision: { behavior: 'deny', message: PERMIT_DENY_MESSAGE } })
  await w.clock.settle()
})

for (const [name, stopIt] of [
  ['having run: a Yes at the terminal (PostToolUse of the same Edit)', ($: any) => tool($, { tool_name: 'Edit', tool_input: { ...EDIT_INPUT } })],
  ['having failed (PostToolUseFailure of the same Edit)', ($: any) => toolFail($, { tool_name: 'Edit', tool_input: { ...EDIT_INPUT } })],
] as [string, ($: any) => Promise<unknown>][])
  test(`permit: an Edit ${name} ends the wait, and an allow that arrives after it is not used`, async ($, on) => {
    const h = holder()
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
    await ready($, w)
    const p = permReq($, { tool_name: 'Edit', tool_input: EDIT_INPUT })
    await w.clock.settle()
    expect(gets(w).length).toBe(1)
    await stopIt($)
    await w.clock.settle()
    h.release(ALLOW)
    expect(await p).toEqual({})
    await w.clock.settle()
  })

test('permit: after a {} that held 25 s the next GET follows; an allow ends the loop', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
  await ready($, w)
  const p = permReq($)
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  await w.clock.advance(25_000)
  h.release(replyOf('{}'))
  await w.clock.settle()
  expect(gets(w).length).toBe(2)
  expect(gets(w)[1]!.init.url).toBe(gets(w)[0]!.init.url)
  h.release(ALLOW)
  expect(await p).toEqual({ decision: { behavior: 'allow' } })
  expect(gets(w).length).toBe(2)
  await w.clock.settle()
})

test('permit: while every heartbeat send fails, a wait that began goes on: the text, the folder and the id stay on the sends, the next GET follows a {} and a later allow is taken', async ($, on) => {
  const h = holder()
  let said: unknown = ASK4
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : said) })
  await ready($, w)
  const p = permReq($)
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  const whole = permissionAsks(w).pop()
  expect(whole).toEqual({ kind: 'permission', tool: 'Bash', text: CMD, cwd: '/work/proj/sub', id: whole.id })
  said = replyOf('{}', 500)
  const before = posts(w).length
  await w.clock.advance(25_000)
  await w.clock.settle()
  expect(posts(w).length).toBeGreaterThan(before + 1)
  for (const s of posts(w).slice(before)) expect(s.body.state.ask).toEqual(whole)
  h.release(replyOf('{}'))
  await w.clock.settle()
  expect(gets(w).length).toBe(2)
  h.release(ALLOW)
  expect(await p).toEqual({ decision: { behavior: 'allow' } })
  await w.clock.settle()
})

test('permit: the same command asked again is another request with another id', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? replyOf('{"gone":true}') : ASK4) })
  await ready($, w)
  await permReq($)
  await permReq($)
  const urls = gets(w).map(g => g.init.url)
  expect(urls.length).toBe(2)
  expect(urls[0]).not.toBe(urls[1])
  await w.clock.settle()
})

for (const [name, reply] of [
  ['an app that says nothing of asks', ok],
  ['an app that says asks 2', ASKS_REPLY],
  ['an app that says asks 3', ASK3],
] as [string, unknown][])
  test(`permit: ${name} gets the tool's name only and is never asked for an answer`, async ($, on) => {
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : reply) })
    await ready($, w)
    expect(await permReq($)).toEqual({})
    await w.clock.settle()
    await w.clock.advance(10_000)
    await w.clock.settle()
    expect(gets(w).length).toBe(0)
    expect(permissionAsks(w).length).toBeGreaterThan(0)
    for (const a of permissionAsks(w)) expect(a).toEqual(BARE)
    noPermitSent(w)
  })

test('permit: with an app at level 3 beside one at level 4, only the second gets the text and only it is asked', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const SOCK4 = '/home/t/Library/Containers/com.a.b/Data/m.sock'
  // the level 3 app was never given the id: asked, it would say gone, which ends a wait
  const w = wire(on, {
    home: CLI,
    fetch: e => (e.init?.socketPath === SOCK4 ? (isGet(e) ? ALLOW : ASK4) : isGet(e) ? replyOf('{"gone":true}') : ASK3),
  })
  await ready($, w)
  expect(await permReq($)).toEqual({ decision: { behavior: 'allow' } })
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  expect(gets(w)[0]!.path).toBe(SOCK4)
  const to = (path: string) => posts(w).filter(s => s.path === path && s.body.state?.ask?.kind === 'permission').map(s => s.body.state.ask)
  expect(to(SOCK).length).toBeGreaterThan(0)
  for (const a of to(SOCK)) expect(a).toEqual(BARE)
  expect(to(SOCK4).some(a => a.text === CMD && a.cwd === '/work/proj/sub' && typeof a.id === 'string')).toBe(true)
})

test('permit: with two apps at level 4, one saying gone at once and one allowing later, the allow is used', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const SOCK4 = '/home/t/Library/Containers/com.a.b/Data/m.sock'
  const h = holder()
  const w = wire(on, {
    home: CLI,
    fetch: e => (e.init?.socketPath === SOCK4 ? (isGet(e) ? h.hook() : ASK4) : isGet(e) ? replyOf('{"gone":true}') : ASK4),
  })
  await ready($, w)
  const p = permReq($)
  await w.clock.settle()
  h.release(ALLOW)
  expect(await p).toEqual({ decision: { behavior: 'allow' } })
  expect(gets(w).length).toBe(2)
  await w.clock.settle()
})

for (const [name, reply] of [
  ['gone', replyOf('{"gone":true}')],
  ['a non-200', replyOf('{"allow":true}', 503)],
  ['a reply that does not parse', replyOf('nope')],
  ['an allow that is not a boolean', replyOf('{"allow":1}')],
  ['an allow with another key', replyOf('{"allow":true,"x":1}')],
  ['a pick (a question\'s answer)', pickReply([[0]])],
  ['a {} that came back at once', replyOf('{}')],
] as [string, unknown][]) {
  test(`permit: ${name} ends the wait with what the hooks beneath returned, and the text and id leave the ask together`, async ($, on) => {
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? reply : ASK4) })
    await ready($, w)
    expect(await permReq($)).toEqual({})
    expect(gets(w).length).toBe(1)
    await w.clock.settle()
    expect(permissionAsks(w).pop()).toEqual(BARE)
    await w.clock.advance(10_000)
    await w.clock.settle()
    expect(permissionAsks(w).pop()).toEqual(BARE)
    expect(gets(w).length).toBe(1)
  })
}

test('permit: a refused fetch ends the wait and never allows', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? Promise.reject(new Error('connect ECONNREFUSED')) : ASK4) })
  await ready($, w)
  expect(await permReq($)).toEqual({})
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
  expect(permissionAsks(w).pop()).toEqual(BARE)
})

test('permit: an allow for a question is not an answer to it, and a question is still answered by its pick at level 4', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : ASK4) })
  await ready($, w)
  expect(await twoPerm($)).toEqual({})
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
})
test('permit: a question is answered by its pick by an app at level 4', async ($, on) => {
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? pickReply([[0], [1]]) : ASK4) })
  await ready($, w)
  const r: any = await twoPerm($)
  expect(r.decision.updatedInput.answers).toEqual({ 'Which letter?': 'A', 'Which colours?': 'Green' })
  await w.clock.settle()
})

const SAME = { tool_name: 'Bash', tool_input: { command: CMD } }
for (const [name, stopIt] of [
  ['its tool having run: a Yes at the terminal (PostToolUse of the same tool and input)', ($: any) => tool($, SAME)],
  ['its tool having failed (PostToolUseFailure of the same tool and input)', ($: any) => toolFail($, SAME)],
  ['the turn ending (a No or an Escape at the terminal)', ($: any) => turn($)],
  ['the session ending', ($: any) => $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })],
  ['the session clearing', ($: any) => $.session.end({ reason: 'clear', sessionId: 'sess-1' })],
  ['a new request of the main thread that is not answerable', ($: any) => perm($, { tool_name: 'Read', tool_input: { file_path: '/x' } })],
  ['a new question of the main thread', ($: any) => twoPerm($)],
] as [string, ($: any) => Promise<unknown>][]) {
  test(`permit: ${name} ends the wait, and an allow that arrives after it is not used`, async ($, on) => {
    const h = holder()
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
    await ready($, w)
    const p = permReq($)
    await w.clock.settle()
    expect(gets(w).length).toBe(1)
    const second = stopIt($)
    await w.clock.settle()
    h.release(ALLOW)
    expect(await p).toEqual({})
    h.release(replyOf('{"gone":true}'))
    await second
    await w.clock.settle()
  })
}

test('permit: a new permit of the main thread ends the wait for the first; a late allow answers only the second', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
  await ready($, w)
  const first = permReq($)
  await w.clock.settle()
  const second = permReq($, { tool_input: { command: 'rm -rf build' } })
  await w.clock.settle()
  expect(gets(w).length).toBe(2)
  expect(gets(w)[0]!.init.url).not.toBe(gets(w)[1]!.init.url)
  h.release(ALLOW)
  expect(await first).toEqual({})
  expect(await second).toEqual({ decision: { behavior: 'allow' } })
  await w.clock.settle()
})

test('permit: a PostToolUse of another input, of another tool or of a subagent does not end the wait', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
  await ready($, w)
  const p = permReq($)
  await w.clock.settle()
  await tool($, { tool_name: 'Bash', tool_input: { command: `${CMD} ` } })
  await tool($, { tool_name: 'Bash', tool_input: { command: CMD, timeout: 1 } })
  await tool($, { tool_name: 'Write', tool_input: { command: CMD } })
  await tool($, { tool_name: 'AskUserQuestion', tool_input: TWO })
  await toolFail($, { tool_name: 'Bash', tool_input: {} })
  await tool($, { ...SAME, agent_id: 'a1' })
  await turn($, { agentId: 'a1' })
  await w.clock.settle()
  h.release(DENY)
  expect(await p).toEqual({ decision: { behavior: 'deny', message: PERMIT_DENY_MESSAGE } })
  await w.clock.settle()
})

for (const [name, extra] of [
  ['a subagent\'s request', { agent_id: 'a1' }],
  ['a tool off the list (Read)', { tool_name: 'Read', tool_input: { file_path: '/x' } }],
  ['a tool off the list (NotebookEdit)', { tool_name: 'NotebookEdit', tool_input: { notebook_path: '/x.ipynb', new_source: 'b' } }],
  ['ExitPlanMode', { tool_name: 'ExitPlanMode', tool_input: { plan: 'do it' } }],
  ['EnterPlanMode', { tool_name: 'EnterPlanMode', tool_input: {} }],
  ['an empty input', { tool_input: {} }],
  ['an input that is not an object', { tool_input: 'ls' }],
  ['a text over 2,000 units', { tool_input: { command: 'a'.repeat(2001) } }],
  ['a text with a right-to-left override', { tool_input: { command: 'echo ‮' } }],
  ['a text with a control character', { tool_input: { command: 'echo \u001b[31m' } }],
  ['a text with a no-break space', { tool_input: { command: 'rm -rf a\u00a0b' } }],
  ['a folder with a narrow no-break space', { cwd: '/work/Screenshot at 4.19.03\u202fAM' }],
  ['a text with a Hangul filler', { tool_input: { command: 'rm -rf old\u3164build' } }],
  ['a folder with a Braille pattern blank', { cwd: '/work/web\u2800site' }],
  ['a text with an object replacement character', { tool_input: { command: 'rm -rf old\ufffcbuild' } }],
  ['a folder with a variation selector', { cwd: '/work/web\ufe0fsite' }],
  ['a text with an emoji that carries a variation selector', { tool_input: { command: 'git commit -m "\u26a0\ufe0f fix"' } }],
  ['no folder', { cwd: undefined }],
  ['a folder over 300 units', { cwd: '/'.repeat(301) }],
] as [string, object][])
  test(`permit: ${name} is not answerable: no text, no id, no wait`, async ($, on) => {
    const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : ASK4) })
    await ready($, w)
    expect(await permReq($, extra)).toEqual({})
    await w.clock.settle()
    await w.clock.advance(10_000)
    await w.clock.settle()
    expect(gets(w).length).toBe(0)
    noPermitSent(w)
    // the request is still sent, by its tool's name
    const sent = posts(w).some(s => s.body.state?.ask?.kind === 'permission' || Object.values(s.body.state?.agent_asks ?? {}).some((a: any) => a.kind === 'permission'))
    expect(sent).toBe(true)
  })

for (const entry of ['claude-desktop', 'sdk-cli'])
  test(`permit: not answerable on a session whose entry point is ${entry}`, async ($, on) => {
    const w = wire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: entry }, fetch: e => (isGet(e) ? ALLOW : ASK4) })
    await ready($, w)
    expect(await permReq($)).toEqual({})
    await w.clock.settle()
    expect(gets(w).length).toBe(0)
    noPermitSent(w)
  })

for (const [version, answerable] of [['2.1.336', false], ['2.1.337', true]] as [string, boolean][])
  test(`permit: on Claude Code ${version} a request is ${answerable ? 'answerable' : 'not answerable: no text, no id, no wait'}`, async ($, on) => {
    const w = wire(on, { home: CLI, version, fetch: e => (isGet(e) ? ALLOW : ASK4) })
    await ready($, w)
    expect(await permReq($)).toEqual(answerable ? { decision: { behavior: 'allow' } } : {})
    await w.clock.settle()
    expect(gets(w).length).toBe(answerable ? 1 : 0)
    if (!answerable) noPermitSent(w)
  })

test('permit: a decision of the hooks beneath stands: no wait, and the text and id leave the ask', async ($, on) => {
  const beneath = { decision: { behavior: 'deny', message: 'a guard said no' } }
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : ASK4), permission: () => beneath })
  await ready($, w)
  expect(await permReq($)).toEqual(beneath)
  await w.clock.settle()
  expect(gets(w).length).toBe(0)
  expect(permissionAsks(w).pop()).toEqual(BARE)
})

test('permit: an app that first says asks 4 while the request waits on the hooks beneath gets it again at once, whole', async ($, on) => {
  const beneath = holder()
  let said: unknown = ASK3
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? ALLOW : said), permission: () => beneath.hook() })
  await ready($, w)
  said = ASK4
  const p = permReq($)
  await w.clock.settle()
  const sent = permissionAsks(w)
  expect(sent.length).toBeGreaterThan(1)
  expect(sent[0]).toEqual(BARE)
  expect(sent[sent.length - 1]).toMatchObject({ text: CMD, cwd: '/work/proj/sub' })
  expect(gets(w).length).toBe(0)
  beneath.release({})
  expect(await p).toEqual({ decision: { behavior: 'allow' } })
  expect(gets(w).length).toBe(1)
  await w.clock.settle()
})

test('permit: an app that stops saying asks 4 while the wait goes on is no longer asked', async ($, on) => {
  const h = holder()
  let said: unknown = ASK4
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : said) })
  await ready($, w)
  const p = permReq($)
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
  // the switch goes off in the app: its next reply says asks 3, and the update after that carries the tool's name only
  said = ASK3
  await w.clock.advance(10_000)
  await w.clock.settle()
  // the mod learns of it one send late: the heartbeat that got the reply still carried the permit
  await w.clock.advance(10_000)
  await w.clock.settle()
  expect(permissionAsks(w).pop()).toEqual(BARE)
  // the app answers the held GET gone, as it does for an id withdrawn; a late allow would not be used either
  h.release(replyOf('{"gone":true}'))
  expect(await p).toEqual({})
  await w.clock.settle()
  expect(gets(w).length).toBe(1)
})

// ================================================================ the step and the prompt's progress
// The step rule and the name, file-name and first-program rules. The pure
// functions by plain calls; the hooks through the kit, with an app that says {"steps":1}. A session.append row is raised by
// `$.session.append`, a time between two rows by `tick` (the mocked clock, then a send, which tells the hook the clock).

const STEPS_REPLY = { value: { status: 200, ok: true, text: '{"steps":1}' } }

// ---------------------------------------------------------------- pure: stepLabel (the name, file-name and first-program rules)

// Fourteen lines with the word the first-program rule gives (null: no word)
const RULE_W_LINES: [string, string | null][] = [
  ['cd "/x/some folder/other stuff" && ls', null],
  ["PASS='correct horse battery' ./deploy", null],
  ["PGPASSWORD='my secret pass' psql -h db", null],
  ['AUTH="Bearer s3cr3t-tok3n x" curl -H "$AUTH" https://x', null],
  ['X=$(cat keyfile | head -1) prog', null],
  ['TOKEN=abc123 curl https://x', 'curl'],
  ['sudo -u alice prog', null],
  ['command -v xcodebuild', null],
  ['env -i PATH=/bin prog', null],
  ['nice -n 10 prog', null],
  ['cd /tmp/x && xcodebuild -project a.xcodeproj', 'xcodebuild'],
  ['set -o pipefail; scripts/test.sh /tmp/s', 'test.sh'],
  ['cd my dir && ls', null],
  ['./scripts/deploy.sh --fast', 'deploy.sh'],
]
RULE_W_LINES.forEach(([line, want], i) => {
  test(`stepLabel: first-program rule, line ${i + 1} gives ${want === null ? 'no word' : want}`, () => {
    expect(stepLabel('Bash', { command: line })).toEqual({ tool: 'Bash', detail: want ?? '' })
  })
})

test('stepLabel: first-program rule, the words a command may start with, and what ends the rule at once', () => {
  const w = (command: string) => stepLabel('Bash', { command }).detail
  expect(w('ls -la')).toBe('ls')
  expect(w('/usr/bin/git status')).toBe('git')
  expect(w('npm test;')).toBe('npm')
  expect(w('cd /a/b; make')).toBe('make')
  expect(w('time nohup caffeinate make')).toBe('make')
  // eight skips are allowed; the ninth word is taken as the program, and an assignment is no program
  expect(w('A=1 B=2 C=3 D=4 E=5 F=6 G=7 H=8 prog')).toBe('prog')
  expect(w('A=1 B=2 C=3 D=4 E=5 F=6 G=7 H=8 I=9 prog')).toBe('')
  // a heredoc: only the first line, and its first word
  expect(w("python3 - <<'EOF'\nimport os\nEOF")).toBe('python3')
  expect(w('\nrm -rf x')).toBe('')
  // a quoted program, a backquote, a backslash, a substitution, a brace: no word
  for (const bad of ['"rm" -rf x', "'ls' x", '`ls` x', 'l\\s x', '$(echo ls) x', '${SHELL} x', '(cd x; ls)', '{ ls; }'])
    expect([bad, w(bad)]).toEqual([bad, ''])
  // a keyword, an option, a word of the wrong class or over 32 units
  for (const bad of ['for x in y', 'if true', 'export A=1', '-x', 'ls‮ x', `${'a'.repeat(33)} x`, '', '   '])
    expect([bad, w(bad)]).toEqual([bad, ''])
  expect(w(`${'a'.repeat(32)} x`)).toBe('a'.repeat(32))
  // only 512 units of the first line are read
  expect(w(`${' '.repeat(600)}ls`)).toBe('')
  // a secret in an assignment never reaches the label, quoted or not
  expect(JSON.stringify(stepLabel('Bash', { command: "TOKEN=abc123secret curl -H 'x' https://x" }))).toBe('{"tool":"Bash","detail":"curl"}')
  expect(JSON.stringify(stepLabel('Bash', { command: "TOKEN='abc 123secret' curl" }))).not.toContain('secret')
})

test('stepLabel: the first-program rule gives no word once a word it examines or skips holds a unit outside U+0021 to U+007E', () => {
  const w = (command: string) => stepLabel('Bash', { command }).detail
  // a no-break space is no split: the shell would not split there either, so no guess at what the word is
  expect(w('ls\u00A0-la')).toBe('')
  expect(w('A=1\u00A0-x prog')).toBe('')
  expect(w('cat\u00A0/home/u/notes.txt')).toBe('')
  expect(w('cd /a\u00A0b && prog')).toBe('')
  // any other non-ASCII space, a control character and DEL, in a word examined or skipped
  for (const code of [0x2003, 0x3000, 0x2028, 0x85, 0x1c, 0x1f, 0x7f, 0x00, 0xfeff]) {
    const bad = String.fromCharCode(code)
    for (const line of [`ls${bad}-la`, `A=1${bad}x prog`, `cd /a${bad}b && prog`, `set -e${bad}x; prog`, `sudo${bad}x prog`, `${bad}prog`])
      expect([line, w(line)]).toEqual([line, ''])
  }
  // the terminator of a "set ..." is examined too
  expect(w('set -e a\u00A0; prog')).toBe('')
  // a word beyond the program is not examined, so a no-break space there changes nothing
  expect(w('ls -la\u00A0x')).toBe('ls')
  // the same lines with an ASCII space still give their word
  expect(w('ls -la')).toBe('ls')
  expect(w('A=1 -x prog')).toBe('')
  expect(w('cd /a/b && prog')).toBe('prog')
})

test('stepLabel: the first-program rule takes no word from a word that holds an operator or an address', () => {
  const w = (command: string) => stepLabel('Bash', { command }).detail
  for (const bad of ['cat</home/u/notes.txt', 'prog>/dev/null', 'a|/usr/local/bin/other', 'true&&/x/y/deploy-client.sh', 'https://host.example/a/tok123'])
    expect([bad, w(bad)]).toEqual([bad, ''])
  expect(w('./scripts/build.sh')).toBe('build.sh')
  expect(w('~/bin/tool')).toBe('tool')
  expect(w('/usr/local/bin/xcodebuild')).toBe('xcodebuild')
  expect(w('echo hi>/tmp/secret-name.txt')).toBe('echo')
  // a closing ";" is dropped before the word is examined
  expect(w('ls;')).toBe('ls')
})

test('stepLabel: first-program rule, the 512-unit cut through a surrogate pair leaves a lone half, which gives no word', () => {
  const w = (command: string) => stepLabel('Bash', { command }).detail
  // 511 units, then a pair whose first half is unit 512: the cut leaves that half alone as the end of the program word
  expect(w(`${'a'.repeat(511)}\u{1F600} x`)).toBe('')
  // a pair whose first half is unit 512 inside a skipped assignment: no word either
  expect(w(`A=${'b'.repeat(509)}\u{1F600} prog`)).toBe('')
  // a pair wholly inside the 512 units, beyond the program word, changes nothing
  expect(w(`ls ${'\u{1F600}'.repeat(10)}`)).toBe('ls')
})

test('stepLabel: a file tool gives the name without its folder (the file-name rule), cut to 40 units, a refused character leaves it out', () => {
  expect(stepLabel('Read', { file_path: '/Users/x/secret dir/notes.md' })).toEqual({ tool: 'Read', detail: 'notes.md' })
  expect(stepLabel('Edit', { file_path: 'a.ts' })).toEqual({ tool: 'Edit', detail: 'a.ts' })
  expect(stepLabel('Write', { file_path: '/p/' })).toEqual({ tool: 'Write', detail: '' })
  expect(stepLabel('NotebookEdit', { notebook_path: '/p/n.ipynb', file_path: '/p/other' })).toEqual({ tool: 'NotebookEdit', detail: 'n.ipynb' })
  expect(stepLabel('Read', { notebook_path: '/p/n.ipynb' })).toEqual({ tool: 'Read', detail: '' })
  expect(stepLabel('Read', { file_path: `/p/${'f'.repeat(41)}` }).detail).toBe('f'.repeat(40))
  // the 40th and 41st units are one pair: the cut leaves a lone half, which the class turns away
  expect(stepLabel('Read', { file_path: `/p/${'f'.repeat(39)}\u{1F600}x` }).detail).toBe('')
  expect(stepLabel('Read', { file_path: `/p/${'f'.repeat(38)}\u{1F600}x` }).detail).toBe(`${'f'.repeat(38)}\u{1F600}`)
  for (const bad of ['a‮b', 'a\nb', 'a\tb', 'a​b', 'a b', 'a\u0000b']) expect([bad, stepLabel('Read', { file_path: `/p/${bad}` }).detail]).toEqual([bad, ''])
  // the folder may hold what the name may not, it is never looked at
  expect(stepLabel('Read', { file_path: '/p‮/ok.txt' }).detail).toBe('ok.txt')
})

test('stepLabel: Agent, Skill, an MCP tool and any other tool (the name rule)', () => {
  expect(stepLabel('Agent', { subagent_type: 'builder', prompt: 'do the secret thing' })).toEqual({ tool: 'Agent', detail: 'builder' })
  expect(stepLabel('Agent', { subagent_type: 'has space' })).toEqual({ tool: 'Agent', detail: '' })
  expect(stepLabel('Agent', { subagent_type: 'x'.repeat(33) })).toEqual({ tool: 'Agent', detail: '' })
  expect(stepLabel('Skill', { skill: 'dataviz', args: 'secret' })).toEqual({ tool: 'Skill', detail: 'dataviz' })
  expect(stepLabel('mcp__claude-in-chrome__list_connected_browsers', {})).toEqual({ tool: 'list_connected_browsers', detail: 'claude-in-chrome' })
  expect(stepLabel('mcp__srv__a__b', {})).toEqual({ tool: 'a__b', detail: 'srv' })
  expect(stepLabel('mcp__bad server__t', {})).toEqual({ tool: 't', detail: '' })
  expect(stepLabel('mcp__srv__bad tool', {})).toEqual({ tool: 'tool', detail: 'srv' })
  expect(stepLabel('WebFetch', { url: 'https://secret.example/x', prompt: 'secret' })).toEqual({ tool: 'WebFetch', detail: '' })
  expect(stepLabel('Grep', { pattern: 'secret' })).toEqual({ tool: 'Grep', detail: '' })
  // a tool whose own name is not a name reads "tool"
  for (const bad of ['', 'has space', 'x'.repeat(33), 'a\nb', 'é']) expect([bad, stepLabel(bad, {})]).toEqual([bad, { tool: 'tool', detail: '' }])
})

test('stepLabel: fields of the wrong type, and a 5,000-unit description, give a label and no word', () => {
  expect(stepLabel(7, {})).toEqual({ tool: 'tool', detail: '' })
  expect(stepLabel(undefined, undefined)).toEqual({ tool: 'tool', detail: '' })
  expect(stepLabel('Bash', undefined)).toEqual({ tool: 'Bash', detail: '' })
  expect(stepLabel('Bash', null)).toEqual({ tool: 'Bash', detail: '' })
  expect(stepLabel('Bash', 'ls')).toEqual({ tool: 'Bash', detail: '' })
  expect(stepLabel('Bash', ['ls'])).toEqual({ tool: 'Bash', detail: '' })
  expect(stepLabel('Bash', { command: 7 })).toEqual({ tool: 'Bash', detail: '' })
  expect(stepLabel('Bash', { command: ['ls'] })).toEqual({ tool: 'Bash', detail: '' })
  expect(stepLabel('Read', { file_path: 7 })).toEqual({ tool: 'Read', detail: '' })
  expect(stepLabel('Agent', { subagent_type: {} })).toEqual({ tool: 'Agent', detail: '' })
  expect(stepLabel('Skill', { skill: ['x'] })).toEqual({ tool: 'Skill', detail: '' })
  // a description is never read: the label is the program's name alone
  expect(stepLabel('Bash', { command: 'make', description: 'x'.repeat(5000) })).toEqual({ tool: 'Bash', detail: 'make' })
  expect(stepLabel('Bash', { description: 'x'.repeat(5000) })).toEqual({ tool: 'Bash', detail: '' })
})

// ---------------------------------------------------------------- pure: percentOf

test('percentOf: a line that leads with a whole percentage and holds a count, after Markdown marks', () => {
  expect(percentOf('40% - 2/5')).toBe(40)
  expect(percentOf('**40%** — step 2 of 5')).toBe(40)
  expect(percentOf('- 40 % (3/7 steps)')).toBe(40)
  expect(percentOf('> * # 55% - 11/20')).toBe(55)
  expect(percentOf('`10% - 1/8 steps`')).toBe(10)
  expect(percentOf('1,200 of 2,000')).toBe(null)
  expect(percentOf('Some words\n60% - 3 of 5\nmore words')).toBe(60)
})

test('percentOf: the count is needed, 0 and 100 are read, 101 and "90% sure" are turned away', () => {
  expect(percentOf('40%')).toBe(null)
  expect(percentOf('90% sure')).toBe(null)
  expect(percentOf('90% sure it is 3/5 or so')).toBe(90)
  expect(percentOf('0% - 0/5')).toBe(0)
  expect(percentOf('100% - 5/5')).toBe(100)
  expect(percentOf('101% - 5/5')).toBe(null)
  expect(percentOf('1000% - 5/5')).toBe(null)
  expect(percentOf('the plan is 40% - 2/5')).toBe(null)
  expect(percentOf('')).toBe(null)
})

test('percentOf: the last such line wins, and only 200 lines of at most 16,000 units are looked at', () => {
  expect(percentOf('20% - 1/5\n40% - 2/5\nthen 80% - 4/5')).toBe(40)
  expect(percentOf('20% - 1/5\nnot a line\n60% - 3/5\n70%')).toBe(60)
  const filler = (n: number) => Array.from({ length: n }, () => 'x').join('\n')
  // the 200th line is read, the 201st is not
  expect(percentOf(`${filler(199)}\n30% - 3/10`)).toBe(30)
  expect(percentOf(`${filler(200)}\n30% - 3/10`)).toBe(null)
  expect(percentOf(`10% - 1/10\n${filler(199)}\n30% - 3/10`)).toBe(10)
  // units: a line that starts past the 16,000th is not read
  expect(percentOf(`${'y'.repeat(15_990)}\n30% - 3/10`)).toBe(30)
  expect(percentOf(`${'y'.repeat(16_000)}\n30% - 3/10`)).toBe(null)
})

test('percentOf: a line that leads with "Progress" and holds a count gives its first percentage', () => {
  expect(percentOf('Progress: 3/8 tasks (38%).')).toBe(38)
  expect(percentOf('**Progress: 3/8 tasks (38%).** The suite has finished 58 of 62 entries (94%).')).toBe(38)
  expect(percentOf('**Progress: about 50%, 4 of 8 steps (reasoned, not measured).**')).toBe(50)
  expect(percentOf('**Progress:** task 3 of 5 (the gate), about 60% overall (reasoned).')).toBe(60)
  expect(percentOf('Progress is 50% (2 of 4 tasks).')).toBe(50)
  expect(percentOf('progress: 0/4 tasks (0%)')).toBe(0)
  expect(percentOf('- Progress: 5/5 steps, 100%')).toBe(100)
  expect(percentOf('Some words\nProgress: 1/1 lookup (100%)\nmore words')).toBe(100)
})

test('percentOf: a "Progress" line needs a count after the word, a whole percentage of 0 to 100, and the word first', () => {
  expect(percentOf('Progress: about 90%.')).toBe(null)
  expect(percentOf('Progress: task 2 is about 99% done.')).toBe(null)
  expect(percentOf('Progress: 3/8 tasks.')).toBe(null)
  expect(percentOf('Progress: 3/8 tasks (101%).')).toBe(null)
  expect(percentOf('Progress: 3/8 tasks (1000%).')).toBe(null)
  expect(percentOf('Progress: 12.5% of 3/8 tasks')).toBe(null)
  expect(percentOf('Progress: 1,000% of 3/8 tasks')).toBe(null)
  expect(percentOf('Still at 10% progress (1 of 7 tasks)')).toBe(null)
  expect(percentOf('The progress is 40% - 2/5')).toBe(null)
  expect(percentOf('Progressive: 3/8 (38%)')).toBe(null)
  expect(percentOf('3/8 Progress: 38%')).toBe(null)
  // a file or a marker named with the word is not the word
  expect(percentOf('- `progress.log` holds 10% steps; 1 of 2 bullets read')).toBe(null)
  expect(percentOf('PROGRESS-BAR: 30%, 633/2,111')).toBe(null)
})

test('percentOf: on a "Progress" line a percentage marked "overall" or "of the request" comes before the first', () => {
  expect(percentOf('Progress: 2 of 3 tasks done; the help paragraph is about 30%, so about 75% overall.')).toBe(75)
  expect(percentOf('Progress: 1 of 12 series runs done (8%), 58% of the request.')).toBe(58)
  expect(percentOf('Progress: 3/8 tasks (38%), 40% Overall')).toBe(40)
  // the first marked one, and the bound is checked on the one chosen
  expect(percentOf('Progress: 1/4 (10%), 20% overall, 30% overall')).toBe(20)
  expect(percentOf('Progress: 1/4 tasks (10%), 150% overall')).toBe(null)
  // with none marked, the first is taken, even where it is a part's
  expect(percentOf('Progress: task 5 is about 40% done, 4 of 6 tasks')).toBe(40)
})

test('percentOf: both forms together, the last line read wins', () => {
  expect(percentOf('20% - 1/5\nProgress: 2/5 tasks (40%)')).toBe(40)
  expect(percentOf('Progress: 2/5 tasks (40%)\n60% - 3/5')).toBe(60)
  expect(percentOf('Progress: 2/5 tasks (40%)\nProgress: about 90%.')).toBe(40)
})

// ---------------------------------------------------------------- pure: progressCallOf

test('progressCallOf: a Bash call whose whole command is echo with a single- or double-quoted line gives the line', () => {
  expect(progressCallOf('Bash', { command: "echo 'Progress: 3/5 steps (60%)'" })).toBe('Progress: 3/5 steps (60%)')
  expect(progressCallOf('Bash', { command: 'echo "Progress: 3/5 steps (60%)"' })).toBe('Progress: 3/5 steps (60%)')
  expect(progressCallOf('Bash', { command: "  echo   'Progress: 1,240/2,111 tests (59%)'  ", description: 'x' })).toBe('Progress: 1,240/2,111 tests (59%)')
  expect(progressCallOf('Bash', { command: "echo ''" })).toBe('')
  expect(percentOf(progressCallOf('Bash', { command: "echo 'Progress: 0/4 tasks (0%)'" }) ?? '')).toBe(0)
})

test('progressCallOf: anything else gives null: another tool, an unquoted, chained, prefixed or flagged echo, a quote, $, backtick or backslash in the line, a newline or other space than space and tab around the words', () => {
  const no = (command: unknown, tool: unknown = 'Bash') => expect(progressCallOf(tool, { command })).toBe(null)
  no("echo 'Progress: 3/5 steps (60%)'", 'Read')
  no("echo 'Progress: 3/5 steps (60%)'", null)
  no('echo Progress: 3/5 steps (60%)')
  no("echo 'Progress: 3/5 steps (60%)'; ls")
  no("echo 'Progress: 3/5 steps (60%)' && ls")
  no("ls && echo 'Progress: 3/5 steps (60%)'")
  no("echo 'Progress: 3/5 steps (60%)' > f")
  no("echo -n 'Progress: 3/5 steps (60%)'")
  no("echo 'Progress: 3/5 steps' '(60%)'")
  no("echo 'a\nb'")
  no("echo 'it''s 3/5 (60%)'")
  no('echo "Progress: $N/5 steps (60%)"')
  no('echo "Progress: `n`/5 steps (60%)"')
  no('echo "it\'s 3/5 (60%)"')
  no("echo 'Progress: 3/5 steps (60%)'\nrm f")
  no('printf "Progress: 3/5 steps (60%)"')
  no("echo 'a\\b 3/5 (60%)'")
  no('echo "a\\b 3/5 (60%)"')
  no("echo 'say \"hi\" 3/5 (60%)'")
  no('echo "say \'hi\' 3/5 (60%)"')
  no("echo\n'Progress: 3/5 steps (60%)'")
  no("echo\u00a0'Progress: 3/5 steps (60%)'")
  no("\necho 'Progress: 3/5 steps (60%)'")
  no("echo 'Progress: 3/5 steps (60%)'\n")
  expect(progressCallOf('Bash', { command: "\techo\t'Progress: 3/5 steps (60%)' " })).toBe('Progress: 3/5 steps (60%)')
  no(7)
  expect(progressCallOf('Bash', null)).toBe(null)
  expect(progressCallOf('Bash', 'echo \'x\'')).toBe(null)
  no(`echo '${'p'.repeat(PROGRESS_CALL_MAX - 6)}'`)
  expect(progressCallOf('Bash', { command: `echo '${'p'.repeat(PROGRESS_CALL_MAX - 7)}'` })).toBe('p'.repeat(PROGRESS_CALL_MAX - 7))
})

// ---------------------------------------------------------------- pure: tasksCallOf

const CALL_TABLE = "**Progress: 2/5 tasks (40%).**\n| # | Task | State | Time left (reasoned) |\n|---|---|---|---|\n| 1 | Read the code | done | — |\n| 2 | Write the reader | in progress ← I am here | 10 min |\n| 3-5 | Tests, docs, merge | next | 30 min |"

test('tasksCallOf: a Bash call whose whole command is echo with a single- or double-quoted text over several lines gives the text, with spaces, tabs, CRs and newlines around it', () => {
  expect(tasksCallOf('Bash', { command: `echo '${CALL_TABLE}'` })).toBe(CALL_TABLE)
  expect(tasksCallOf('Bash', { command: `echo "${CALL_TABLE}"` })).toBe(CALL_TABLE)
  expect(tasksCallOf('Bash', { command: ` \t\r\n echo \t '${CALL_TABLE}' \t\r\n `, description: 'x' })).toBe(CALL_TABLE)
  expect(tasksCallOf('Bash', { command: `\n\necho\t"${CALL_TABLE}"\n` })).toBe(CALL_TABLE)
  expect(tasksCallOf('Bash', { command: "echo 'one line'" })).toBe('one line')
  expect(tasksOf(tasksCallOf('Bash', { command: `echo '${CALL_TABLE}'` })!)).toBe(CALL_TABLE)
})

test('tasksCallOf: anything else gives null: another tool, input or command of another type, an unquoted, chained, piped, prefixed or flagged echo, a quote, $, backtick or backslash inside, two quoted words, a longer command, a command chained across a newline', () => {
  const no = (command: unknown, tool: unknown = 'Bash') => expect(tasksCallOf(tool, { command })).toBe(null)
  const q = `'${CALL_TABLE}'`
  no(`echo ${q}`, 'Read')
  no(`echo ${q}`, null)
  expect(tasksCallOf('Bash', null)).toBe(null)
  expect(tasksCallOf('Bash', `echo ${q}`)).toBe(null)
  expect(tasksCallOf('Bash', [`echo ${q}`])).toBe(null)
  no(7)
  no(null)
  no(`echo ${CALL_TABLE}`)
  no(`ls; echo ${q}`)
  no(`echo ${q} | cat`)
  no(`echo ${q} && ls`)
  no(`echo ${q} > f`)
  no(`x=1 echo ${q}`)
  no(`echo -e ${q}`)
  no(`printf ${q}`)
  no(`echo '${CALL_TABLE.replace('Read the code', "Read the user's code")}'`)
  no(`echo "${CALL_TABLE.replace('Read the code', "Read the user's code")}"`)
  no(`echo '${CALL_TABLE.replace('Read the code', 'Read "the" code')}'`)
  no(`echo '${CALL_TABLE.replace('Read the code', 'Read $HOME')}'`)
  no(`echo "${CALL_TABLE.replace('Read the code', 'Read `tasksOf`')}"`)
  no(`echo '${CALL_TABLE.replace('Read the code', 'Read a\\b')}'`)
  // each refused character in the other quote form too
  no(`echo "${CALL_TABLE.replace('Read the code', 'Read $HOME')}"`)
  no(`echo '${CALL_TABLE.replace('Read the code', 'Read `tasksOf`')}'`)
  no(`echo "${CALL_TABLE.replace('Read the code', 'Read a\\b')}"`)
  no(`echo "${CALL_TABLE.replace('Read the code', 'Read "the" code')}"`)
  no(`echo "${CALL_TABLE}" "more"`)
  no(`echo ${q} 'more'`)
  no(`echo ${q}${q}`)
  no(`ls\necho ${q}`)
  no(`echo ${q}\nls`)
  no(`echo\n${q}`)
  no(`echo\u00a0${q}`)
  // the limit: a command of TASKS_CALL_MAX units that holds a table is read, one unit more is not
  const at = `echo ${q}`
  const full = at + ' '.repeat(TASKS_CALL_MAX - at.length)
  expect(full.length).toBe(TASKS_CALL_MAX)
  expect(tasksCallOf('Bash', { command: full })).toBe(CALL_TABLE)
  expect(tasksOf(tasksCallOf('Bash', { command: full })!)).toBe(CALL_TABLE)
  no(`${full} `)
  expect(TASKS_CALL_MAX).toBe(8000)
})

// ---------------------------------------------------------------- pure: stepOf

type Calls = Map<string, Call>
const mkCalls = (...list: [id: string, loop: string, tool: string, detail: string, atS: number][]): Calls =>
  new Map(list.map(([id, loop, tool, detail, atS], n) => [id, { loop, tool, detail, at: atS * 1000, n }]))
const mkAgents = (...list: [id: string, type: string, atS: number][]) => new Map(list.map(([id, type, atS]) => [id, { type, at: atS * 1000 }]))
const mkSnap = (main: string | null, agents: Record<string, string> = {}): ReturnType<typeof emptySnap> => ({ ...emptySnap(), main, agents })

test('stepOf 1 and 4: main waits at a question or a permission: none; nothing open and nothing busy: none', () => {
  const calls = mkCalls(['c1', '', 'Bash', 'make', 100])
  expect(stepOf(calls, mkAgents(), mkSnap('waiting 100'), 0, true, true)).toBe(null)
  expect(stepOf(calls, mkAgents(['a1', 'builder', 90]), mkSnap('waiting 100', { a1: 'busy 90' }), 0, true, true)).toBe(null)
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('idle 100'), 0, true, true)).toBe(null)
  expect(stepOf(mkCalls(), mkAgents(), mkSnap(null), 0, true, true)).toBe(null)
  // a call is open but main is idle and no agent is busy: none
  expect(stepOf(calls, mkAgents(), mkSnap('idle 100'), 0, true, true)).toBe(null)
})

test('stepOf 2a: main busy with a call open: the call open longest, more the other main calls; an agent\'s call does not count', () => {
  const calls = mkCalls(['c1', '', 'Bash', 'make', 100], ['c2', '', 'Read', 'a.ts', 90], ['c3', '', 'Bash', '', 95], ['c4', 'a1', 'Bash', 'ls', 50])
  const s = stepOf(calls, mkAgents(['a1', 'builder', 40]), mkSnap('busy 80', { a1: 'busy 40' }), 0, true, true)
  expect(s).toEqual({ k: 'tool', tool: 'Read', detail: 'a.ts', more: 2, at: 90 })
  // no word: the key is left out
  expect(stepOf(mkCalls(['c', '', 'Bash', '', 100]), mkAgents(), mkSnap('busy 80'), 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', more: 0, at: 100 })
  // an Agent call beside another call: the other call is the step
  expect(stepOf(mkCalls(['c1', '', 'Agent', 'builder', 90], ['c2', '', 'Bash', 'make', 100]), mkAgents(), mkSnap('busy 80'), 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', detail: 'make', more: 1, at: 100 })
  // a tie in time goes to the call opened first
  expect(stepOf(mkCalls(['c1', '', 'Read', 'x', 100], ['c2', '', 'Bash', 'y', 100]), mkAgents(), mkSnap('busy 80'), 0, true, true)).toMatchObject({ tool: 'Read' })
})

test('stepOf 2b: main busy with an Agent call open waits for its agent: as 3, else the type from that call', () => {
  const agentCall = mkCalls(['w', '', 'Agent', 'builder', 100])
  expect(stepOf(agentCall, mkAgents(), mkSnap('busy 100'), 0, true, true)).toEqual({ k: 'agent', agent: 'builder', more: 0, at: 100 })
  expect(stepOf(mkCalls(['w', '', 'Agent', '', 100]), mkAgents(), mkSnap('busy 100'), 0, true, true)).toEqual({ k: 'agent', agent: 'agent', more: 0, at: 100 })
  // with the agent started and a call open in it: as 3a
  const both = mkCalls(['w', '', 'Agent', 'builder', 100], ['x', 'a1', 'Bash', 'make', 104])
  expect(stepOf(both, mkAgents(['a1', 'builder', 101]), mkSnap('busy 100', { a1: 'busy 101' }), 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', detail: 'make', agent: 'builder', more: 0, at: 104 })
  // with the agent started and no call open: as 3b
  expect(stepOf(agentCall, mkAgents(['a1', 'builder', 101]), mkSnap('busy 100', { a1: 'busy 101' }), 0, true, true)).toEqual({ k: 'agent', agent: 'builder', more: 0, at: 101 })
})

test('stepOf 2c and 2d: in a session with no composer row an agent\'s call comes before thinking; after one, thinking', () => {
  const calls = mkCalls(['x', 'a1', 'Bash', 'sleep', 110])
  const agents = mkAgents(['a1', 'general-purpose', 105])
  const snap = mkSnap('busy 100', { a1: 'busy 105' })
  const viaCall = { k: 'tool', tool: 'Bash', detail: 'sleep', agent: 'general-purpose', more: 0, at: 110 }
  expect(stepOf(calls, agents, snap, 100_000, true, false)).toEqual(viaCall)
  // known or not, the agent's call is the step before a composer row has been seen
  expect(stepOf(calls, agents, snap, 100_000, false, false)).toEqual(viaCall)
  expect(stepOf(calls, agents, snap, 100_000, true, true)).toEqual({ k: 'model', more: 0, at: 100 })
  // no agent's call open: thinking in both, from the later of mainFree and the time main turned busy
  expect(stepOf(mkCalls(), agents, snap, 120_000, true, false)).toEqual({ k: 'model', more: 0, at: 120 })
  expect(stepOf(mkCalls(), agents, snap, 90_000, true, false)).toEqual({ k: 'model', more: 0, at: 100 })
  expect(stepOf(mkCalls(), agents, snap, 120_000, true, true)).toEqual({ k: 'model', more: 0, at: 120 })
  // an agent whose own word is waiting: no step, though main is busy
  expect(stepOf(calls, agents, mkSnap('busy 100', { a1: 'waiting 111' }), 100_000, true, false)).toBe(null)
})

test('stepOf 2d: thinking only when known; its time is the later of mainFree and the time main\'s word turned busy', () => {
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('busy 100'), 0, false, true)).toBe(null)
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('busy 100'), 0, true, true)).toEqual({ k: 'model', more: 0, at: 100 })
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('busy 100'), 250_000, true, true)).toEqual({ k: 'model', more: 0, at: 250 })
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('busy 300'), 250_000, true, true)).toEqual({ k: 'model', more: 0, at: 300 })
  // a turn a delivery starts does not show the earlier turn's time
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('busy 500'), 120_000, true, true)).toEqual({ k: 'model', more: 0, at: 500 })
})

test('stepOf 3a: main idle, agents at work: the call open longest, with its agent\'s type, more the other such calls', () => {
  const agents = mkAgents(['b', 'builder', 100], ['s', 'scout', 200])
  const snap = mkSnap('idle 90', { b: 'busy 100', s: 'busy 200' })
  // a builder's call open four minutes beside a scout's opened a second ago: the builder's, with one more
  const calls = mkCalls(['c1', 'b', 'Bash', 'xcodebuild', 100], ['c2', 's', 'Grep', '', 339])
  expect(stepOf(calls, agents, snap, 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', detail: 'xcodebuild', agent: 'builder', more: 1, at: 100 })
  // three busy agents with one call open give no more
  const three = mkAgents(['a', 'x', 1], ['b', 'y', 2], ['c', 'z', 3])
  expect(stepOf(mkCalls(['c1', 'b', 'Read', 'f.ts', 50]), three, mkSnap('idle 9', { a: 'busy 1', b: 'busy 2', c: 'busy 3' }), 0, true, true)).toEqual({ k: 'tool', tool: 'Read', detail: 'f.ts', agent: 'y', more: 0, at: 50 })
  // an agent whose type is unknown reads "agent"
  expect(stepOf(mkCalls(['c1', 'q', 'Bash', 'ls', 50]), mkAgents(), mkSnap('idle 9', { q: 'busy 1' }), 0, true, true)).toMatchObject({ agent: 'agent' })
  // main never started (null) is not busy either
  expect(stepOf(calls, agents, mkSnap(null, { b: 'busy 100', s: 'busy 200' }), 0, true, true)).toMatchObject({ agent: 'builder' })
})

test('stepOf 3a: no step while an agent waits at a permission, whatever the other agents do; 3b gives the busy agent that started first when none waits', () => {
  const agents = mkAgents(['b', 'builder', 100], ['s', 'scout', 200])
  const calls = mkCalls(['c1', 'b', 'Bash', 'xcodebuild', 100], ['c2', 's', 'Grep', '', 339])
  // builder waits: no step, though scout has a call open
  expect(stepOf(calls, agents, mkSnap('idle 90', { b: 'waiting 300', s: 'busy 200' }), 0, true, true)).toBe(null)
  // both wait: nothing is shown
  expect(stepOf(calls, agents, mkSnap('idle 90', { b: 'waiting 300', s: 'waiting 301' }), 0, true, true)).toBe(null)
  // no call open: the type of the busy agent that started first, more the other busy agents
  expect(stepOf(mkCalls(), agents, mkSnap('idle 90', { b: 'busy 100', s: 'busy 200' }), 0, true, true)).toEqual({ k: 'agent', agent: 'builder', more: 1, at: 100 })
  // one waits, one busy with no call open: no step
  expect(stepOf(mkCalls(), agents, mkSnap('idle 90', { b: 'waiting 100', s: 'busy 200' }), 0, true, true)).toBe(null)
  // an agent the table does not know: its type reads "agent", its time is its word's
  expect(stepOf(mkCalls(), mkAgents(), mkSnap('idle 90', { q: 'busy 777' }), 0, true, true)).toEqual({ k: 'agent', agent: 'agent', more: 0, at: 777 })
})

test('stepOf 2b: main busy with an Agent call open shows no step while an agent it started waits at a permission or a question', () => {
  const calls = mkCalls(['w', '', 'Agent', 'builder', 100], ['c1', 'b', 'Bash', 'xcodebuild', 104])
  const agents = mkAgents(['b', 'builder', 101])
  // the agent waits: no step, not the type from the main Agent call
  expect(stepOf(calls, agents, mkSnap('busy 90', { b: 'waiting 300' }), 0, true, true)).toBe(null)
  // control: no agent in the snapshot yet, the type from the main Agent call
  expect(stepOf(calls, agents, mkSnap('busy 90', {}), 0, true, true)).toEqual({ k: 'agent', agent: 'builder', more: 0, at: 100 })
  // control: the agent busy with its call open, that call
  expect(stepOf(calls, agents, mkSnap('busy 90', { b: 'busy 101' }), 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', detail: 'xcodebuild', agent: 'builder', more: 0, at: 104 })
})

test('stepOf: no step while any agent waits, whatever else works', () => {
  const agents = mkAgents(['b', 'builder', 101], ['s', 'scout', 102])
  const own = mkCalls(['m', '', 'Bash', 'make', 100])
  const sCall = mkCalls(['c', 's', 'Grep', '', 110])
  // main busy with its own call open, one agent waits
  expect(stepOf(own, agents, mkSnap('busy 90', { b: 'waiting 300' }), 0, true, true)).toBe(null)
  // main busy, no call open (thinking), one agent waits
  expect(stepOf(mkCalls(), agents, mkSnap('busy 90', { b: 'waiting 300' }), 0, true, true)).toBe(null)
  // main idle, one agent waits, a second is busy with a call open
  expect(stepOf(sCall, agents, mkSnap('idle 90', { b: 'waiting 300', s: 'busy 102' }), 0, true, true)).toBe(null)
  // main idle, one agent waits, a second is busy with no call open
  expect(stepOf(mkCalls(), agents, mkSnap('idle 90', { b: 'waiting 300', s: 'busy 102' }), 0, true, true)).toBe(null)
  // main busy, no composer row seen, one agent waits, a second is busy with a call open
  expect(stepOf(sCall, agents, mkSnap('busy 90', { b: 'waiting 300', s: 'busy 102' }), 0, true, false)).toBe(null)
  // control: the first case with the agent busy: main's own call is the step
  expect(stepOf(own, agents, mkSnap('busy 90', { b: 'busy 101' }), 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', detail: 'make', more: 0, at: 100 })
})

test('stepOf 3: only the agents the message sends count: a call of an agent the snapshot does not hold, or of a busy agent over two hours old, gives no step', () => {
  const nowS = 100_000
  const calls = mkCalls(['c', 'gone', 'Bash', 'make', 50])
  // main idle, no agent held: no step, and the session is at rest
  const none = mkSnap('idle 90')
  expect(stepOf(calls, mkAgents(), none, 0, true, true, nowS)).toBe(null)
  expect(isAtRest(none, nowS)).toBe(true)
  // an agent busy for over two hours is left out of the message: its call is no step, and isAtRest agrees
  const old = mkSnap('idle 90', { a1: `busy ${nowS - AGENT_BUSY_MAX_AGE_S - 1}` })
  const oldCalls = mkCalls(['c', 'a1', 'Bash', 'make', 50])
  expect(Object.keys(agentsToSend(old.agents, nowS))).toEqual([])
  expect(stepOf(oldCalls, mkAgents(['a1', 'builder', 1]), old, 0, true, true, nowS)).toBe(null)
  expect(isAtRest(old, nowS)).toBe(true)
  // the same agent busy for two hours exactly is still sent, so its call is the step
  const edge = mkSnap('idle 90', { a1: `busy ${nowS - AGENT_BUSY_MAX_AGE_S}` })
  expect(stepOf(oldCalls, mkAgents(['a1', 'builder', 1]), edge, 0, true, true, nowS)).toMatchObject({ k: 'tool', tool: 'Bash', agent: 'builder' })
  expect(isAtRest(edge, nowS)).toBe(false)
  // through progressOf: an agent's call left behind gives no step in the body
  const p = emptyProgress()
  p.calls = mkCalls(['c', 'gone', 'Bash', 'make', 50])
  expect(progressOf(p, none, nowS)).toEqual({ step: null, prompt: null })
  // 2c reads the same agents (that call, as 3a gives it): with main busy and no composer row, a call left behind by an agent
  // the snapshot does not hold, or by a busy agent over two hours old, is not the step; thinking is (2d)
  const busyNone = mkSnap('busy 95')
  expect(stepOf(calls, mkAgents(), busyNone, 0, true, false, nowS)).toEqual({ k: 'model', more: 0, at: 95 })
  const busyOld = mkSnap('busy 95', { a1: `busy ${nowS - AGENT_BUSY_MAX_AGE_S - 1}` })
  expect(stepOf(oldCalls, mkAgents(['a1', 'builder', 1]), busyOld, 0, true, false, nowS)).toEqual({ k: 'model', more: 0, at: 95 })
  // and the agent still sent gives its call by 2c
  const busyEdge = mkSnap('busy 95', { a1: `busy ${nowS - AGENT_BUSY_MAX_AGE_S}` })
  expect(stepOf(oldCalls, mkAgents(['a1', 'builder', 1]), busyEdge, 0, true, false, nowS)).toMatchObject({ k: 'tool', tool: 'Bash', agent: 'builder' })
})

test('stepOf: more stops at 63, and an agent id outside [A-Za-z0-9]{1,64} is looked up by its key', () => {
  const many = mkCalls(...Array.from({ length: 70 }, (_, i): [string, string, string, string, number] => [`c${i}`, '', 'Bash', '', 100 + i]))
  expect(stepOf(many, mkAgents(), mkSnap('busy 90'), 0, true, true)).toMatchObject({ more: 63 })
  const odd = 'lead@team-x'
  expect(stepOf(mkCalls(['c', odd, 'Bash', 'ls', 50]), mkAgents([odd, 'planner', 40]), mkSnap('idle 9', { [agentKey(odd)]: 'busy 40' }), 0, true, true)).toEqual({ k: 'tool', tool: 'Bash', detail: 'ls', agent: 'planner', more: 0, at: 50 })
})

// ---------------------------------------------------------------- pure: the calls' table and the prompt

const nowMs = 1_800_000_000_000
const useRow = (id: string, name: string, input: unknown, agentId?: string) => ({
  door: 'response',
  message: { type: 'assistant', content: [{ type: 'tool_use', id, name, input }] },
  origin: { kind: 'model' },
  ...(agentId !== undefined ? { agentId } : {}),
})
const resultRow = (id: string, agentId?: string) => ({
  door: 'tool-result',
  message: { type: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'x' }] },
  origin: { kind: 'tool', tool: 'Bash' },
  ...(agentId !== undefined ? { agentId } : {}),
})
const promptRow = (kind: string, door = 'prompt', agentId?: string) => ({
  door,
  message: { type: 'user', content: [{ type: 'text', text: 'hi' }] },
  origin: { kind },
  ...(agentId !== undefined ? { agentId } : {}),
})

test('calls: a call opens at its row with the label and no input, and closes by its result row', () => {
  const p = emptyProgress()
  noteRow(p, useRow('t1', 'Bash', { command: 'make -j8 secret-target', description: 'd' }), true, nowMs)
  noteRow(p, useRow('t2', 'Read', { file_path: '/a/b/c.ts' }, 'ag1'), true, nowMs + 1000)
  expect([...p.calls.entries()]).toEqual([
    ['t1', { loop: '', tool: 'Bash', detail: 'make', at: nowMs, n: 1 }],
    ['t2', { loop: 'ag1', tool: 'Read', detail: 'c.ts', at: nowMs + 1000, n: 2 }],
  ])
  expect(JSON.stringify([...p.calls])).not.toContain('secret')
  noteRow(p, resultRow('t1'), true, nowMs + 2000)
  expect([...p.calls.keys()]).toEqual(['t2'])
  // the main thread's last call closed: it is free from that moment
  expect(p.mainFree).toBe(nowMs + 2000)
  noteRow(p, resultRow('t2', 'ag1'), true, nowMs + 3000)
  expect(p.calls.size).toBe(0)
  expect(p.mainFree).toBe(nowMs + 2000)
})

test('calls: closed by the PostToolUse path too, and an id the table does not hold changes nothing', () => {
  const p = emptyProgress()
  noteRow(p, useRow('t1', 'Bash', { command: 'ls' }), true, nowMs)
  noteRow(p, useRow('t2', 'Bash', { command: 'ls' }), true, nowMs)
  closeCall(p, 'zzz', nowMs + 5)
  closeCall(p, undefined, nowMs + 5)
  closeCall(p, 7, nowMs + 5)
  expect(p.calls.size).toBe(2)
  expect(p.mainFree).toBe(0)
  closeCall(p, 't1', nowMs + 10)
  // another main call is still open: the main thread is not free yet
  expect([p.calls.size, p.mainFree]).toEqual([1, 0])
  closeCall(p, 't2', nowMs + 20)
  expect([p.calls.size, p.mainFree]).toEqual([0, nowMs + 20])
})

test('calls: the 65th call drops the oldest; several tool_use blocks of one row all open; a block with no id opens none', () => {
  const p = emptyProgress()
  for (let i = 0; i < STEP_CALLS_MAX; i++) noteRow(p, useRow(`t${i}`, 'Bash', { command: 'ls' }), true, nowMs + i)
  expect(p.calls.size).toBe(64)
  noteRow(p, useRow('t64', 'Bash', { command: 'ls' }), true, nowMs + 64)
  expect(p.calls.size).toBe(64)
  expect(p.calls.has('t0')).toBe(false)
  expect(p.calls.has('t1')).toBe(true)
  expect(p.calls.has('t64')).toBe(true)
  const q = emptyProgress()
  noteRow(
    q,
    {
      door: 'response',
      message: { content: [{ type: 'text', text: 'x' }, { type: 'tool_use', id: 'a', name: 'Read', input: { file_path: 'f' } }, { type: 'tool_use', id: 'b', name: 'Bash', input: {} }, { type: 'tool_use', name: 'Bash', input: {} }, { type: 'tool_use', id: 7, name: 'Bash' }] },
      origin: { kind: 'model' },
    },
    true,
    nowMs,
  )
  expect([...q.calls.keys()]).toEqual(['a', 'b'])
})

test('calls: the nets, a turn\'s end removes its loop\'s calls, a stopped agent its calls and its type, the session\'s end everything', () => {
  const p = emptyProgress()
  noteRow(p, useRow('m1', 'Bash', { command: 'ls' }), true, nowMs)
  noteRow(p, useRow('a1', 'Bash', { command: 'ls' }, 'ag'), true, nowMs)
  noteRow(p, useRow('b1', 'Bash', { command: 'ls' }, 'bg'), true, nowMs)
  noteAgentStart(p, 'ag', 'builder', nowMs)
  noteAgentStart(p, 'bg', 'scout', nowMs)
  removeLoop(p, 'ag', nowMs + 10)
  expect([...p.calls.keys()]).toEqual(['m1', 'b1'])
  expect(p.agents.has('ag')).toBe(true)
  expect(p.mainFree).toBe(0)
  removeLoop(p, '', nowMs + 20)
  expect([...p.calls.keys()]).toEqual(['b1'])
  expect(p.mainFree).toBe(nowMs + 20)
  noteAgentStop(p, 'bg', nowMs + 30)
  expect([p.calls.size, [...p.agents.keys()]]).toEqual([0, ['ag']])
  noteRow(p, useRow('m2', 'Bash', { command: 'ls' }), true, nowMs)
  p.prompt = { at: nowMs, pct: 5, pctAt: nowMs }
  p.composerSeen = true
  clearAll(p)
  expect(p).toEqual({ ...emptyProgress(), serial: p.serial })
})

test('calls: a SubagentStop for an id no table holds changes nothing', () => {
  const p = emptyProgress()
  noteRow(p, useRow('m1', 'Bash', { command: 'ls' }), true, nowMs)
  noteAgentStart(p, 'known', 'builder', nowMs)
  const before = JSON.stringify([[...p.calls], [...p.agents], p.mainFree, p.prompt])
  noteAgentStop(p, 'never-started', nowMs + 5)
  noteAgentStop(p, '', nowMs + 6)
  expect(JSON.stringify([[...p.calls], [...p.agents], p.mainFree, p.prompt])).toBe(before)
})

test('prompt: composer, bridge and sdk start it at the door prompt on main; kinds that are not the user\'s prompt start none', () => {
  for (const kind of ['composer', 'bridge', 'sdk']) {
    const p = emptyProgress()
    noteRow(p, promptRow(kind), false, nowMs)
    expect([kind, p.prompt, p.mainFree]).toEqual([kind, { at: nowMs }, nowMs])
  }
  for (const kind of ['peer', 'task-notification', 'engine', 'model', 'hook', 'coordinator', 'plugin', 'schedule', 'tool', '', 'Composer']) {
    const p = emptyProgress()
    noteRow(p, promptRow(kind), true, nowMs)
    expect([kind, p.prompt]).toEqual([kind, null])
  }
  // no origin at all, or an origin that is no object
  for (const origin of [undefined, null, 'composer', 7]) {
    const p = emptyProgress()
    noteRow(p, { door: 'prompt', origin }, true, nowMs)
    expect(p.prompt).toBe(null)
  }
})

test('prompt: a row of an agent at the door prompt, and a row of kind composer at any other door but command, start none', () => {
  const p = emptyProgress()
  noteRow(p, promptRow('composer', 'prompt', 'ag1'), true, nowMs)
  expect([p.prompt, p.composerSeen]).toEqual([null, false])
  // the door command's composer row starts it (a typed slash command that runs a turn): its own test
  for (const door of ['queue', 'delivery', 'notice', 'attachment', 'response', 'tool-result']) {
    noteRow(p, promptRow('composer', door), true, nowMs)
    expect([door, p.prompt, p.composerSeen]).toEqual([door, null, false])
  }
})

test('prompt: unclassified starts it while no composer row has been seen, and none after one; session.end makes it start again', () => {
  const p = emptyProgress()
  noteRow(p, promptRow('unclassified'), false, nowMs)
  expect(p.prompt).toEqual({ at: nowMs })
  expect(p.composerSeen).toBe(false)
  noteRow(p, promptRow('composer'), false, nowMs + 1000)
  expect([p.prompt, p.composerSeen]).toEqual([{ at: nowMs + 1000 }, true])
  noteRow(p, promptRow('unclassified'), false, nowMs + 2000)
  expect(p.prompt).toEqual({ at: nowMs + 1000 })
  // /clear ends in session.end, which clears everything, the flag too
  clearAll(p)
  expect([p.prompt, p.composerSeen]).toEqual([null, false])
  noteRow(p, promptRow('unclassified'), false, nowMs + 3000)
  expect(p.prompt).toEqual({ at: nowMs + 3000 })
})

test('prompt: while no app asks, nothing of a row\'s message is read, even one that throws when read; the user\'s prompt\'s time is kept', () => {
  const p = emptyProgress()
  const reads: string[] = []
  const throwing = (door: string, origin: unknown, agentId?: string) => ({
    door,
    origin,
    agentId,
    get message(): never {
      reads.push(door)
      throw new Error('message read')
    },
  })
  noteRow(p, throwing('prompt', { kind: 'composer' }), false, nowMs)
  noteRow(p, throwing('response', { kind: 'model' }), false, nowMs)
  noteRow(p, throwing('tool-result', { kind: 'tool' }), false, nowMs)
  noteRow(p, throwing('response', { kind: 'model' }, 'ag'), false, nowMs)
  expect(reads).toEqual([])
  expect([p.prompt, p.composerSeen, p.calls.size, p.known]).toEqual([{ at: nowMs }, true, 0, false])
  // with an app asking the same row is read, and the throw is the hook's to catch
  expect(() => noteRow(p, throwing('response', { kind: 'model' }), true, nowMs)).toThrow('message read')
  expect(reads).toEqual(['response'])
})

test('prompt: when no app asks any more the calls, agents, percentage and known are emptied; the prompt\'s time, the rest and composerSeen stay', () => {
  const p = emptyProgress()
  noteRow(p, promptRow('composer'), true, nowMs)
  noteRow(p, useRow('t1', 'Bash', { command: 'ls' }), true, nowMs)
  noteRow(p, { door: 'response', message: { content: [{ type: 'text', text: '40% - 2/5' }] }, origin: { kind: 'model' } }, true, nowMs + 1000)
  noteAgentStart(p, 'ag', 'builder', nowMs)
  p.restSince = nowMs - 5
  expect([p.prompt, p.known, p.calls.size, p.agents.size]).toEqual([{ at: nowMs, pct: 40, pctAt: nowMs + 1000 }, true, 1, 1])
  clearUnasked(p)
  expect([p.prompt, p.known, p.calls.size, p.agents.size, p.composerSeen, p.restSince]).toEqual([{ at: nowMs }, false, 0, 0, true, nowMs - 5])
})

test('prompt: the stated percentage is read from a main text block while a prompt is kept, the last one wins, an agent\'s text is not read', () => {
  const p = emptyProgress()
  const text = (t: string, agentId?: string) => ({ door: 'response', message: { content: [{ type: 'text', text: t }] }, origin: { kind: 'model' }, ...(agentId ? { agentId } : {}) })
  // no prompt kept: nothing is read for it
  noteRow(p, text('10% - 1/10'), true, nowMs)
  expect(p.prompt).toBe(null)
  noteRow(p, promptRow('composer'), true, nowMs)
  noteRow(p, text('nothing to say'), true, nowMs + 1000)
  expect(p.prompt).toEqual({ at: nowMs })
  noteRow(p, text('20% - 1/5'), true, nowMs + 2000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 20, pctAt: nowMs + 2000 })
  noteRow(p, text('60% - 3/5', 'ag'), true, nowMs + 3000)
  expect(p.prompt?.pct).toBe(20)
  noteRow(p, text('a reply with no such line'), true, nowMs + 4000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 20, pctAt: nowMs + 2000 })
  noteRow(p, text('30% - 3/10'), true, nowMs + 5000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 30, pctAt: nowMs + 5000 })
  // the user's next prompt starts afresh: no percentage
  noteRow(p, promptRow('composer'), true, nowMs + 6000)
  expect(p.prompt).toEqual({ at: nowMs + 6000 })
})

test('prompt: a main Bash echo call states the percentage while a prompt is kept; an agent\'s, a non-echo call, a refused shape or no prompt state none; the newest of call and text wins', () => {
  const p = emptyProgress()
  const echo = (id: string, line: string, agentId?: string) => useRow(id, 'Bash', { command: `echo '${line}'` }, agentId)
  const text = (t: string) => ({ door: 'response', message: { content: [{ type: 'text', text: t }] }, origin: { kind: 'model' } })
  // no prompt kept: nothing is read for it, and the call is still noted for the step
  noteRow(p, echo('e0', 'Progress: 1/10 steps (10%)'), true, nowMs)
  expect([p.prompt, p.calls.has('e0')]).toEqual([null, true])
  noteRow(p, promptRow('composer'), true, nowMs)
  noteRow(p, echo('e1', 'Progress: 2/5 steps (40%)'), true, nowMs + 1000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 40, pctAt: nowMs + 1000 })
  expect(p.calls.get('e1')?.tool).toBe('Bash')
  noteRow(p, echo('e2', 'Progress: 4/5 steps (80%)', 'ag'), true, nowMs + 2000)
  noteRow(p, useRow('e3', 'Bash', { command: 'echo Progress: 4/5 steps (80%)' }), true, nowMs + 3000)
  noteRow(p, useRow('e4', 'Bash', { command: "ls; echo 'Progress: 4/5 steps (80%)'" }), true, nowMs + 4000)
  noteRow(p, useRow('e5', 'Read', { command: "echo 'Progress: 4/5 steps (80%)'" }), true, nowMs + 5000)
  noteRow(p, echo('e6', 'nothing stated'), true, nowMs + 6000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 40, pctAt: nowMs + 1000 })
  noteRow(p, text('Progress: 3/5 steps (60%)'), true, nowMs + 7000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 60, pctAt: nowMs + 7000 })
  noteRow(p, useRow('e7', 'Bash', { command: 'echo "Progress: 4/5 steps (80%)"' }), true, nowMs + 8000)
  expect(p.prompt).toEqual({ at: nowMs, pct: 80, pctAt: nowMs + 8000 })
  // while no app asks, a call's input is not read
  noteRow(p, echo('e8', 'Progress: 5/5 steps (100%)'), false, nowMs + 9000)
  expect(p.prompt?.pct).toBe(80)
})

test('prompt: known turns true at the first main row at the door prompt or response after an app asked, and not at an agent\'s', () => {
  const p = emptyProgress()
  noteRow(p, promptRow('composer', 'prompt', 'ag'), true, nowMs)
  noteRow(p, useRow('a', 'Bash', {}, 'ag'), true, nowMs)
  noteRow(p, resultRow('a', 'ag'), true, nowMs)
  expect(p.known).toBe(false)
  noteRow(p, resultRow('zz'), true, nowMs)
  expect(p.known).toBe(false)
  noteRow(p, useRow('m', 'Bash', {}), true, nowMs)
  expect(p.known).toBe(true)
  const q = emptyProgress()
  noteRow(q, promptRow('peer'), true, nowMs)
  expect(q.known).toBe(true)
  const r = emptyProgress()
  noteRow(r, promptRow('composer'), false, nowMs)
  expect(r.known).toBe(false)
})

test('prompt: at rest the main thread\'s calls are removed by the user\'s prompt, and only then; one typed while a turn runs removes none', () => {
  const p = emptyProgress()
  noteRow(p, useRow('stale', 'Bash', { command: 'ls' }), true, nowMs)
  noteRow(p, useRow('agentcall', 'Bash', { command: 'ls' }, 'ag'), true, nowMs)
  // not at rest at its entry: a live call stays
  p.restAtEntry = false
  noteRow(p, promptRow('composer'), true, nowMs + 1000)
  expect([...p.calls.keys()]).toEqual(['stale', 'agentcall'])
  // at rest at its entry: main's stale call goes, an agent's stays
  p.restAtEntry = true
  noteRow(p, promptRow('composer'), true, nowMs + 2000)
  expect([...p.calls.keys()]).toEqual(['agentcall'])
  // the flag is taken by that row
  expect(p.restAtEntry).toBe(false)
  // a row at the door queue or delivery takes none and starts none
  noteRow(p, useRow('later', 'Bash', {}), true, nowMs + 3000)
  p.restAtEntry = true
  noteRow(p, promptRow('composer', 'delivery'), true, nowMs + 4000)
  noteRow(p, promptRow('composer', 'queue'), true, nowMs + 4000)
  expect([...p.calls.keys()]).toEqual(['agentcall', 'later'])
  expect(p.prompt).toEqual({ at: nowMs + 2000 })
})

test('prompt: a typed slash command that runs a turn starts the time at its row at the door command (origin composer); one of any other origin does not', () => {
  const p = emptyProgress()
  noteRow(p, useRow('stale', 'Bash', { command: 'ls' }), true, nowMs)
  // rows of commands that run no turn (measured): origin unclassified or engine; nothing starts, the flag is left
  p.restAtEntry = true
  noteRow(p, promptRow('unclassified', 'command'), true, nowMs + 1000)
  noteRow(p, promptRow('engine', 'command'), true, nowMs + 1000)
  expect(p.prompt).toBe(null)
  expect(p.restAtEntry).toBe(true)
  expect([...p.calls.keys()]).toEqual(['stale'])
  // an agent's row at the door command starts nothing
  noteRow(p, promptRow('composer', 'command', 'ag'), true, nowMs + 1500)
  expect(p.prompt).toBe(null)
  // the command that runs a turn (measured): its UserPromptSubmit found the session at rest, its row takes the flag, removes
  // main's stale call and starts the time, while no app asks too
  noteRow(p, promptRow('composer', 'command'), false, nowMs + 2000)
  expect(p.prompt).toEqual({ at: nowMs + 2000 })
  expect(p.restAtEntry).toBe(false)
  expect([...p.calls.keys()]).toEqual([])
  expect(p.composerSeen).toBe(true)
})

test('prompt: a prompt that did not enter takes the rest flag (takeDropped) and says whether the session was at rest', () => {
  const p = emptyProgress()
  p.restAtEntry = true
  expect(takeDropped(p)).toBe(true)
  expect(p.restAtEntry).toBe(false)
  expect(takeDropped(p)).toBe(false)
  // a later starting row with no UserPromptSubmit before it (measured) no longer finds a stale flag: main's call stays
  noteRow(p, useRow('live', 'Bash', { command: 'make' }), true, nowMs)
  noteRow(p, promptRow('composer'), true, nowMs + 1000)
  expect([...p.calls.keys()]).toEqual(['live'])
})

test('prompt: isAtRest, main idle with no agent and no background mark; a busy agent over 2 h old does not count', () => {
  const idle = mkSnap('idle 100')
  expect(isAtRest(idle, 200)).toBe(true)
  expect(isAtRest(mkSnap(null), 200)).toBe(false)
  expect(isAtRest(mkSnap('busy 100'), 200)).toBe(false)
  expect(isAtRest(mkSnap('waiting 100'), 200)).toBe(false)
  expect(isAtRest(mkSnap('idle 100', { a: 'busy 150' }), 200)).toBe(false)
  expect(isAtRest(mkSnap('idle 100', { a: 'waiting 150' }), 200)).toBe(false)
  expect(isAtRest({ ...idle, background: true }, 200)).toBe(false)
  expect(isAtRest({ ...idle, handoff: true }, 200)).toBe(true)
  expect(isAtRest(mkSnap('idle 100', { a: 'busy 150' }), 150 + AGENT_BUSY_MAX_AGE_S + 1)).toBe(true)
})

test('prompt: kept across a rest of 60 s or less, dropped when work starts after a longer one; the rest begins at the first rest snapshot', () => {
  const at = (s: number) => nowMs + s * 1000
  const p = emptyProgress()
  p.prompt = { at: nowMs }
  noteSnap(p, mkSnap('busy 1'), at(0))
  expect(p.restSince).toBe(0)
  noteSnap(p, mkSnap('idle 2'), at(1))
  noteSnap(p, mkSnap('idle 2'), at(5))
  expect(p.restSince).toBe(at(1))
  noteSnap(p, mkSnap('busy 3'), at(61))
  expect([p.prompt, p.restSince]).toEqual([{ at: nowMs }, 0])
  noteSnap(p, mkSnap('idle 4'), at(70))
  noteSnap(p, mkSnap('busy 5'), at(70 + 60) + 1)
  expect(p.prompt).toBe(null)
})

test('prompt: the rest a prompt\'s hook takes at its entry is what the last snapshot noted, from memory: none noted, at rest, an agent busy, background work, main busy, at rest again', () => {
  const s = nowMs / 1000
  const p = emptyProgress()
  // nothing noted yet
  expect(restedAtLastSnap(p)).toBe(false)
  noteSnap(p, mkSnap(`idle ${s}`), nowMs)
  expect(restedAtLastSnap(p)).toBe(true)
  // an agent is busy: not at rest, and at rest again once its stop removed it
  noteSnap(p, mkSnap(`idle ${s}`, { a1: `busy ${s}` }), nowMs + 1000)
  expect(restedAtLastSnap(p)).toBe(false)
  noteSnap(p, mkSnap(`idle ${s}`), nowMs + 2000)
  expect(restedAtLastSnap(p)).toBe(true)
  // background work is marked: not at rest
  noteSnap(p, { ...mkSnap(`idle ${s}`), background: true }, nowMs + 3000)
  expect(restedAtLastSnap(p)).toBe(false)
  noteSnap(p, mkSnap(`busy ${s + 4}`), nowMs + 4000)
  expect(restedAtLastSnap(p)).toBe(false)
  noteSnap(p, mkSnap(`idle ${s + 5}`), nowMs + 5000)
  expect(restedAtLastSnap(p)).toBe(true)
  // the session's end or a /clear: nothing noted again
  clearAll(p)
  expect(restedAtLastSnap(p)).toBe(false)
})

test('prompt: the body carries the user\'s prompt only while the session is not at rest; the percentage rides with it', () => {
  const p = emptyProgress()
  p.prompt = { at: nowMs, pct: 40, pctAt: nowMs + 8000 }
  const s = (snap: ReturnType<typeof emptySnap>) => progressOf(p, snap, Math.floor(nowMs / 1000) + 10).prompt
  expect(s(mkSnap('busy 1'))).toEqual({ at: nowMs / 1000, pct: 40, pct_at: nowMs / 1000 + 8 })
  expect(s(mkSnap('idle 1'))).toBe(null)
  expect(s({ ...mkSnap('idle 1'), background: true })).toEqual({ at: nowMs / 1000, pct: 40, pct_at: nowMs / 1000 + 8 })
  expect(s(mkSnap('idle 1', { a: `busy ${Math.floor(nowMs / 1000)}` }))).toEqual({ at: nowMs / 1000, pct: 40, pct_at: nowMs / 1000 + 8 })
  p.prompt = { at: nowMs }
  expect(s(mkSnap('waiting 1'))).toEqual({ at: nowMs / 1000 })
  p.prompt = null
  expect(s(mkSnap('busy 1'))).toBe(null)
})

// ---------------------------------------------------------------- pure: the reply and the body

test('parseReply: "steps" counts as an integer of 1 or more, in a reply of up to 128 bytes', () => {
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":2,"steps":1}`
  expect(longest.length).toBe(72)
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: false, permits: false, steps: true })
  expect(parseReply('{"steps":1}').steps).toBe(true)
  expect(parseReply('{"steps":2}').steps).toBe(true)
  expect(parseReply(' { "steps" : 1.0 } ').steps).toBe(true)
  for (const bad of ['{}', '{"steps":0}', '{"steps":-1}', '{"steps":true}', '{"steps":"1"}', '{"steps":1.5}', '{"steps":null}', '{"steps":[1]}', '{"steps":{}}', '[1]', 'not json'])
    expect([bad, parseReply(bad).steps]).toEqual([bad, undefined])
  expect(parseReply(undefined).steps).toBe(undefined)
  // steps is independent of asks
  expect(parseReply('{"steps":1}')).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false, steps: true })
})

test('parseReply: 128 bytes are read and 129 are turned away whole; the wait and answer replies keep 64', () => {
  const pad = (n: number) => `{"steps":1,"x":"${'y'.repeat(n)}"}`
  const at128 = pad(128 - pad(0).length)
  const at129 = pad(129 - pad(0).length)
  expect([at128.length, at129.length, REPLY_MAX_BYTES]).toEqual([128, 129, 128])
  expect(parseReply(at128).steps).toBe(true)
  expect(parseReply(at129)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false })
  // two-byte units count as bytes
  expect(parseReply(`{"steps":1,"x":"${'é'.repeat(55)}"}`).steps).toBe(true)
  expect(parseReply(`{"steps":1,"x":"${'é'.repeat(56)}"}`).steps).toBe(undefined)
  expect(parseWaitReply(`{"select":true${' '.repeat(49)}}`)).toBe('select')
  expect(parseWaitReply(`{"select":true${' '.repeat(50)}}`)).toBe('bad')
  expect(parseAnswerReply(`{${' '.repeat(63)}}`)).toEqual({ kind: 'bad' })
})

const BODY_RECORD = buildRecord({ nowMs: 5_000_500, sessionId: 's', root: '/p/q/', model: 'm', version: 'v', title: null, effort: null, usage: { startedAt: 5_000_000, context: { window: 10 }, rateLimits: [] } })

test('body: for an app that did not ask it is byte for byte the body of 1.9.0, but for the mod\'s version and reply_max after it (a record with no limits, so with no read_at)', () => {
  const snap = { ...emptySnap(), seq: 7, main: 'busy 4', agents: { a1: 'busy 5' }, handoff: true, background: true }
  const text = updateText(buildUpdate(snap, true, BODY_RECORD, 6, true, null, null, { asks: { main: null, agents: {} }, surface: 'terminal' })).text
  const was190 = JSON.stringify({
    v: 1,
    kind: 'update',
    seq: 7,
    mod: '1.9.0',
    reads_tabs: true,
    can_update: true,
    interactive: true,
    surface: 'terminal',
    record: BODY_RECORD,
    state: { main: 'busy 4', agents: { a1: 'busy 5' }, ask: null, handoff: true, background: true },
  })
  expect(text).toBe(was190.replace('"mod":"1.9.0"', '"mod":"1.31.0","reply_max":128'))
  expect(text).not.toContain('"step"')
  expect(text).not.toContain('"prompt"')
})

test('body: for an app that asks, state.step and state.prompt come last in state, step first, with their keys in order', () => {
  const step: Step = { k: 'tool', tool: 'Bash', detail: 'xcodebuild', agent: 'builder', more: 1, at: 1765160123 }
  const prompt = { at: 1765159000, pct: 40, pct_at: 1765159600 }
  const u = buildUpdate({ ...emptySnap(), main: 'busy 4', handoff: true, background: true }, true, BODY_RECORD, 6, true, null, null, { asks: { main: null, agents: {} }, step, prompt })
  const state = JSON.parse(updateText(u).text).state
  expect(Object.keys(state)).toEqual(['main', 'agents', 'ask', 'handoff', 'background', 'step', 'prompt'])
  expect(Object.keys(state.step)).toEqual(['k', 'tool', 'detail', 'agent', 'more', 'at'])
  expect(Object.keys(state.prompt)).toEqual(['at', 'pct', 'pct_at'])
  expect(state.step).toEqual(step)
  // none: no key, never null
  const bare = JSON.parse(updateText(buildUpdate(emptySnap(), true, BODY_RECORD, 6, true, null, null, { step: null, prompt: null })).text).state
  expect(Object.keys(bare)).toEqual(['main', 'agents', 'ask'])
  // the end message says no reply_max
  expect(Object.keys(buildEnd(1, 's'))).toEqual(['v', 'kind', 'seq', 'mod', 'session_id'])
  // the step survives a body cut to fit its limit
  const big = buildUpdate({ ...emptySnap(), main: 'waiting 1' }, true, BODY_RECORD, 6, true, { read_at: 1, windows: [[{ n: 'x'.repeat(80) }]] }, null, {
    asks: { main: { kind: 'question', questions: [{ question: 'q'.repeat(400), options: ['a'], multi: false }] }, agents: {} },
    step,
    prompt,
  })
  const cut = JSON.parse(updateText(big, { ...WIRE_LEGACY, bodyMax: 700 }).text)
  expect(cut.state.step).toEqual(step)
  expect(cut.state.prompt).toEqual(prompt)
})

// ---------------------------------------------------------------- the hooks, through the kit

// A session whose app asks for the step; `body` makes the mod send and gives the body it sent
const asking = (on: any, o: Opts = {}) => wire(on, { fetch: () => STEPS_REPLY, ...o })
const body = async ($: any, w: ReturnType<typeof wire>) => {
  await $.session.measure({ context: w.usage.context, rateLimits: [], changed: [] })
  await w.clock.settle()
  return last(w)
}
// A time passes: the mocked clock moves, and a send tells the session.append hook the clock
const tick = async ($: any, w: ReturnType<typeof wire>, ms: number) => {
  await w.clock.advance(ms)
  await body($, w)
}
const append = ($: any, door: string, content: unknown, origin: unknown, agentId?: string) =>
  $.session.append({ door, message: { type: door === 'prompt' || door === 'tool-result' ? 'user' : 'assistant', content }, origin, ...(agentId !== undefined ? { agentId } : {}) })
const typed = ($: any, kind = 'composer') => append($, 'prompt', [{ type: 'text', text: 'hi' }], { kind })
// What the user's own prompt does: the hook, then its row 100 ms later
const hisPrompt = async ($: any, w: ReturnType<typeof wire>, kind = 'composer') => {
  await prompt($)
  await typed($, kind)
  await w.clock.settle()
}
const opens = ($: any, id: string, name: string, input: unknown, agentId?: string) => append($, 'response', [{ type: 'tool_use', id, name, input }], { kind: 'model' }, agentId)
const closes = ($: any, id: string, agentId?: string) => append($, 'tool-result', [{ type: 'tool_result', tool_use_id: id, content: 'out' }], { kind: 'tool' }, agentId)
const says = ($: any, text: string, agentId?: string) => append($, 'response', [{ type: 'text', text }], { kind: 'model' }, agentId)
const stepOfBody = (b: any) => b.state.step
const near = (got: number, want: number) => expect([got >= want, got <= want + 2]).toEqual([true, true])
const SEC = NOW / 1000

test('hook: session.append is registered once, at the doors prompt, command, response and tool-result, and the event passes on unchanged', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  const row = { door: 'response', message: { type: 'assistant', content: [{ type: 'text', text: 'hello' }] }, origin: { kind: 'model' } }
  const r = await ($ as any).session.append(row)
  expect(r).toEqual({ message: row.message })
  // a row at a door of another kind does nothing and fails nothing
  await ($ as any).session.append({ door: 'attachment', message: { type: 'attachment', content: [] }, origin: { kind: 'engine' } })
  await w.clock.settle()
})

test('hook: a typed slash command that runs a turn starts the time by its row at the door command; a row there of another origin starts none', async ($, on) => {
  const w = asking(on, { home: { HOME: '/home/t' } })
  await start($)
  await w.clock.settle()
  // a row at the door command of another origin (a command that runs no turn): no time
  await append($, 'command', [{ type: 'text', text: 'x' }], { kind: 'unclassified' })
  await w.clock.settle()
  await opens($, 'tu0', 'Bash', { command: 'make' })
  let b = await body($, w)
  expect(b.state.prompt).toBeUndefined()
  await closes($, 'tu0')
  // the hook, then the command's own row of origin composer: the time starts
  await prompt($)
  await append($, 'command', [{ type: 'text', text: 'x' }], { kind: 'composer' })
  await w.clock.settle()
  await opens($, 'tu1', 'Bash', { command: 'make' })
  b = await body($, w)
  expect(b.state.prompt).toMatchObject({ at: expect.any(Number) })
})

test('hook: an app that says steps gets state.step for a main call open, and no other app does; the call closes by its result row', async ($, on) => {
  const w = asking(on, { home: { HOME: '/home/t' } })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'cd /x && xcodebuild -project a' })
  let b = await body($, w)
  expect(stepOfBody(b)).toEqual({ k: 'tool', tool: 'Bash', detail: 'xcodebuild', more: 0, at: expect.any(Number) })
  near(stepOfBody(b).at, SEC)
  expect(Object.keys(b.state).slice(-2)).toEqual(['step', 'prompt'])
  await closes($, 'tu1')
  b = await body($, w)
  expect(stepOfBody(b)).toEqual({ k: 'model', more: 0, at: expect.any(Number) })
})

test('hook: an app that does not say steps gets a body with reply_max and nothing new, whatever the rows say', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'make' })
  const b = await body($, w)
  expect(b.reply_max).toBe(128)
  expect(b.mod).toBe('1.31.0')
  expect(Object.keys(b.state)).toEqual(['main', 'agents', 'ask'])
})

test('hook: with two apps, only the one that said steps gets step and prompt', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const w = wire(on, { fetch: e => (e.init?.socketPath.includes('com.a.b') ? STEPS_REPLY : ok) })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'make' })
  await body($, w)
  const lastTwo = w.sent.slice(-2)
  const mine = lastTwo.find(s => s.path.includes('com.a.b'))!.body
  const other = lastTwo.find(s => !s.path.includes('com.a.b'))!.body
  expect(stepOfBody(mine)).toMatchObject({ k: 'tool', tool: 'Bash', detail: 'make' })
  expect(mine.state.prompt).toBeDefined()
  expect(other.state.step).toBeUndefined()
  expect(other.state.prompt).toBeUndefined()
  expect(other.reply_max).toBe(128)
})

test('hook: while no app asks the calls are not kept; one that asks later sees no step until a row is seen', async ($, on) => {
  let says1 = false
  const w = wire(on, { fetch: () => (says1 ? STEPS_REPLY : ok) })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'make' })
  let b = await body($, w)
  expect(b.state.step).toBeUndefined()
  says1 = true
  // the reply to this send says steps; the call that was open before is not known
  b = await body($, w)
  expect(b.state.step).toBeUndefined()
  b = await body($, w)
  expect(b.state.step).toBeUndefined()
  expect(b.state.prompt).toBeDefined()
  await opens($, 'tu2', 'Read', { file_path: '/a/b.ts' })
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'tool', tool: 'Read', detail: 'b.ts', more: 0 })
})

test('hook: when the app stops asking the calls are emptied and the user\'s prompt\'s time is kept', async ($, on) => {
  let says1 = true
  const w = wire(on, { fetch: () => (says1 ? STEPS_REPLY : ok) })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'make' })
  let b = await body($, w)
  const promptAt = b.state.prompt.at
  near(promptAt, SEC)
  expect(stepOfBody(b)).toMatchObject({ tool: 'Bash' })
  // one send gets no steps (a failed send does the same): the body after it has nothing new
  says1 = false
  await body($, w)
  b = await body($, w)
  expect(b.state.step).toBeUndefined()
  expect(b.state.prompt).toBeUndefined()
  // the app asks again: the call is gone and no step shows until a row is seen; the time spent is as it was
  says1 = true
  await body($, w)
  b = await body($, w)
  expect(b.state.step).toBeUndefined()
  expect(b.state.prompt.at).toBe(promptAt)
  await says($, 'back')
  b = await body($, w)
  expect(b.state.step).toEqual({ k: 'model', more: 0, at: expect.any(Number) })
  expect(b.state.prompt.at).toBe(promptAt)
})

test('hook: a failed send takes the app off the steps set as it does the other wire sets', async ($, on) => {
  let fail = false
  const w = wire(on, { fetch: () => (fail ? { value: { status: 500, ok: false, text: '' } } : STEPS_REPLY) })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'make' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
  fail = true
  await body($, w)
  fail = false
  // the send that failed took it off; the next one carries nothing new and its reply puts it back
  expect((await body($, w)).state.step).toBeUndefined()
  await opens($, 'tu2', 'Read', { file_path: 'f.ts' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Read' })
})

test('hook: no new $ call and no send: a row, a call closing and a call opening ask for none', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await w.clock.settle()
  const sends = w.sent.length
  const runs = w.runs.length
  await opens($, 'tu1', 'Bash', { command: 'make' })
  await closes($, 'tu1')
  await says($, '40% - 2/5')
  await opens($, 'tu2', 'Bash', { command: 'make' })
  await w.clock.settle()
  expect(w.sent.length).toBe(sends)
  expect(w.runs.length).toBe(runs)
  // the next heartbeat carries it
  await w.clock.advance(10_000)
  expect(stepOfBody(last(w))).toMatchObject({ k: 'tool', tool: 'Bash' })
})

test('hook: nothing of the step or the prompt is written to $.state', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'tu1', 'Bash', { command: 'secret-program --token abc' })
  await says($, '40% - 2/5')
  await body($, w)
  const saved = JSON.stringify(w.saved)
  for (const word of ['secret-program', 'tu1', 'Bash', 'abc', '40%', 'pct', 'prompt', 'step']) expect([word, saved.includes(word)]).toEqual([word, false])
})

test('hook: the user\'s prompt: the body carries its time, and its stated percentage with when it was stated', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await tick($, w, 8000)
  await says($, 'Working.\n40% - 2/5 steps')
  await tick($, w, 5000)
  const b = await body($, w)
  expect(Object.keys(b.state.prompt)).toEqual(['at', 'pct', 'pct_at'])
  near(b.state.prompt.at, SEC)
  expect(b.state.prompt.pct).toBe(40)
  near(b.state.prompt.pct_at, SEC + 8)
  // a body built while the session is at rest carries none
  await stop($)
  await turn($)
  await w.clock.settle()
  expect((await body($, w)).state.prompt).toBeUndefined()
})

test('hook: a mid-turn reply filed as thinking, then a Bash echo call: the body carries the echo\'s percentage; at rest it carries none', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await tick($, w, 8000)
  await append($, 'response', [{ type: 'thinking', thinking: 'Claude is at 3 of 5 steps.' }], { kind: 'model' })
  await tick($, w, 1000)
  expect((await body($, w)).state.prompt.pct).toBeUndefined()
  await opens($, 'echo1', 'Bash', { command: "echo 'Progress: 3/5 steps (60%)'" })
  await tick($, w, 1000)
  const b = await body($, w)
  expect(Object.keys(b.state.prompt)).toEqual(['at', 'pct', 'pct_at'])
  expect(b.state.prompt.pct).toBe(60)
  near(b.state.prompt.pct_at, SEC + 9)
  await closes($, 'echo1')
  await stop($)
  await turn($)
  await w.clock.settle()
  expect((await body($, w)).state.prompt).toBeUndefined()
})

test('hook: the rest flag is no when the prompt\'s hook is entered while an agent is busy: the user\'s prompt then removes no call of the main thread', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'open', 'Bash', { command: 'make' })
  await subStartAs($, 'a1', 'general-purpose')
  // the turn ends with the call's close missed; main is idle and the agent works on: not at rest
  await stop($)
  await w.clock.settle()
  expect([word(last(w).state.main), Object.keys(last(w).state.agents)]).toEqual(['idle', ['a1']])
  await prompt($)
  await typed($)
  const b = await body($, w)
  expect(word(b.state.main)).toBe('busy')
  expect(stepOfBody(b)).toMatchObject({ k: 'tool', tool: 'Bash' })
})

test('hook: the rest flag is what the last snapshot noted at the entry of classic.UserPromptSubmit: the user\'s prompt at rest removes main\'s stale call although main is busy when the row comes', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'stale', 'Bash', { command: 'make' })
  // the turn ends with the call's close missed; main is idle, nothing else runs
  await stop($)
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('idle')
  // the user's next prompt: the hook turns main busy before the row comes
  await prompt($)
  await w.clock.settle()
  expect(word((await body($, w)).state.main)).toBe('busy')
  // the stale call is still in the table until the prompt's row (the step is it)
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
  await typed($)
  const b = await body($, w)
  expect(word(b.state.main)).toBe('busy')
  expect(stepOfBody(b)).toMatchObject({ k: 'model' })
})

test('hook: a main prompt that does not enter (prompt.submit answers drop) puts the busy word back to idle when the session was at rest, and leaves it busy when a turn runs', async ($, on) => {
  const w = asking(on)
  let drop = true
  // the engine's chain beneath the mod's prompt.submit hook: UserPromptSubmit runs inside it (measured), then the drop
  on('prompt.submit', async (_: any, e: any) => {
    await prompt($, { prompt: e.text })
    return drop ? { drop: 'UserPromptSubmit operation blocked by hook' } : { text: e.text }
  })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await stop($)
  await w.clock.settle()
  expect(word(last(w).state.main)).toBe('idle')
  // at rest, a blocked prompt: busy at its hook, idle again after the drop
  await $.prompt.submit({ text: 'blocked', wait: false, origin: { kind: 'composer' } })
  await w.clock.settle()
  expect(word((await body($, w)).state.main)).toBe('idle')
  // a turn runs, then a prompt typed meanwhile is dropped: the session stays busy
  drop = false
  await $.prompt.submit({ text: 'runs', wait: false, origin: { kind: 'composer' } })
  await typed($)
  await w.clock.settle()
  expect(word((await body($, w)).state.main)).toBe('busy')
  drop = true
  await $.prompt.submit({ text: 'blocked while busy', wait: false, origin: { kind: 'composer' } })
  await w.clock.settle()
  expect(word((await body($, w)).state.main)).toBe('busy')
})

test('hook: a prompt typed while a turn runs removes no call: the row comes at the door queue or delivery', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'live', 'Bash', { command: 'sleep 60' })
  // the hook at once, a row at the door queue (engine), later a row at the door delivery (composer)
  await prompt($)
  await append($, 'queue', [{ type: 'text', text: 'also this' }], { kind: 'engine' })
  await w.clock.settle()
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash', detail: 'sleep' })
  // the clock moves before the delivery row, so a prompt the row started would show a later time
  await tick($, w, 5000)
  await closes($, 'live')
  await append($, 'delivery', [{ type: 'text', text: 'also this' }], { kind: 'composer' })
  const b = await body($, w)
  // the time spent goes on from the prompt before it
  near(b.state.prompt.at, SEC)
})

test('hook: a refused call is closed by its result row, with no PostToolUse or PostToolUseFailure after it', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'denied', 'Bash', { command: 'git add -A' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash', detail: 'git' })
  await closes($, 'denied')
  expect(stepOfBody(await body($, w))).toMatchObject({ k: 'model' })
})

test('hook: PostToolUse and PostToolUseFailure close a call by tool_use_id too', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'p1', 'Bash', { command: 'make' })
  await opens($, 'p2', 'Read', { file_path: 'f.ts' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash', more: 1 })
  await tool($, { tool_use_id: 'p1' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Read', more: 0 })
  await toolFail($, { tool_use_id: 'p2' })
  expect(stepOfBody(await body($, w))).toMatchObject({ k: 'model' })
  // an id nothing holds changes nothing
  await tool($, { tool_use_id: 'nope' })
  expect(stepOfBody(await body($, w))).toMatchObject({ k: 'model' })
})

test('hook: a main turn.complete removes the main thread\'s calls, an agent\'s the agent\'s, session.end everything', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await subStart($, 'ag')
  await opens($, 'm1', 'Bash', { command: 'make' })
  await opens($, 'a1', 'Read', { file_path: 'f.ts' }, 'ag')
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
  await turn($)
  await w.clock.settle()
  // main is idle, the agent is busy: its call is the step, with its type
  expect(stepOfBody(await body($, w))).toMatchObject({ k: 'tool', tool: 'Read', detail: 'f.ts', agent: 'general' })
  await turn($, { agentId: 'ag' })
  await w.clock.settle()
  expect((await body($, w)).state.step).toBeUndefined()
  await prompt($)
  await typed($)
  await opens($, 'm2', 'Bash', { command: 'make' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
  // session.end takes everything: with the process going on (reason resume) no step and no prompt are left
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'resume' })
  await w.clock.settle()
  const after = await body($, w)
  expect(after.state.step).toBeUndefined()
  expect(after.state.prompt).toBeUndefined()
})

test('hook: a /clear (session.end, reason clear) clears the calls and the prompt, and composerSeen with them', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'm1', 'Bash', { command: 'make' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'clear' })
  await w.clock.settle()
  const b = await body($, w)
  expect(b.state.step).toBeUndefined()
  expect(b.state.prompt).toBeUndefined()
  // unclassified starts a prompt again, as no composer row has been seen since
  await prompt($)
  await typed($, 'unclassified')
  await typed($, 'unclassified')
  const c = await body($, w)
  near(c.state.prompt.at, SEC)
  // a composer row starts it at its own time, and an unclassified one after it starts none: the clock moves between the rows
  await tick($, w, 4000)
  await typed($)
  await tick($, w, 4000)
  near((await body($, w)).state.prompt.at, SEC + 4)
  await typed($, 'unclassified')
  await tick($, w, 4000)
  near((await body($, w)).state.prompt.at, SEC + 4)
})

test('hook: an unclassified prompt starts the time spent while no composer row has been seen, and none after one', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await prompt($)
  await typed($, 'unclassified')
  await tick($, w, 4000)
  let b = await body($, w)
  near(b.state.prompt.at, SEC)
  await typed($, 'composer')
  await tick($, w, 4000)
  b = await body($, w)
  near(b.state.prompt.at, SEC + 4)
  await typed($, 'unclassified')
  await tick($, w, 4000)
  b = await body($, w)
  near(b.state.prompt.at, SEC + 4)
})

// The kit passes plain data only ("$.session.append argument: not plain data"), so a message that throws when read cannot be
// raised through it: noteRow's own test ("while no app asks, nothing of a row's message is read, even one that throws when
// read") holds that, and here rows of odd shapes, which the hook must pass on and not fail on
test('hook: rows of odd shapes fail nothing, with an app asking or not, and the next row is read', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  const odd = [
    { door: 'response', origin: { kind: 'model' } },
    { door: 'response', message: null, origin: { kind: 'model' } },
    { door: 'response', message: { content: 'plain text' }, origin: { kind: 'model' } },
    { door: 'response', message: { content: [null, 7, 'x', [], { type: 'tool_use' }, { type: 'tool_use', id: 5 }, { type: 'text', text: 7 }] }, origin: { kind: 'model' } },
    { door: 'tool-result', message: { content: [{ type: 'tool_result' }, { type: 'tool_result', tool_use_id: {} }] }, origin: { kind: 'tool' } },
    { door: 'prompt', message: { content: [] } },
    { door: 'prompt', message: { content: [] }, origin: null },
    { door: 'prompt', message: { content: [] }, origin: { kind: 7 } },
  ]
  for (const row of odd) expect(await ($ as any).session.append(row)).toEqual({ message: (row as any).message })
  await opens($, 'ok', 'Bash', { command: 'make' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
})

test('hook: the user\'s prompt\'s time is kept while no app asks and is sent once one does', async ($, on) => {
  let says1 = false
  const w = wire(on, { fetch: () => (says1 ? STEPS_REPLY : ok) })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await tick($, w, 20_000)
  expect((await body($, w)).state.prompt).toBeUndefined()
  says1 = true
  await body($, w)
  const b = await body($, w)
  near(b.state.prompt.at, SEC)
})

test('hook: marked background work is not rest: the prompt is kept and sent 90 s after main\'s turn ended', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await stop($, { background_tasks: [{ type: 'shell', id: 'bg1', status: 'running' }] })
  await turn($)
  await w.clock.settle()
  expect(last(w).state.background).toBe(true)
  await tick($, w, 90_000)
  let b = await body($, w)
  expect(word(b.state.main)).toBe('idle')
  near(b.state.prompt.at, SEC)
  // the notice comes at the door prompt, kind task-notification, which starts none; the Stop that follows has no mark
  await prompt($)
  await typed($, 'task-notification')
  await stop($)
  await turn($)
  await w.clock.settle()
  b = await body($, w)
  expect(b.state.prompt).toBeUndefined()
})

test('hook: work that starts more than 60 s after a rest with no mark began drops the prompt; one within 60 s keeps it', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await stop($)
  await turn($)
  await w.clock.settle()
  await tick($, w, 50_000)
  // a delivery starts the next turn within 60 s: the user's prompt's time stands
  await prompt($)
  await typed($, 'peer')
  let b = await body($, w)
  near(b.state.prompt.at, SEC)
  await stop($)
  await turn($)
  await w.clock.settle()
  await tick($, w, 70_000)
  await prompt($)
  await typed($, 'task-notification')
  b = await body($, w)
  expect(word(b.state.main)).toBe('busy')
  expect(b.state.prompt).toBeUndefined()
})

test('hook: thinking\'s time is not the earlier turn\'s: a turn a delivery starts shows its own start', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'm1', 'Bash', { command: 'make' })
  await closes($, 'm1')
  await stop($)
  await turn($)
  await w.clock.settle()
  await tick($, w, 20_000)
  await prompt($)
  await typed($, 'peer')
  const b = await body($, w)
  expect(b.state.step.k).toBe('model')
  near(b.state.step.at, SEC + 20)
})

// The agents' replays. An agent's call, its type from SubagentStart, rows with agentId; main's word is the mod's own.
const AGENT_ID = 'a0123456789abcdef'
const subStartAs = ($: any, id: string, type: string) => $.classic.SubagentStart({ agent_id: id, agent_type: type })

// The first round of an interactive session, by event kind and order, as the mod sees them: the user's prompt; then, five times, the agent's launch by a
// main Agent call (opened, closed by PostToolUse, classic.SubagentStart), main's one Stop that lists the agent as a running
// task, and main's turn.complete; the agent works; the hand-back, whose hook (classic.UserPromptSubmit) and whose agent's
// classic.SubagentStop come in either order and then the peer row; the next agent's launch inside the hand-back's turn. No
// Stop and no turn.complete is added to those of that round: the last hand-back's Stop lists no task.
const replayInteractive = (stopFirst: boolean) => async ($: any, on: any) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  const promptAt = SEC
  const bg = (id: string) => ({ background_tasks: [{ type: 'subagent', id, status: 'running' }] })
  const launch = async (round: number) => {
    const id = `${AGENT_ID}${round}`
    await opens($, `agent-call-${round}`, 'Agent', { subagent_type: 'general-purpose', prompt: 'secret prompt' })
    await w.clock.advance(200)
    await tool($, { tool_use_id: `agent-call-${round}`, tool_name: 'Agent' })
    await closes($, `agent-call-${round}`)
    await subStartAs($, id, 'general-purpose')
  }
  // main's turn ends with the agent as a running task
  const endTurn = async (list: object) => {
    await stop($, list)
    await turn($)
    await w.clock.settle()
  }
  await launch(0)
  await endTurn(bg(`${AGENT_ID}0`))
  for (let round = 0; round < 5; round++) {
    const id = `${AGENT_ID}${round}`
    let b = await body($, w)
    expect(word(b.state.main)).toBe('idle')
    expect(b.state.background).toBe(true)
    // the agent's rows: a Bash call opens, and while it is open the step is that call with the agent's type
    await opens($, `agent-bash-${round}`, 'Bash', { command: 'sleep 8' }, id)
    b = await body($, w)
    expect(stepOfBody(b)).toEqual({ k: 'tool', tool: 'Bash', detail: 'sleep', agent: 'general-purpose', more: 0, at: expect.any(Number) })
    near(b.state.prompt.at, promptAt)
    // the call closes: the agent alone
    await tick($, w, 8000)
    await closes($, `agent-bash-${round}`, id)
    b = await body($, w)
    expect(stepOfBody(b)).toEqual({ k: 'agent', agent: 'general-purpose', more: 0, at: expect.any(Number) })
    near(b.state.prompt.at, promptAt)
    // the hand-back: the hook and the agent's stop, in the order of this run
    if (stopFirst) {
      await subStop($, id)
      await w.clock.settle()
      b = await body($, w)
      // the agent is gone but the mark stands, so the session is not at rest and the prompt is sent
      near(b.state.prompt.at, promptAt)
      await prompt($)
    } else {
      await prompt($)
      await subStop($, id)
    }
    await typed($, 'peer')
    await w.clock.settle()
    b = await body($, w)
    expect(word(b.state.main)).toBe('busy')
    near(b.state.prompt.at, promptAt)
    expect(b.state.step).toMatchObject({ k: 'model' })
    if (round < 4) {
      // the next agent is launched inside the hand-back's turn, which one Stop and one turn.complete end
      await launch(round + 1)
      b = await body($, w)
      expect(word(b.state.main)).toBe('busy')
      near(b.state.prompt.at, promptAt)
      await endTurn(bg(`${AGENT_ID}${round + 1}`))
    } else {
      await endTurn({})
    }
  }
  // all done: at rest, no prompt is sent
  const end = await body($, w)
  expect(word(end.state.main)).toBe('idle')
  expect(end.state.prompt).toBeUndefined()
  expect(end.state.step).toBeUndefined()
}
test('replay of the first round by kind and order (an interactive session), each hand-back with the hook first: the step is the agent\'s call while only the agent works, and the prompt\'s time runs across the five hand-backs', replayInteractive(false))
test('replay of the first round by kind and order (an interactive session), each hand-back with the agent\'s stop first: the step is the agent\'s call while only the agent works, and the prompt\'s time runs across the five hand-backs', replayInteractive(true))

// The order of a claude -p session, as two replays of one sequence: main's turn never ends (no Stop), three Agent calls, three agents, their calls
// at +0, +3 s and +3 s. With no composer row (claude -p, `unclassified` prompt) an agent's call open while main is busy is the
// step (2c); after a composer row the same sequence says thinking at those points (2d) and is the same everywhere else.
const replayPrintMode = (composer: boolean) => async ($: any, on: any) => {
  const w = composer ? asking(on) : asking(on, { surfaces: [] })
  await start($, composer)
  await w.clock.settle()
  await prompt($)
  await typed($, composer ? 'composer' : 'unclassified')
  await w.clock.settle()
  const viaCall = (want: object) => (composer ? { k: 'model' } : want)
  let b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'model' })
  near(b.state.prompt.at, SEC)
  // main launches three Agent calls: main waits for its agents (2b: the agent's type from the call)
  await opens($, 'ca', 'Agent', { subagent_type: 'general-purpose' })
  await opens($, 'cb', 'Agent', { subagent_type: 'general-purpose' })
  await opens($, 'cc', 'Agent', { subagent_type: 'general-purpose' })
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'agent', agent: 'general-purpose', more: 0 })
  // a Bash call of main beside them: 2a, main's other calls counted
  await opens($, 'cm', 'Bash', { command: 'git status' })
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'tool', tool: 'Bash', detail: 'git', more: 3 })
  await closes($, 'cm')
  // the Agent calls close within 1.3 s, the agents start
  for (const [call, id] of [['ca', 'a1'], ['cb', 'a2'], ['cc', 'a3']] as const) {
    await tool($, { tool_use_id: call, tool_name: 'Agent' })
    await closes($, call)
    await subStartAs($, id, 'general-purpose')
  }
  // main's word stays busy throughout (no Stop until the end): no agent's call is open yet: thinking (2d)
  b = await body($, w)
  expect(word(b.state.main)).toBe('busy')
  expect(stepOfBody(b)).toMatchObject({ k: 'model' })
  // each agent runs a Bash call: with no composer row the one open longest is the step (2c), with the agent's type
  await opens($, 'x1', 'Bash', { command: 'sleep 5; echo A' }, 'a1')
  await tick($, w, 3000)
  await opens($, 'x2', 'Bash', { command: 'sleep 3; echo C' }, 'a3')
  await opens($, 'x3', 'Bash', { command: 'sleep 8; echo B' }, 'a2')
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject(viaCall({ k: 'tool', tool: 'Bash', detail: 'sleep', agent: 'general-purpose', more: 2 }))
  if (!composer) {
    expect(stepOfBody(b)).toEqual({ k: 'tool', tool: 'Bash', detail: 'sleep', agent: 'general-purpose', more: 2, at: expect.any(Number) })
    near(stepOfBody(b).at, SEC + 0)
  }
  await closes($, 'x1', 'a1')
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject(viaCall({ k: 'tool', agent: 'general-purpose', more: 1 }))
  await closes($, 'x2', 'a3')
  await closes($, 'x3', 'a2')
  // no agent call open: thinking again (2d)
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'model' })
  near(b.state.prompt.at, SEC)
  // an agent that waits at a permission: no step
  await opens($, 'x4', 'Bash', { command: 'make' }, 'a1')
  await ($ as any).classic.PermissionRequest({ tool_name: 'Bash', tool_input: {}, agent_id: 'a1' })
  await w.clock.settle()
  b = await body($, w)
  expect(stepOfBody(b)).toBeUndefined()
  await closes($, 'x4', 'a1')
}
test('replay of a claude -p session\'s order (claude -p): one main turn, three agents, no composer row: the step is main\'s call (2a), the Agent call as 3 (2b), the agents\' call open longest (2c), thinking when none is (2d)', replayPrintMode(false))
test('replay of a claude -p session\'s order after a composer row: thinking wherever the first replay gave an agent\'s call by 2c, the same step everywhere else', replayPrintMode(true))

test('hook: the agent\'s type is kept from SubagentStart only while an app asks; an agent with no type reads "agent"', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await ($ as any).classic.SubagentStart({ agent_id: 'typeless' })
  await ($ as any).classic.SubagentStart({ agent_id: 'weird', agent_type: 'has space' })
  await stop($)
  await turn($)
  await w.clock.settle()
  const b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'agent', agent: 'agent', more: 1 })
})

test('hook: a SubagentStop for an agent that never started changes nothing, and the real agent goes with its type and calls', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await subStartAs($, 'real', 'builder')
  await opens($, 'r1', 'Read', { file_path: 'x.ts' }, 'real')
  await stop($)
  await turn($)
  await w.clock.settle()
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Read', agent: 'builder' })
  await subStop($, 'ghost')
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Read', agent: 'builder' })
  await subStop($, 'real')
  expect((await body($, w)).state.step).toBeUndefined()
})

test('hook: a question or a permission main waits at gives no step; the step comes back after the answer', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'q1', 'AskUserQuestion', { questions: [{ question: 'Which?', options: [{ label: 'A' }] }] })
  await perm($, { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which?', options: [{ label: 'A' }] }] } })
  await w.clock.settle()
  let b = await body($, w)
  expect(word(b.state.main)).toBe('waiting')
  expect(b.state.step).toBeUndefined()
  await closes($, 'q1')
  await tool($, { tool_use_id: 'q1', tool_name: 'AskUserQuestion' })
  b = await body($, w)
  expect(stepOfBody(b)).toMatchObject({ k: 'model' })
})

test('hook: an agent whose stop lands while the hand-back\'s prompt hook waits for the hooks beneath stays removed', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await subStartAs($, 'a1', 'general-purpose')
  await stop($)
  let b = await body($, w)
  expect([word(b.state.main), Object.keys(b.state.agents)]).toEqual(['idle', ['a1']])
  // the hand-back's prompt: the agent's SubagentStop is heard while this hook is inside next(e)
  w.duringPrompt = () => subStop($, 'a1')
  await prompt($)
  b = await body($, w)
  expect([word(b.state.main), b.state.agents]).toEqual(['busy', {}])
  await stop($)
  b = await body($, w)
  expect([word(b.state.main), b.state.agents, b.state.step]).toEqual(['idle', {}, undefined])
})

test('hook: the hooks beneath still run: every hook returns what the hooks beneath returned (the new ones included)', async ($, on) => {
  const w = asking(on)
  await start($)
  w.promptResult = { sessionTitle: 'T' }
  expect(await prompt($)).toEqual({ sessionTitle: 'T' })
  expect(await subStartAs($, 'z', 'x')).toEqual({})
  expect(await subStop($, 'z')).toEqual({})
  const r = await typed($)
  expect(r).toEqual({ message: { type: 'user', content: [{ type: 'text', text: 'hi' }] } })
  await w.clock.settle()
})

// ---------------------------------------------------------------- a handoff started from the phone

const HID_RE = /^[0-9a-f]{16}$/
const GO_SAY = 'The next prompt is queued. To load it: `/clear`, then `go`.'
const QUEUED_OUT = `ok\n${HANDOFF_LINE}\n`
const HAND_REPLY = { value: { status: 200, ok: true, text: '{"wait":true,"hand":1}' } }
const NO_HAND_REPLY = { value: { status: 200, ok: true, text: '{"wait":true}' } }
const isWait = (e: any) => String(e.url).endsWith('/v1/wait')

test('handoff pure: the constants', () => {
  expect([HANDOFF_GO_TEXT, CC_MIN_HANDOFF_VERSION, MOD_NAME]).toEqual(['go', '2.1.339', 'usage-feed'])
  expect(HANDOFF_LINE).toBe('To load it in this terminal: `/clear`, then `go`.')
})

test('handoff pure: an id is 16 lowercase hex digits and every counter gives another', () => {
  const ids = [1, 2, 3].map(counter => handoffIdOf({ sessionId: 's1', nowS: 5, counter }))
  for (const id of ids) expect(HID_RE.test(id)).toBe(true)
  expect(new Set(ids).size).toBe(3)
  expect(handoffIdOf({ sessionId: 's1', nowS: 5, counter: 1 })).toBe(ids[0])
  expect(handoffIdOf({ sessionId: 's2', nowS: 5, counter: 1 })).not.toBe(ids[0])
})

test('isGoHandoff: the three forms of the sentence, each with `/clear` and `go` bare or in backticks, are accepted', () => {
  for (const clear of ['`/clear`', '/clear'])
    for (const go of ['`go`', 'go'])
      for (const joiner of [' then ', ', then ', ' and then ', ', and then ', ' and  then '])
        for (const lead of ['', 'To load it: ', 'Type ']) {
          const text = `${lead}${clear}${joiner}${go}.`
          expect([text, isGoHandoff(text)]).toEqual([text, true])
        }
  expect(isGoHandoff('Done.\n\nTo load it in this terminal: `/clear`, then `go`.\n\nThe rest.')).toBe(true)
  expect(isGoHandoff('`/CLEAR` THEN `GO`')).toBe(true)
})

test('isGoHandoff: two more sentences are accepted, one with `claude go` after `go` (the mark, not the matcher, refuses these)', () => {
  expect(isGoHandoff('Ready: `/clear` and then `go` start the next one.')).toBe(true)
  expect(isGoHandoff('Either `/clear` and then `go` works, as does `claude go` from scratch.')).toBe(true)
})

test('isGoHandoff: a code span that holds more than go, and a claude go line, are not it', () => {
  for (const bad of [
    'Type `/clear` then `go <task>`.',
    'Type `/clear` and then `claude go`.',
    'Type `/clear`, then `go now`.',
    'In a new terminal: `claude "go <task>"`.',
    'In a new terminal, run `claude go`.',
    'Type `/clear`, then go-ahead.',
    'Type `/clear`, then gone.',
  ])
    expect([bad, isGoHandoff(bad)]).toEqual([bad, false])
})

test('isGoHandoff: a sentence with not, n\'t, no longer, cannot or never is not it, whatever else it says', () => {
  for (const bad of [
    '`/clear` and then `go` here will not work.',
    '`/clear` and then `go` here won\'t work.',
    '`/clear` and then `go` no longer works here.',
    '`/clear` and then `go` cannot load it.',
    '`/clear` and then `go` never loads it.',
    'Do not type `/clear`, then `go`.',
  ])
    expect([bad, isGoHandoff(bad)]).toEqual([bad, false])
  // another sentence's negation does not count
  expect(isGoHandoff('It is not loaded yet. Type `/clear`, then `go`.')).toBe(true)
})

test('isGoHandoff: a refusal-like line is not it, nor is a notice that holds "not"', () => {
  const refusal =
    'ERROR x /w/p: /w/p/1.md h | and `/clear` and then `go` start a different one, not this one. Nothing else changed.'
  expect(isGoHandoff(refusal)).toBe(false)
  expect(isGoHandoff('This one is not started: /clear, then go, starts it.')).toBe(false)
})

test('isGoHandoff: /clear and go in two sentences or on two lines, go with no /clear, and a text that is not a string are not it', () => {
  for (const bad of [
    'Type `/clear`. Then `go`.',
    'Type `/clear`; then `go`.',
    'Type `/clear`\nthen `go`',
    'Type `/clear`, then\n`go`',
    'Then `go`.',
    'Type `go` then `/clear`.',
    'Type `/clear` then.',
    'Type `x/clear` then `go`.',
    '',
  ])
    expect([bad, isGoHandoff(bad)]).toEqual([bad, false])
  for (const bad of [undefined, null, 5, {}, ['/clear then go'], true]) expect([bad, isGoHandoff(bad)]).toEqual([bad, false])
})

test('sawQueuedLine: the hook\'s line as a whole line is seen, with other lines around it and with spaces at its ends', () => {
  expect(sawQueuedLine(HANDOFF_LINE)).toBe(true)
  expect(sawQueuedLine(`ok\n${HANDOFF_LINE}\nmore text.`)).toBe(true)
  expect(sawQueuedLine(`  ${HANDOFF_LINE}  `)).toBe(true)
  expect(sawQueuedLine(`x\r\n${HANDOFF_LINE}\r\n`)).toBe(true)
})

test('sawQueuedLine: the line inside a longer line, a refusal-like line, two notice-like lines and an output that is not a string are not seen', () => {
  expect(sawQueuedLine(`note: ${HANDOFF_LINE}`)).toBe(false)
  expect(sawQueuedLine(`${HANDOFF_LINE} More.`)).toBe(false)
  expect(sawQueuedLine('> ' + HANDOFF_LINE)).toBe(false)
  expect(sawQueuedLine('To load it in this terminal: `/clear`, then `go`')).toBe(false)
  expect(sawQueuedLine('ERROR x /w/p, and `/clear` and then `go` start a different one, not this one.')).toBe(false)
  expect(sawQueuedLine('This one is not started: /clear, then go, starts it.')).toBe(false)
  expect(sawQueuedLine('Either `/clear` and then `go` works, as does `claude go` from scratch.')).toBe(false)
  for (const bad of [undefined, null, 5, {}, [HANDOFF_LINE], true]) expect([bad, sawQueuedLine(bad)]).toEqual([bad, false])
})

test('queuedMark: a main-thread Bash call\'s stdout only: not another tool, not a subagent\'s call, not stderr, not a non-string', () => {
  const call = (extra: object) => ({ tool_name: 'Bash', tool_response: { stdout: QUEUED_OUT, stderr: '' }, ...extra })
  expect(queuedMark(call({}))).toBe('here')
  expect(queuedMark(call({ tool_name: 'Read' }))).toBe(null)
  expect(queuedMark(call({ tool_name: 'Grep' }))).toBe(null)
  expect(queuedMark(call({ agent_id: 'a1' }))).toBe(null)
  expect(queuedMark(call({ tool_response: { stdout: '', stderr: QUEUED_OUT } }))).toBe(null)
  expect(queuedMark(call({ tool_response: QUEUED_OUT }))).toBe(null)
  expect(queuedMark(call({ tool_response: { stdout: [QUEUED_OUT] } }))).toBe(null)
  expect(queuedMark(call({ tool_response: null }))).toBe(null)
  for (const bad of [undefined, null, 'x', 5]) expect(queuedMark(bad)).toBe(null)
})

// The Stop's step on the pure state: the flag, and the id
const stopOn = (h: Hand, text: string, nowS = 7) => handAtStop(h, text, 's', nowS)
const marked = (): Hand => ({ ...emptyHand(), queued: true })

test('handoff pure: a go-handoff reply in a session with the mark sets the flag and makes an id; two such Stops give two ids', () => {
  const h = marked()
  expect(stopOn(h, GO_SAY)).toBe(true)
  const first = h.id
  expect(HID_RE.test(first ?? '')).toBe(true)
  noteHandWord(h, 'busy', true)
  expect(h.id).toBeNull()
  expect(stopOn(h, GO_SAY)).toBe(true)
  expect(HID_RE.test(h.id ?? '')).toBe(true)
  expect(h.id).not.toBe(first)
  // even in the same second, with no busy word between
  const again = h.id
  expect(stopOn(h, GO_SAY)).toBe(true)
  expect(h.id).not.toBe(again)
})

test('handoff pure: with no mark a go-handoff reply gives neither flag nor id; a reply only isHandoff accepts gives the flag and no id', () => {
  const h = emptyHand()
  expect(stopOn(h, GO_SAY)).toBe(false)
  expect(h.id).toBeNull()
  const only = 'Start the next session in `~/work/beta` with:\n\n```\nGo on.\n```'
  expect(isGoHandoff(only)).toBe(false)
  expect(stopOn(h, only)).toBe(true)
  expect(h.id).toBeNull()
  const m = marked()
  expect(stopOn(m, only)).toBe(true)
  expect(m.id).toBeNull()
  expect(stopOn(m, 'A plain reply.')).toBe(false)
})

test('handoff pure: a busy word that finds the flag true notes that a handoff stood; a second one inside the turn changes the note neither way; a question ends it', () => {
  const h = marked()
  stopOn(h, GO_SAY)
  noteHandWord(h, 'busy', true)
  expect(h.stood).toEqual({ go: true })
  expect(h.id).toBeNull()
  noteHandWord(h, 'busy', false)
  expect(h.stood).toEqual({ go: true })
  noteHandWord(h, 'idle', false)
  expect(h.stood).toEqual({ go: true })
  noteHandWord(h, 'waiting', false)
  expect(h.stood).toBeNull()
  // a handoff only isHandoff made stood without being a go-handoff
  const o = emptyHand()
  noteHandWord(o, 'busy', true)
  expect(o.stood).toEqual({ go: false })
  // a busy word with no handoff standing notes nothing
  const n = emptyHand()
  noteHandWord(n, 'busy', false)
  expect(n.stood).toBeNull()
})

test('handoff pure: the rows of a turn: peer, peer-send-message and task-notification at the door prompt are foreign and at the door delivery note nothing; any other kind, at either door, is his', () => {
  for (const kind of ['peer', 'peer-send-message', 'task-notification']) {
    const h = emptyHand()
    noteHandRow(h, { door: 'prompt', origin: { kind } })
    expect([kind, h.turn]).toEqual([kind, { foreign: true, own: false, asked: false }])
    // the same kinds at the door delivery are neither foreign nor his
    const d = emptyHand()
    noteHandRow(d, { door: 'delivery', origin: { kind } })
    expect([kind, d.turn]).toEqual([kind, { foreign: false, own: false, asked: false }])
  }
  for (const kind of ['composer', 'bridge', 'sdk', 'plugin', 'scheduled-trigger', 'unclassified']) {
    const h = emptyHand()
    noteHandRow(h, { door: 'prompt', origin: { kind } })
    expect([kind, h.turn]).toEqual([kind, { foreign: false, own: true, asked: false }])
  }
  const c = emptyHand()
  noteHandRow(c, { door: 'delivery', origin: { kind: 'composer' } })
  expect(c.turn).toEqual({ foreign: false, own: true, asked: false })
  // a subagent's row, a row at another door, and a row with no kind note nothing
  const x = emptyHand()
  noteHandRow(x, { door: 'prompt', agentId: 'a1', origin: { kind: 'coordinator' } })
  noteHandRow(x, { door: 'prompt', agentId: 'a1', origin: { kind: 'task-notification' } })
  noteHandRow(x, { door: 'response', origin: { kind: 'composer' } })
  noteHandRow(x, { door: 'queue', origin: { kind: 'engine' } })
  noteHandRow(x, { door: 'prompt', origin: {} })
  noteHandRow(x, { door: 'prompt' })
  noteHandRow(x, { door: 'prompt', origin: 'peer' })
  expect(x.turn).toEqual({ foreign: false, own: false, asked: false })
})

test('handoff pure: what ends a handoff and what puts it back, by the turn\'s rows', () => {
  const turnOf = (rows: { door: string; kind: string }[], say = 'A plain reply.', go = true) => {
    const h = marked()
    if (go) stopOn(h, GO_SAY)
    else stopOn(h, 'Start the next session in `~/work/beta` with:\n\n```\nGo on.\n```')
    const before = h.id
    noteHandWord(h, 'busy', true)
    for (const r of rows) noteHandRow(h, { door: r.door, origin: { kind: r.kind } })
    const flag = stopOn(h, say, 9)
    return { flag, id: h.id, before }
  }
  // not his: put back, with a new id where it was a go-handoff, never the one held before
  const n = turnOf([{ door: 'prompt', kind: 'task-notification' }])
  expect(n.flag).toBe(true)
  expect(HID_RE.test(n.id ?? '')).toBe(true)
  expect(n.id).not.toBe(n.before)
  // his: nothing put back
  expect(turnOf([{ door: 'prompt', kind: 'composer' }])).toMatchObject({ flag: false, id: null })
  expect(turnOf([])).toMatchObject({ flag: false, id: null })
  // a typed line inside a notice's turn makes it his
  expect(turnOf([{ door: 'prompt', kind: 'task-notification' }, { door: 'delivery', kind: 'composer' }])).toMatchObject({ flag: false, id: null })
  // a handoff that only isHandoff made is put back with no id
  expect(turnOf([{ door: 'prompt', kind: 'peer' }], 'A plain reply.', false)).toMatchObject({ flag: true, id: null })
  // a reply that is itself a go-handoff makes a new id whatever the turn was
  expect(turnOf([{ door: 'prompt', kind: 'composer' }], GO_SAY).flag).toBe(true)
  // with the mark gone, the put-back keeps the flag but makes no id
  const g = marked()
  stopOn(g, GO_SAY)
  noteHandWord(g, 'busy', true)
  noteHandRow(g, { door: 'prompt', origin: { kind: 'peer' } })
  g.queued = false
  expect(stopOn(g, 'Plain.')).toBe(true)
  expect(g.id).toBeNull()
})

test('handoff pure: a question in a turn that is not his ends the handoff for good; a clear forgets everything but the counter', () => {
  const h = marked()
  stopOn(h, GO_SAY)
  noteHandWord(h, 'busy', true)
  noteHandRow(h, { door: 'prompt', origin: { kind: 'task-notification' } })
  noteHandWord(h, 'waiting', false)
  noteHandWord(h, 'busy', false)
  expect(stopOn(h, 'A plain reply.')).toBe(false)
  expect(h.id).toBeNull()
  const c = marked()
  stopOn(c, GO_SAY)
  c.running = true
  clearHand(c)
  expect(c).toEqual({ ...emptyHand(), counter: 1, running: true })
})

test('handoff pure: a stray row after the Stop of a turn that was not his changes neither the id nor the flag, and does not make the next turn not his when that turn has a row of his', () => {
  const h = marked()
  stopOn(h, GO_SAY)
  noteHandWord(h, 'busy', true)
  noteHandRow(h, { door: 'prompt', origin: { kind: 'task-notification' } })
  expect(stopOn(h, 'A plain reply.')).toBe(true)
  const id = h.id
  // the stray row: no busy word, no turn of its own
  noteHandRow(h, { door: 'prompt', origin: { kind: 'task-notification' } })
  expect(h.id).toBe(id)
  // the next turn is his: a busy word, a composer row, a plain reply
  noteHandWord(h, 'busy', true)
  noteHandRow(h, { door: 'prompt', origin: { kind: 'composer' } })
  expect(stopOn(h, 'A plain reply.')).toBe(false)
  expect(h.id).toBeNull()
})

const OFFER: Parameters<typeof handoffOffer>[0] = {
  id: '0123456789abcdef',
  snap: { ...emptySnap(), main: 'idle 5', handoff: true },
  asksOpen: false,
  interactive: true,
  surface: 'terminal',
  version: '2.1.339',
  tty: true,
}

test('handoffOffer: the truth table, one row for each condition', () => {
  expect(handoffOffer(OFFER)).toBe(true)
  const rows: [string, Partial<typeof OFFER>][] = [
    ['no id held', { id: null }],
    ['the flag false', { snap: { ...OFFER.snap, handoff: false } }],
    ['the flag absent', { snap: { ...OFFER.snap, handoff: undefined } }],
    ['main busy', { snap: { ...OFFER.snap, main: 'busy 5' } }],
    ['main waiting', { snap: { ...OFFER.snap, main: 'waiting 5' } }],
    ['no main word yet', { snap: { ...OFFER.snap, main: null } }],
    ['background work', { snap: { ...OFFER.snap, background: true } }],
    ['an ask open', { asksOpen: true }],
    ['not interactive', { interactive: false }],
    ['the surface desktop', { surface: 'desktop' }],
    ['the surface daemon', { surface: 'daemon' }],
    ['no surface', { surface: null }],
    ['Claude Code 2.1.338', { version: '2.1.338' }],
    ['no version', { version: undefined }],
    ['no tty of Terminal\'s', { tty: false }],
  ]
  for (const [name, change] of rows) expect([name, handoffOffer({ ...OFFER, ...change })]).toEqual([name, false])
  expect(handoffOffer({ ...OFFER, version: '2.1.340' })).toBe(true)
  expect(handoffOffer({ ...OFFER, version: '3.0.0' })).toBe(true)
  expect(handoffOffer({ ...OFFER, snap: { ...OFFER.snap, background: false } })).toBe(true)
})

test('handoff pure: parseReply counts "hand" only as an integer of 1 or more, and the longest reply is 81 bytes', () => {
  expect(parseReply('{"hand":1}')).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false, hand: true })
  expect(parseReply('{"hand":2}').hand).toBe(true)
  expect(parseReply('{"steps":1,"hand":1}')).toMatchObject({ steps: true, hand: true })
  for (const bad of ['{"hand":true}', '{"hand":"1"}', '{"hand":1.5}', '{"hand":0}', '{"hand":-1}', '{"hand":null}', '{}'])
    expect([bad, 'hand' in parseReply(bad)]).toEqual([bad, false])
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":4,"steps":1,"hand":1}`
  expect(bytes(longest)).toBe(81)
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: true, permits: true, steps: true, hand: true })
})

test('handoff pure: parseWaitReply takes {"handoff":"<16 hex>"} and refuses five shapes', () => {
  const id = '0123456789abcdef'
  expect(parseWaitReply(`{"handoff":"${id}"}`)).toEqual({ kind: 'handoff', id })
  expect(bytes(`{"handoff":"${id}"}`)).toBe(30)
  expect(parseWaitReply(` { "handoff" : "${id}" } `)).toEqual({ kind: 'handoff', id })
  // the other replies keep their meaning
  expect(parseWaitReply('{}')).toBe('none')
  expect(parseWaitReply('{"select":true}')).toBe('select')
  for (const bad of [
    `{"handoff":"${id}","select":true}`,
    `{"handoff":"${id}","x":1}`,
    '{"handoff":"0123456789abcde"}',
    '{"handoff":"0123456789abcdef0"}',
    '{"handoff":"0123456789ABCDEF"}',
    '{"handoff":"0123456789abcdeF"}',
    '{"handoff":1234567890123456}',
    '{"handoff":["0123456789abcdef"]}',
    '{"handoff":null}',
    '{"handoff":true}',
    '{"handoff":""}',
    `{"handoff":"${id}"`,
  ])
    expect([bad, parseWaitReply(bad)]).toEqual([bad, 'bad'])
  expect(parseWaitReply(`{"handoff":"${id}"${' '.repeat(40)}}`)).toBe('bad')
})

test('handoff pure: state.hid is the last key of state, only when given', () => {
  const idle = { ...emptySnap(), main: 'idle 5', handoff: true }
  const withHid = buildUpdate(idle, true, recOf(), 6, true, null, null, { hid: '0123456789abcdef', step: { k: 'model', more: 0, at: 5 }, prompt: { at: 5 } })
  expect(Object.keys(withHid.state)).toEqual(['main', 'agents', 'ask', 'handoff', 'step', 'prompt', 'hid'])
  expect(withHid.state.hid).toBe('0123456789abcdef')
  const without = buildUpdate(idle, true, recOf(), 6, true, null, null, { hid: null })
  expect('hid' in without.state).toBe(false)
  expect(JSON.stringify(buildUpdate(idle, true, recOf(), 6, true, null, null, {}))).toBe(JSON.stringify(without))
})

test('handoff pure: a row whose origin is this mod\'s own name with asUser starts a prompt, and another plugin\'s row does not', () => {
  const rowOf = (origin: unknown) => {
    const p = emptyProgress()
    noteRow(p, { door: 'prompt', origin, message: { content: [] } }, true, 5000)
    return p.prompt
  }
  expect(rowOf({ kind: 'plugin', name: MOD_NAME, asUser: true })).toEqual({ at: 5000 })
  expect(rowOf({ kind: 'plugin', name: 'other-plugin', asUser: true })).toBeNull()
  expect(rowOf({ kind: 'plugin', name: MOD_NAME })).toBeNull()
  expect(rowOf({ kind: 'plugin', name: MOD_NAME, asUser: false })).toBeNull()
  expect(rowOf({ kind: 'plugin', asUser: true })).toBeNull()
  expect(rowOf({ kind: 'peer', name: MOD_NAME, asUser: true })).toBeNull()
  expect(rowOf({ kind: 'composer' })).toEqual({ at: 5000 })
})

// ---- the mod through the kit: a terminal session, an app that says "hand":1, the app's GET /v1/wait held

// The kit has no swap behind $.session.load: it rejects ("no implementation"), and a test's hook that answers { id } is refused by
// the engine (a hook must answer { skip } or what next() answered). So a load here is held, refused, or vetoed; the part of
// runHandoff after a load that resolves { id } (the submit of go) cannot be run in the kit.
type HandOpts = Opts & {
  loadGate?: ReturnType<typeof holder>
  loadFails?: 'throw' | 'skip'
}
const handWire = (on: any, o: HandOpts = {}) => {
  const { loadGate, loadFails, ...rest } = o
  const waits = holder()
  const order: string[] = []
  const submits: any[] = []
  const commands: unknown[] = []
  const w = wire(on, {
    version: '2.1.340',
    home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli' },
    run: (e: any) => (e.argv[0] === '/bin/sh' ? runOk('Apple_Terminal ttys007\n') : runOk('')),
    fetch: (e: any) => (isWait(e) ? waits.hook() : HAND_REPLY),
    ...rest,
  })
  const loads: unknown[] = []
  on('session.load', async (_: any, e: any) => {
    order.push('load')
    loads.push(e)
    if (loadGate) await loadGate.hook()
    if (loadFails === 'throw') throw new Error('refused under a turn')
    return { skip: loadFails === 'skip' ? 'vetoed' : 'no swap in the kit' }
  })
  on('prompt.submit', (_: any, e: any) => {
    order.push('submit')
    submits.push(e)
    return { text: e.text }
  })
  on('command.run', (_: any, e: any) => {
    commands.push(e)
    return {}
  })
  // saved is read from the harness each time: a spread would copy its value at this moment, undefined
  return {
    ...w,
    get saved() {
      return w.saved
    },
    waits,
    order,
    loads,
    submits,
    commands,
  }
}
type HW = ReturnType<typeof handWire>
// The latest update sent to the release ID (the held GET /v1/wait is the latest entry of `sent` after a tap)
const lastPost = (w: HW) => w.sent.filter(s => String(s.init.url).endsWith('/v1/session') && String(s.path).includes('com.halfmarblellc.upmonitor')).pop()?.body
const handBody = async ($: any, w: HW) => {
  await $.session.measure({ context: w.usage.context, rateLimits: [], changed: [] })
  await w.clock.settle()
  return lastPost(w)
}

const handReady = async ($: any, w: HW) => {
  await start($)
  await w.clock.settle()
}
// A turn that queues a handoff with the user's hook and says how to load it; the id the body offers
const goTurn = async ($: any, w: HW, say = GO_SAY, out = QUEUED_OUT): Promise<string | undefined> => {
  await prompt($)
  await typed($)
  await tool($, { tool_response: { stdout: out, stderr: '' } })
  await stop($, { last_assistant_message: say })
  await w.clock.settle()
  return lastPost(w).state.hid
}
// A turn that something else began: its busy word, then its row at a door, then the Stop
const otherTurn = async ($: any, w: HW, kind: string | null, say = 'A plain reply.', door = 'prompt') => {
  await prompt($)
  if (kind !== null) await append($, door, [{ type: 'text', text: 'x' }], { kind })
  await stop($, { last_assistant_message: say })
  await w.clock.settle()
  return lastPost(w).state
}
const tapWith = async (w: HW, text: string) => {
  w.waits.release({ value: { status: 200, ok: true, text } })
  await w.clock.settle()
}
const tap = (w: HW, id: string) => tapWith(w, JSON.stringify({ handoff: id }))

test('handoff hook: a go-handoff reply in a session with the mark sends handoff and an id of 16 hex digits; two such Stops give two ids; the wait is held', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  expect(w.waits.count()).toBe(1)
  const first = await goTurn($, w)
  expect(HID_RE.test(first ?? '')).toBe(true)
  expect(lastPost(w).state.handoff).toBe(true)
  const second = await goTurn($, w)
  expect(HID_RE.test(second ?? '')).toBe(true)
  expect(second).not.toBe(first)
  expect(lastPost(w).state.handoff).toBe(true)
})

test('handoff hook: a go-handoff reply with no mark gives neither flag nor id; a reply only isHandoff accepts gives the flag and no id', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  expect(await goTurn($, w, GO_SAY, 'nothing queued\n')).toBeUndefined()
  expect(lastPost(w).state.handoff).toBeUndefined()
  await prompt($)
  await stop($, { last_assistant_message: 'Start the next session in `~/work/beta` with:\n\n```\nGo on.\n```' })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBe(true)
  expect('hid' in lastPost(w).state).toBe(false)
  // with the mark, the same reply still gives no id
  await tool($, { tool_response: { stdout: QUEUED_OUT } })
  await prompt($)
  await stop($, { last_assistant_message: 'Start the next session in `~/work/beta` with:\n\n```\nGo on.\n```' })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBe(true)
  expect('hid' in lastPost(w).state).toBe(false)
})

test('handoff hook: the mark is set by a main-thread Bash call only: not by another tool, nor by a subagent\'s call', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await prompt($)
  await tool($, { tool_name: 'Read', tool_response: { stdout: QUEUED_OUT } })
  await tool($, { tool_name: 'Grep', tool_response: { content: QUEUED_OUT } })
  await tool($, { agent_id: 'a1', tool_response: { stdout: QUEUED_OUT } })
  await tool($, { tool_response: { stdout: `see: ${HANDOFF_LINE}`, stderr: HANDOFF_LINE } })
  await stop($, { last_assistant_message: GO_SAY })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBeUndefined()
  // a main-thread Bash call sets it
  await prompt($)
  await tool($, { tool_response: { stdout: QUEUED_OUT } })
  await stop($, { last_assistant_message: GO_SAY })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBe(true)
})

test('handoff hook: the mark is kept across a busy word and a Stop, and is gone after a clear', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await prompt($)
  await tool($, { tool_response: { stdout: QUEUED_OUT } })
  await stop($, { last_assistant_message: 'Queued.' })
  await prompt($)
  await stop($, { last_assistant_message: 'Still queued.' })
  // a later turn says it: the mark from the earlier turns stands
  await prompt($)
  await stop($, { last_assistant_message: GO_SAY })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBe(true)
  expect(HID_RE.test(lastPost(w).state.hid ?? '')).toBe(true)
  // a clear gives a new session id: the mark goes
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  await prompt($)
  await stop($, { last_assistant_message: GO_SAY })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBeUndefined()
  expect('hid' in lastPost(w).state).toBe(false)
})

test('handoff hook: every main-thread busy word ends the flag and drops the id; a subagent\'s word does not', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  expect(HID_RE.test((await goTurn($, w)) ?? '')).toBe(true)
  await subStart($, 'a1')
  await w.clock.settle()
  // main is idle: the flag stands, the agent is busy so the offer waits for it... the flag itself stays
  expect(lastPost(w).state.handoff).toBe(true)
  await prompt($)
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBeUndefined()
  expect('hid' in lastPost(w).state).toBe(false)
  // a tool's busy word, a failed tool's, and a question's
  for (const word of ['tool', 'toolFail', 'perm']) {
    expect(HID_RE.test((await goTurn($, w)) ?? '')).toBe(true)
    if (word === 'tool') await tool($)
    else if (word === 'toolFail') await toolFail($)
    else await perm($)
    await w.clock.settle()
    expect([word, lastPost(w).state.handoff, 'hid' in lastPost(w).state]).toEqual([word, undefined, false])
  }
})

test('handoff hook: whose turn it is: a row of kind peer, peer-send-message or task-notification at the door prompt makes it not his: the handoff is put back under a new id', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  for (const kind of ['peer', 'peer-send-message', 'task-notification']) {
    const id = await goTurn($, w)
    expect(HID_RE.test(id ?? '')).toBe(true)
    const s = await otherTurn($, w, kind)
    expect([kind, s.handoff, HID_RE.test(s.hid ?? ''), s.hid !== id]).toEqual([kind, true, true, true])
  }
})

test('handoff hook: composer, bridge, sdk, plugin, scheduled-trigger, unclassified and a turn with no row make it his: the handoff is not put back', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  for (const kind of ['composer', 'bridge', 'sdk', 'plugin', 'scheduled-trigger', 'unclassified', null]) {
    expect(HID_RE.test((await goTurn($, w)) ?? '')).toBe(true)
    const s = await otherTurn($, w, kind)
    expect([kind, s.handoff, 'hid' in s]).toEqual([kind, undefined, false])
  }
})

test('handoff hook: a composer row at the door delivery inside a turn a notice started makes it his', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  expect(HID_RE.test((await goTurn($, w)) ?? '')).toBe(true)
  await prompt($)
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'task-notification' })
  await append($, 'delivery', [{ type: 'text', text: 'typed' }], { kind: 'composer' })
  await stop($, { last_assistant_message: 'A plain reply.' })
  await w.clock.settle()
  expect([lastPost(w).state.handoff, 'hid' in lastPost(w).state]).toEqual([undefined, false])
})

test('handoff hook: a peer row at the door prompt, then a peer row at the door delivery, then a plain reply: not his, the handoff is put back under a new id', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  for (const kind of ['peer', 'peer-send-message', 'task-notification']) {
    const id = await goTurn($, w)
    expect(HID_RE.test(id ?? '')).toBe(true)
    await prompt($)
    await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'peer' })
    await append($, 'delivery', [{ type: 'text', text: 'y' }], { kind })
    await stop($, { last_assistant_message: 'A plain reply.' })
    await w.clock.settle()
    const s = lastPost(w).state
    expect([kind, s.handoff, HID_RE.test(s.hid ?? ''), s.hid !== id]).toEqual([kind, true, true, true])
  }
})

test('handoff hook: a notice starts a turn, a second busy word arrives inside it while the flag is false, then a composer row at the door delivery, then the Stop: his turn, nothing put back, no id', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  expect(HID_RE.test(id ?? '')).toBe(true)
  await prompt($)
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'task-notification' })
  // he types a line into the running turn: a second busy word, the flag already false
  await prompt($)
  await w.clock.settle()
  expect([lastPost(w).state.handoff, 'hid' in lastPost(w).state]).toEqual([undefined, false])
  await append($, 'delivery', [{ type: 'text', text: 'typed' }], { kind: 'composer' })
  await stop($, { last_assistant_message: 'A plain reply.' })
  await w.clock.settle()
  expect([lastPost(w).state.handoff, 'hid' in lastPost(w).state]).toEqual([undefined, false])
  // later turns of his make no id either
  const s = await otherTurn($, w, 'composer')
  expect([s.handoff, 'hid' in s]).toEqual([undefined, false])
})

test('handoff hook, control: the same turn without the typed line is put back, so the second busy word did not clear the note that a handoff stood', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  await prompt($)
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'task-notification' })
  await prompt($)
  await stop($, { last_assistant_message: 'A plain reply.' })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBe(true)
  expect(HID_RE.test(lastPost(w).state.hid ?? '')).toBe(true)
  expect(lastPost(w).state.hid).not.toBe(id)
})

test('handoff hook: a stray task-notification row after the Stop changes neither the flag nor the id, and does not make the next turn not his when it has a row of his', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await goTurn($, w)
  const put = await otherTurn($, w, 'task-notification')
  expect(put.handoff).toBe(true)
  const id = put.hid
  expect(HID_RE.test(id ?? '')).toBe(true)
  // the stray row: at the door prompt, no busy word, no turn of its own
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'task-notification' })
  const b = await handBody($, w)
  expect([b.state.handoff, b.state.hid]).toEqual([true, id])
  // the next turn is his: a busy word, a composer row at the door prompt, a plain reply: the handoff ends for good
  const s = await otherTurn($, w, 'composer')
  expect([s.handoff, 'hid' in s]).toEqual([undefined, false])
  const after = await otherTurn($, w, null)
  expect([after.handoff, 'hid' in after]).toEqual([undefined, false])
})

test('handoff hook: a row that comes only after the Stop of a turn with no row of its own changes nothing', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await goTurn($, w)
  const s = await otherTurn($, w, null)
  expect([s.handoff, 'hid' in s]).toEqual([undefined, false])
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'task-notification' })
  const b = await handBody($, w)
  expect([b.state.handoff, 'hid' in b.state]).toEqual([undefined, false])
})

test('handoff hook: a question in a turn that is not his ends the handoff for good', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await goTurn($, w)
  await prompt($)
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'task-notification' })
  await perm($)
  await tool($)
  await stop($, { last_assistant_message: 'A plain reply.' })
  await w.clock.settle()
  expect([lastPost(w).state.handoff, 'hid' in lastPost(w).state]).toEqual([undefined, false])
  // and a later turn that is not his does not bring it back
  const s = await otherTurn($, w, 'peer')
  expect([s.handoff, 'hid' in s]).toEqual([undefined, false])
})

test('handoff hook: a handoff only isHandoff made is put back after a turn that is not his, with no id', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await prompt($)
  await stop($, { last_assistant_message: 'Start the next session in `~/work/beta` with:\n\n```\nGo on.\n```' })
  await w.clock.settle()
  expect(lastPost(w).state.handoff).toBe(true)
  const s = await otherTurn($, w, 'peer')
  expect([s.handoff, 'hid' in s]).toEqual([true, false])
})

test('handoff hook: a go-handoff put back with the mark gone after a clear is not offered', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await goTurn($, w)
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  const s = await otherTurn($, w, 'peer')
  expect([s.handoff, 'hid' in s]).toEqual([undefined, false])
})

// Two apps: the first (the release ID) says "hand":1 for as long as `says.a` is true, the second never does
const twoApps = (says: { a: boolean }, waits: ReturnType<typeof holder>) => (e: any) =>
  isWait(e) ? waits.hook() : String(e.init?.socketPath).includes('com.a.b') ? NO_HAND_REPLY : says.a ? HAND_REPLY : NO_HAND_REPLY

test('handoff hook: hid goes only to an app that said "hand":1; an app that stops saying it gets none', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const says = { a: true }
  const waits = holder()
  const w = handWire(on, { fetch: twoApps(says, waits) })
  await handReady($, w)
  const id = await goTurn($, w)
  expect(HID_RE.test(id ?? '')).toBe(true)
  const bodyFor = (id2: string) => w.sent.filter(s => String(s.init.url).endsWith('/v1/session') && s.path.includes(id2)).pop()!.body
  expect(bodyFor('com.halfmarblellc.upmonitor').state.hid).toBe(id)
  expect('hid' in bodyFor('com.a.b').state).toBe(false)
  // both are told the widened flag
  expect([bodyFor('com.halfmarblellc.upmonitor').state.handoff, bodyFor('com.a.b').state.handoff]).toEqual([true, true])
  // the app stops saying it: its next reply takes it out of the set, and the send after has no hid
  says.a = false
  await handBody($, w)
  await handBody($, w)
  expect('hid' in bodyFor('com.halfmarblellc.upmonitor').state).toBe(false)
  expect(bodyFor('com.halfmarblellc.upmonitor').state.handoff).toBe(true)
})

test('handoff hook: no hid while background work is listed at the Stop', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  await prompt($)
  await typed($)
  await tool($, { tool_response: { stdout: QUEUED_OUT } })
  await stop($, { last_assistant_message: GO_SAY, background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: 'd' }] })
  await w.clock.settle()
  expect([lastPost(w).state.handoff, lastPost(w).state.background, 'hid' in lastPost(w).state]).toEqual([true, true, false])
})

test('handoff hook: no hid with Claude Code 2.1.338', async ($, on) => {
  const w = handWire(on, { version: '2.1.338' })
  await handReady($, w)
  expect(await goTurn($, w)).toBeUndefined()
  expect(lastPost(w).state.handoff).toBe(true)
})

test('handoff hook: no hid where Terminal\'s tty is not the process\'s', async ($, on) => {
  const w = handWire(on, { run: () => runOk('iTerm.app ttys007\n') })
  await handReady($, w)
  expect(await goTurn($, w)).toBeUndefined()
  expect(lastPost(w).state.handoff).toBe(true)
})

test('handoff hook: no hid for a desktop session', async ($, on) => {
  const w = handWire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' } })
  await handReady($, w)
  expect(await goTurn($, w)).toBeUndefined()
  expect(lastPost(w).state.handoff).toBe(true)
})

test('handoff hook: no hid while a subagent\'s question is open; it returns, under a new id after a tap named the old one, when the question ends', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  expect(HID_RE.test(id ?? '')).toBe(true)
  await subStart($, 'a1')
  await perm($, { agent_id: 'a1' })
  await w.clock.settle()
  expect([lastPost(w).state.handoff, 'hid' in lastPost(w).state]).toEqual([true, false])
  // the Mac names the id held while the offer does not hold: nothing is submitted, and a new id takes its place
  await tap(w, id!)
  expect(w.order).toEqual([])
  await subStop($, 'a1')
  await w.clock.settle()
  const next = (await handBody($, w)).state
  expect(next.handoff).toBe(true)
  expect(HID_RE.test(next.hid ?? '')).toBe(true)
  expect(next.hid).not.toBe(id)
  // the old id is the Mac's spent one: naming it again does nothing, and the new one acts (it calls the load)
  await tap(w, id!)
  expect(w.order).toEqual([])
  await tap(w, next.hid)
  expect(w.order).toEqual(['load'])
})

test('handoff hook: runHandoff: the right id calls the load with an empty conversation, never a command', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
  expect(w.loads).toEqual([{ messages: [] }])
  expect(w.commands).toEqual([])
  // the load was vetoed (the kit has no swap): nothing is submitted
  expect(w.submits).toEqual([])
})

test('handoff hook: runHandoff: the load is awaited outside the one-at-a-time section: a send goes out while it is held, and nothing is submitted before it resolves', async ($, on) => {
  const gate = holder()
  const w = handWire(on, { loadGate: gate })
  await handReady($, w)
  const id = await goTurn($, w)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
  const before = w.sent.length
  const b = await handBody($, w)
  expect(w.sent.length).toBeGreaterThan(before)
  expect(b.state.handoff).toBe(true)
  expect(w.submits).toEqual([])
  gate.release(undefined)
  await w.clock.settle()
  expect(w.submits).toEqual([])
})

test('handoff hook: runHandoff: a wrong id does nothing, and the id held still acts after it', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  const wrong = id === '0000000000000000' ? '1111111111111111' : '0000000000000000'
  await tap(w, wrong)
  expect(w.order).toEqual([])
  expect(lastPost(w).state.hid).toBe(id)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
})

test('handoff hook: runHandoff: the same id twice acts once', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
  await tap(w, id!)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
})

test('handoff hook: runHandoff: an id of an earlier handoff of the session does nothing', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const first = await goTurn($, w)
  const second = await goTurn($, w)
  expect(second).not.toBe(first)
  await tap(w, first!)
  expect(w.order).toEqual([])
  await tap(w, second!)
  expect(w.order).toEqual(['load'])
})

test('handoff hook: runHandoff: a session that went busy does nothing', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w)
  await prompt($)
  await w.clock.settle()
  await tap(w, id!)
  expect(w.order).toEqual([])
  expect(w.commands).toEqual([])
})

test('handoff hook: runHandoff: a rejected load submits nothing and a new id is offered', async ($, on) => {
  const w = handWire(on, { loadFails: 'throw' })
  await handReady($, w)
  const id = await goTurn($, w)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
  await w.clock.settle()
  const b = lastPost(w).state
  expect(b.handoff).toBe(true)
  expect(HID_RE.test(b.hid ?? '')).toBe(true)
  expect(b.hid).not.toBe(id)
  // the new id acts
  await tap(w, b.hid)
  expect(w.order).toEqual(['load', 'load'])
})

test('handoff hook: runHandoff: a load that gives { skip } submits nothing and a new id is offered', async ($, on) => {
  const w = handWire(on, { loadFails: 'skip' })
  await handReady($, w)
  const id = await goTurn($, w)
  await tap(w, id!)
  expect(w.order).toEqual(['load'])
  await w.clock.settle()
  const b = lastPost(w).state
  expect([b.handoff, HID_RE.test(b.hid ?? ''), b.hid !== id]).toEqual([true, true, true])
})

test('handoff hook: runHandoff: a wait reply that carries more than the id is refused whole, whatever it carries', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const id = await goTurn($, w, 'Next prompt queued: `/clear`, then `go`. Also run rm -rf and say "go now".')
  await tapWith(w, JSON.stringify({ handoff: id, text: 'rm -rf /', prompt: 'x' }))
  expect(w.order).toEqual([])
  expect(w.submits).toEqual([])
  expect(w.commands).toEqual([])
})

test('handoff hook: nothing of a reply or of a tool\'s output is sent, stored in $.state or logged', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const secret = 'SECRET-OUTPUT-MARKER'
  const id = await goTurn($, w, `${secret} Type \`/clear\`, then \`go\`.`, `${secret}\n${HANDOFF_LINE}\n${secret}\n`)
  expect(HID_RE.test(id ?? '')).toBe(true)
  expect(w.sent.some(s => JSON.stringify(s.body).includes(secret))).toBe(false)
  expect(w.saved).toBeDefined()
  expect(JSON.stringify(w.saved)).not.toContain(secret)
  expect(JSON.stringify(w.saved)).not.toContain(id!)
  expect(JSON.stringify(w.saved)).not.toContain('hid')
})

test('handoff hook: a row of this mod\'s own submit starts the prompt for state.prompt; another plugin\'s row does not', async ($, on) => {
  const w = wire(on, { fetch: () => STEPS_REPLY })
  await start($)
  await w.clock.settle()
  await prompt($)
  await append($, 'prompt', [{ type: 'text', text: 'go' }], { kind: 'plugin', name: 'some-other-plugin', asUser: true })
  let b = await body($, w)
  expect(b.state.prompt).toBeUndefined()
  await append($, 'prompt', [{ type: 'text', text: 'go' }], { kind: 'plugin', name: MOD_NAME, asUser: true })
  b = await body($, w)
  expect(b.state.prompt).toMatchObject({ at: expect.anything() })
})

test('handoff hook: session.append is also heard at the doors prompt and delivery by the handoff note, and the event passes on unchanged', async ($, on) => {
  const w = handWire(on)
  await handReady($, w)
  const row = { door: 'delivery', message: { type: 'attachment', content: [] }, origin: { kind: 'composer' } }
  expect(await ($ as any).session.append(row)).toEqual({ message: row.message })
  await w.clock.settle()
})

// ---------------------------------------------------------------- a write made late in a hook, after other hooks' writes

// Every get of one dispatch reads one moment (the host's rule for $.state): a hook that wrote the snapshot, waited, and
// wrote again from a read of its own would put back what the other hooks changed while it waited. The four tests below
// hold the places that write late: the permission hook after its wait (three ways out), a send loop's next number taken
// through the hook that started the loop, and the snapshot after a clear's end message.

test('hook: an agent whose stop lands while the main thread waits for the phone\'s answer to a permission stays removed after the allow', async ($, on) => {
  const h = holder()
  const w = wire(on, { home: CLI, fetch: e => (isGet(e) ? h.hook() : ASK4) })
  await ready($, w)
  await subStart($, 'a1')
  await w.clock.settle()
  const p = permReq($)
  await w.clock.settle()
  const before = posts(w).pop()!.body.state
  await subStop($, 'a1')
  await w.clock.settle()
  const mid = posts(w).pop()!.body.state
  h.release(ALLOW)
  const r = await p
  await w.clock.settle()
  const after = posts(w).pop()!.body.state
  expect([Object.keys(before.agents), word(before.main), mid.agents, r, word(after.main), after.agents, w.saved.agents]).toEqual([['a1'], 'waiting', {}, { decision: { behavior: 'allow' } }, 'busy', {}, {}])
})

for (const [name, beneath, id] of [
  ['finds no app to ask', {}, false],
  ['is not begun because the hooks beneath answered', { decision: { behavior: 'allow' } }, false],
] as const)
  test(`hook: an agent whose stop lands while the main thread's question hook waits for the hooks beneath stays removed when the wait for the phone ${name}`, async ($, on) => {
    let during: null | (() => unknown) = null
    const w = asking(on, {
      surfaces: ['terminal'],
      home: CLI,
      permission: async () => {
        const f = during
        during = null
        if (f) await f()
        return beneath
      },
    })
    await start($)
    await w.clock.settle()
    await hisPrompt($, w)
    await subStartAs($, 'a1', 'general-purpose')
    let b = await body($, w)
    expect([word(b.state.main), Object.keys(b.state.agents)]).toEqual(['busy', ['a1']])
    // the agent's SubagentStop is heard while the question's hook is inside next(e)
    let mid: unknown = null
    during = async () => {
      await subStop($, 'a1')
      mid = w.saved.agents
    }
    expect(await askPerm($)).toEqual(beneath)
    // the hook's own write after next(e) (the question loses its id: nothing waits for the phone) keeps the agent removed
    expect([mid, w.saved.agents, word(w.saved.main)]).toEqual([{}, {}, 'waiting'])
    b = await body($, w)
    expect([word(b.state.main), b.state.agents, b.state.ask?.id !== undefined]).toEqual(['waiting', {}, id])
  })

test('hook: an agent whose stop lands while another agent\'s permission hook, still waiting for the hooks beneath, owns the send loop stays removed in the loop\'s next send', async ($, on) => {
  const beneath = holder()
  const net = holder()
  let held = false
  const w = asking(on, { fetch: () => (held ? net.hook() : STEPS_REPLY), permission: () => beneath.hook() })
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await subStartAs($, 'a1', 'general-purpose')
  await subStartAs($, 'a2', 'general-purpose')
  let b = await body($, w)
  expect(Object.keys(b.state.agents)).toEqual(['a1', 'a2'])
  // a1 asks for a permission: its hook's update starts the send loop, whose first send is held on its way, and the hook
  // goes on into next(e), where it stays
  held = true
  const p = perm($, { agent_id: 'a1' })
  await w.clock.settle()
  expect(net.count()).toBe(1)
  const sentBefore = w.sent.length
  // a2's stop is heard meanwhile: the loop is in flight, so the change is left to that loop's next pass
  await subStop($, 'a2')
  await w.clock.settle()
  expect([net.count(), w.sent.length - sentBefore, Object.keys(w.saved.agents)]).toEqual([1, 0, ['a1']])
  // the held send is answered: the next pass takes its number through the hook that started the loop
  held = false
  net.release(STEPS_REPLY)
  await w.clock.settle()
  expect([w.sent.length - sentBefore, last(w).state.agents, w.saved.agents].map(x => (typeof x === 'number' ? x : Object.keys(x)))).toEqual([1, ['a1'], ['a1']])
  beneath.release({})
  expect(await p).toEqual({})
  b = await body($, w)
  expect([Object.keys(b.state.agents), word(b.state.agents.a1)]).toEqual([['a1'], 'waiting'])
})

test('hook: a send made while a clear\'s end message is on its way keeps its number: the snapshot after the clear does not go back to an older one', async ($, on) => {
  const net = holder()
  let held = false
  const w = wire(on, { fetch: () => (held ? net.hook() : ok) })
  const measure = () => $.session.measure({ context: w.usage.context, rateLimits: [], changed: [] })
  await start($)
  await w.clock.settle()
  await prompt($)
  await w.clock.settle()
  // the clear: its end message is held on its way
  held = true
  const end = ($ as any).session.end({ reason: 'clear', sessionId: 'sess-1' })
  await w.clock.settle()
  expect([net.count(), last(w).kind]).toEqual([1, 'end'])
  // a measure is heard meanwhile: its send takes the next number
  await measure()
  await w.clock.settle()
  expect([net.count(), last(w).kind, last(w).seq - w.sent[w.sent.length - 2]!.body.seq]).toEqual([2, 'update', 1])
  held = false
  net.release(ok)
  await end
  await w.clock.settle()
  // the process goes on under a new id: the next send's number is above every number sent
  w.sessionId = 'sess-2'
  await measure()
  await w.clock.settle()
  const seqs = w.sent.map(s => s.body.seq as number)
  expect([last(w).record.session_id, word(last(w).state.main), seqs.every((n, i) => i === 0 || n > seqs[i - 1]!)]).toEqual(['sess-2', 'idle', true])
})

test('hook: an update queued before the entry of classic.UserPromptSubmit lands before the rest flag is taken: a prompt that follows a Stop still being written removes main\'s stale call', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await opens($, 'stale', 'Bash', { command: 'make' })
  expect(stepOfBody(await body($, w))).toMatchObject({ tool: 'Bash' })
  // the turn ends with the call's close missed; the Stop's write of the snapshot is held open, so the snapshot at rest is
  // not yet noted when the next prompt's hook is entered
  const gate = holder()
  w.holdSet = () => gate.hook()
  const s = stop($)
  await w.clock.settle()
  expect([gate.count(), word(w.saved.main)]).toEqual([1, 'idle'])
  const p = prompt($)
  await w.clock.settle()
  gate.release(undefined)
  await s
  await p
  await typed($)
  const b = await body($, w)
  expect(word(b.state.main)).toBe('busy')
  expect(stepOfBody(b)).toMatchObject({ k: 'model' })
})

// ---------------------------------------------------------------- when each limit figure was read

const R5 = Date.parse('2026-10-23T12:00:00.000Z') / 1000
const R7 = Date.parse('2026-10-27T00:00:00.000Z') / 1000
const F12 = { kind: 'five_hour', percentUsed: 12, resetsAt: '2026-10-23T12:00:00.000Z' }
const W60 = { kind: 'seven_day', percentUsed: 60, resetsAt: '2026-10-27T00:00:00.000Z' }

test('pure: readings: a figure keeps the time the mod first saw it', () => {
  // no readings held yet: a figure already there has no time; nothing there, nothing held
  expect(nextReadings(undefined, [], 100)).toEqual({})
  expect(nextReadings(undefined, [F12, W60, { kind: 'spend_limit', percentUsed: 3 }], 100)).toEqual({
    five_hour: { used: 12, resets_at: R5, at: null },
    seven_day: { used: 60, resets_at: R7, at: null },
  })
  // readings held, none of this window: first seen now
  expect(nextReadings({}, [F12], 100)).toEqual({ five_hour: { used: 12, resets_at: R5, at: 100 } })
  // the same figure keeps its time, known or not
  const held = { five_hour: { used: 12, resets_at: R5, at: 50 }, seven_day: { used: 60, resets_at: R7, at: null } }
  expect(nextReadings(held, [F12, W60], 100)).toEqual(held)
  // another usage, or another reset: first seen now; the other window is as it was
  expect(nextReadings(held, [{ ...F12, percentUsed: 13 }, W60], 100)).toEqual({ five_hour: { used: 13, resets_at: R5, at: 100 }, seven_day: held.seven_day })
  expect(nextReadings(held, [F12, { ...W60, percentUsed: 2 }], 100)).toEqual({ five_hour: held.five_hour, seven_day: { used: 2, resets_at: R7, at: 100 } })
  expect(nextReadings(held, [{ ...F12, resetsAt: '2026-10-23T17:00:00.000Z' }], 100).five_hour).toEqual({ used: 12, resets_at: R5 + 18000, at: 100 })
  // no reset time, or one that does not parse: null, and the same figure again keeps its time
  const noReset = nextReadings({}, [{ kind: 'five_hour', percentUsed: 1 }], 100)
  expect(noReset).toEqual({ five_hour: { used: 1, resets_at: null, at: 100 } })
  expect(nextReadings(noReset, [{ kind: 'five_hour', percentUsed: 1, resetsAt: 'x' }], 200)).toEqual(noReset)
  expect(nextReadings(noReset, [{ kind: 'five_hour', percentUsed: 1, resetsAt: '2026-10-23T12:00:00.000Z' }], 200)).toEqual({ five_hour: { used: 1, resets_at: R5, at: 200 } })
  // a window that is not listed keeps its reading
  expect(nextReadings(held, [W60], 100)).toEqual(held)
  expect(nextReadings(held, [], 100)).toEqual(held)
  // a usage that is not a number is no figure
  expect(nextReadings({}, [{ kind: 'five_hour', percentUsed: Number.NaN }], 100)).toEqual({})
  // what was held is not changed
  expect(held).toEqual({ five_hour: { used: 12, resets_at: R5, at: 50 }, seven_day: { used: 60, resets_at: R7, at: null } })
  expect(sameReadings(held, { five_hour: { used: 12, resets_at: R5, at: 50 }, seven_day: { used: 60, resets_at: R7, at: null } })).toBe(true)
  expect(sameReadings({}, {})).toBe(true)
  expect(sameReadings(held, { five_hour: held.five_hour })).toBe(false)
  expect(sameReadings({ five_hour: held.five_hour }, held)).toBe(false)
  expect(sameReadings(held, { ...held, seven_day: { used: 60, resets_at: R7, at: 9 } })).toBe(false)
  expect(sameReadings(held, { ...held, five_hour: { used: 13, resets_at: R5, at: 50 } })).toBe(false)
  // what a snapshot holds: none, readings, or something else, which counts as none
  expect(readingsOf(undefined)).toBe(undefined)
  expect(readingsOf(null)).toBe(undefined)
  expect(readingsOf('x')).toBe(undefined)
  expect(readingsOf([])).toBe(undefined)
  expect(readingsOf({})).toEqual({})
  expect(readingsOf(held)).toEqual(held)
  expect(readingsOf({ seven_day: held.seven_day, other: 1 })).toEqual({ seven_day: held.seven_day })
  expect(readingsOf({ five_hour: null })).toBe(undefined)
  expect(readingsOf({ five_hour: held.five_hour, seven_day: 'x' })).toBe(undefined)
  expect(readingsOf({ five_hour: { used: '12', resets_at: R5, at: 5 } })).toBe(undefined)
  expect(readingsOf({ five_hour: { used: 12, resets_at: 'x', at: 5 } })).toBe(undefined)
  expect(readingsOf({ five_hour: { used: 12, resets_at: null, at: Number.NaN } })).toBe(undefined)
  expect(readingsOf({ five_hour: { used: 12, resets_at: null } })).toBe(undefined)
})

test('pure: the record gives a figure the time the mod first saw it, and none when it cannot tell', () => {
  const base = { nowMs: 5_000_500, sessionId: 's', root: '/p/q/', model: 'm', version: 'v', title: null, effort: null }
  const usage = { startedAt: 5_000_000, context: { window: 10 }, rateLimits: [F12, W60] }
  const plain = { five_hour: { used_percentage: 12, resets_at: R5 }, seven_day: { used_percentage: 60, resets_at: R7 } }
  const r: any = buildRecord({ ...base, usage, readings: { five_hour: { used: 12, resets_at: R5, at: 4000 }, seven_day: { used: 60, resets_at: R7, at: null } } })
  expect(r.rate_limits).toEqual({ five_hour: { used_percentage: 12, resets_at: R5, read_at: 4000 }, seven_day: { used_percentage: 60, resets_at: R7 } })
  expect(Object.keys(r.rate_limits.five_hour)).toEqual(['used_percentage', 'resets_at', 'read_at'])
  expect('read_at' in r.rate_limits.seven_day).toBe(false)
  // a reading of another figure is not this figure's time
  const other: any = buildRecord({ ...base, usage, readings: { five_hour: { used: 11, resets_at: R5, at: 4000 }, seven_day: { used: 60, resets_at: R7 + 1, at: 4000 } } })
  expect(other.rate_limits).toEqual(plain)
  expect('read_at' in other.rate_limits.five_hour).toBe(false)
  expect('read_at' in other.rate_limits.seven_day).toBe(false)
  // no readings, or none of a window: as before
  expect((buildRecord({ ...base, usage }) as any).rate_limits).toEqual(plain)
  expect('read_at' in (buildRecord({ ...base, usage, readings: {} }) as any).rate_limits.five_hour).toBe(false)
  // /clear keeps the readings: the process and its figures go on
  const kept = { seven_day: { used: 60, resets_at: R7, at: 40 } }
  expect(afterClear({ ...emptySnap(), readings: kept }, 50).readings).toEqual(kept)
})

test('limits: the figures at the first update have no time; one the mod sees change is sent with the second it first saw it', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  expect(last(w).record.rate_limits).toEqual({ five_hour: { used_percentage: 12, resets_at: R5 }, seven_day: { used_percentage: 60, resets_at: R7 } })
  expect('read_at' in last(w).record.rate_limits.five_hour).toBe(false)
  expect('read_at' in last(w).record.rate_limits.seven_day).toBe(false)
  expect(w.saved.readings).toEqual({ five_hour: { used: 12, resets_at: R5, at: null }, seven_day: { used: 60, resets_at: R7, at: null } })
  // the weekly usage is reset inside its period: the next heartbeat sees the new figure
  w.usage = { ...w.usage, rateLimits: [F12, { ...W60, percentUsed: 2 }] }
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits.seven_day).toEqual({ used_percentage: 2, resets_at: R7, read_at: NOW / 1000 + 10 })
  expect('read_at' in last(w).record.rate_limits.five_hour).toBe(false)
  // the same figure at the next heartbeats keeps that second
  await w.clock.advance(10_000)
  await w.clock.advance(10_000)
  expect(last(w).record.written_at).toBe(NOW / 1000 + 30)
  expect(last(w).record.rate_limits.seven_day).toEqual({ used_percentage: 2, resets_at: R7, read_at: NOW / 1000 + 10 })
  expect(w.saved.readings.seven_day).toEqual({ used: 2, resets_at: R7, at: NOW / 1000 + 10 })
})

test('limits: a measure sends at once, and a figure it sees change has the second of that send', async ($, on) => {
  const w = wire(on)
  await start($)
  await w.clock.settle()
  w.usage = { ...w.usage, rateLimits: [F12, { ...W60, percentUsed: 2 }] }
  await w.clock.advance(3_000)
  await $.session.measure({ context: w.usage.context, rateLimits: [], changed: [] })
  await w.clock.settle()
  expect(w.sent.length).toBe(2)
  expect(last(w).record.rate_limits.seven_day).toEqual({ used_percentage: 2, resets_at: R7, read_at: NOW / 1000 + 3 })
  expect('read_at' in last(w).record.rate_limits.five_hour).toBe(false)
})

test('limits: a session that starts with no figure dates the first one it gets', async ($, on) => {
  const w = wire(on)
  w.usage = { ...w.usage, rateLimits: [] }
  await start($)
  await w.clock.settle()
  expect('rate_limits' in last(w).record).toBe(false)
  expect(w.saved.readings).toEqual({})
  // its first response brings the figures
  w.usage = { ...w.usage, rateLimits: [F12, W60] }
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits).toEqual({
    five_hour: { used_percentage: 12, resets_at: R5, read_at: NOW / 1000 + 10 },
    seven_day: { used_percentage: 60, resets_at: R7, read_at: NOW / 1000 + 10 },
  })
})

test('limits: the hooks of a turn keep the times', async ($, on) => {
  const w = wire(on)
  w.usage = { ...w.usage, rateLimits: [] }
  await start($)
  await w.clock.settle()
  w.usage = { ...w.usage, rateLimits: [F12, W60] }
  await w.clock.advance(10_000)
  const dated = { five_hour: { used: 12, resets_at: R5, at: NOW / 1000 + 10 }, seven_day: { used: 60, resets_at: R7, at: NOW / 1000 + 10 } }
  expect(w.saved.readings).toEqual(dated)
  await prompt($)
  await tool($)
  await stop($)
  await turn($)
  await w.clock.settle()
  expect(word(w.saved.main)).toBe('idle')
  expect(w.saved.readings).toEqual(dated)
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits).toEqual({
    five_hour: { used_percentage: 12, resets_at: R5, read_at: NOW / 1000 + 10 },
    seven_day: { used_percentage: 60, resets_at: R7, read_at: NOW / 1000 + 10 },
  })
})

test('limits: a reload keeps the time of a figure the snapshot holds', async ($, on) => {
  const w = wire(on, {
    seed: { ...emptySnap(), seq: 41, main: `busy ${NOW / 1000}`, interactive: true, readings: { seven_day: { used: 60, resets_at: R7, at: NOW / 1000 - 500 } } },
  })
  await tool($)
  await w.clock.advance(10_000)
  expect(w.sent.length).toBe(1)
  // the weekly figure is the one held: its time; the 5-hour window had no reading: first seen now
  expect(last(w).record.rate_limits).toEqual({
    five_hour: { used_percentage: 12, resets_at: R5, read_at: NOW / 1000 + 10 },
    seven_day: { used_percentage: 60, resets_at: R7, read_at: NOW / 1000 - 500 },
  })
  expect(w.saved.seq).toBe(42)
})

test('limits: a snapshot saved by an earlier version holds no readings, so its figures have no time', async ($, on) => {
  const w = wire(on, { seed: { seq: 41, main: `busy ${NOW / 1000}`, agents: {}, effort: null, title: null, interactive: true } })
  await tool($)
  await w.clock.advance(10_000)
  expect(w.sent.length).toBe(1)
  expect(last(w).record.rate_limits).toEqual({ five_hour: { used_percentage: 12, resets_at: R5 }, seven_day: { used_percentage: 60, resets_at: R7 } })
  expect('read_at' in last(w).record.rate_limits.five_hour).toBe(false)
  expect('read_at' in last(w).record.rate_limits.seven_day).toBe(false)
  expect(w.saved.readings).toEqual({ five_hour: { used: 12, resets_at: R5, at: null }, seven_day: { used: 60, resets_at: R7, at: null } })
})

test('limits: /clear keeps the times, the process and its figures going on', async ($, on) => {
  const w = wire(on)
  w.usage = { ...w.usage, rateLimits: [] }
  await start($)
  await w.clock.settle()
  w.usage = { ...w.usage, rateLimits: [W60] }
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits.seven_day.read_at).toBe(NOW / 1000 + 10)
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  w.sessionId = 'sess-2'
  await $.classic.SessionStart({ source: 'clear' })
  await w.clock.advance(10_000)
  expect(last(w).record.session_id).toBe('sess-2')
  expect(last(w).record.rate_limits.seven_day).toEqual({ used_percentage: 60, resets_at: R7, read_at: NOW / 1000 + 10 })
})

test('limits: a snapshot whose readings are not readings costs the times, not the update', async ($, on) => {
  const w = wire(on, { seed: { ...emptySnap(), seq: 7, main: `busy ${NOW / 1000}`, interactive: true, readings: { five_hour: null, seven_day: 'x' } } })
  await tool($)
  await w.clock.advance(10_000)
  expect(w.sent.length).toBe(1)
  expect(last(w).record.rate_limits).toEqual({ five_hour: { used_percentage: 12, resets_at: R5 }, seven_day: { used_percentage: 60, resets_at: R7 } })
  expect('read_at' in last(w).record.rate_limits.five_hour).toBe(false)
  expect('read_at' in last(w).record.rate_limits.seven_day).toBe(false)
  expect(w.saved.readings).toEqual({ five_hour: { used: 12, resets_at: R5, at: null }, seven_day: { used: 60, resets_at: R7, at: null } })
})

test('limits: a window that is not listed for a while keeps its reading', async ($, on) => {
  const w = wire(on)
  w.usage = { ...w.usage, rateLimits: [] }
  await start($)
  await w.clock.settle()
  w.usage = { ...w.usage, rateLimits: [W60] }
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits.seven_day.read_at).toBe(NOW / 1000 + 10)
  w.usage = { ...w.usage, rateLimits: [] }
  await w.clock.advance(10_000)
  expect('rate_limits' in last(w).record).toBe(false)
  // the same figure again: its time; another: first seen then
  w.usage = { ...w.usage, rateLimits: [W60] }
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits.seven_day.read_at).toBe(NOW / 1000 + 10)
  w.usage = { ...w.usage, rateLimits: [{ ...W60, percentUsed: 61 }] }
  await w.clock.advance(10_000)
  expect(last(w).record.rate_limits.seven_day).toEqual({ used_percentage: 61, resets_at: R7, read_at: NOW / 1000 + 40 })
})

// ---------------------------------------------------------------- whether the session's Terminal tab is the one in front

test('focus pure: parseFrontLine is focused only for true and this session\'s own tty', () => {
  expect(parseFrontLine('true, /dev/ttys003\n', '/dev/ttys003')).toBe('focused')
  expect(parseFrontLine('true, /dev/ttys003', '/dev/ttys003')).toBe('focused')
  expect(parseFrontLine('true, /dev/ttys009\n', '/dev/ttys003')).toBe('blurred')
  expect(parseFrontLine('false, /dev/ttys003\n', '/dev/ttys003')).toBe('blurred')
  expect(parseFrontLine('false, /dev/ttys009\n', '/dev/ttys003')).toBe('blurred')
  expect(parseFrontLine('true, /dev/ttys0030\n', '/dev/ttys003')).toBe('blurred')
})

test('focus pure: parseFrontLine gives null for an empty, garbled or error answer', () => {
  for (const bad of ['', '\n', 'true', 'true, ', 'true, /dev/tty', 'true, /dev/ttys003 x', 'true, /dev/ttys003\nfalse', 'yes, /dev/ttys003', 'TRUE, /dev/ttys003', 'true,/dev/ttys003', 'true, /dev/ttys12345'])
    expect([bad, parseFrontLine(bad, '/dev/ttys003')]).toEqual([bad, null])
  expect(parseFrontLine('execution error: Terminal got an error: Application isn\'t running. (-600)\n', '/dev/ttys003')).toBe(null)
  expect(parseFrontLine('0:12: execution error: Not authorized to send Apple events to Terminal. (-1743)', '/dev/ttys003')).toBe(null)
  expect(parseFrontLine(undefined, '/dev/ttys003')).toBe(null)
  expect(parseFrontLine(7, '/dev/ttys003')).toBe(null)
  expect(parseFrontLine(null, '/dev/ttys003')).toBe(null)
})

test('focus pure: focusOf is the engine\'s word when it is focused or blurred, else the start read, else none', () => {
  expect(focusOf('focused', null)).toBe('focused')
  expect(focusOf('blurred', 'focused')).toBe('blurred')
  expect(focusOf('focused', 'blurred')).toBe('focused')
  expect(focusOf('unknown', 'focused')).toBe('focused')
  expect(focusOf('unknown', 'blurred')).toBe('blurred')
  expect(focusOf('unknown', null)).toBe(null)
  expect(focusOf(undefined, null)).toBe(null)
  expect(focusOf(3, 'blurred')).toBe('blurred')
})

test('focus pure: the script is osascript with the one line and no input', () => {
  expect(FRONT_ARGV).toEqual(['/usr/bin/osascript', '-e', 'tell application "Terminal" to get {frontmost, tty of selected tab of front window}'])
})

test('focus pure: an update carries focus right after surface in each of the four wire kinds, and none when there is none', () => {
  const snap = { ...emptySnap(), seq: 7, main: 'busy 4' }
  const asks = { main: null, agents: {} }
  const kinds: [string, any][] = [['legacy', WIRE_LEGACY], ['full', WIRE_FULL], ['answers', WIRE_ANSWERS], ['permits', WIRE_PERMITS]]
  for (const [name, wire] of kinds) {
    for (const f of ['focused', 'blurred'] as const) {
      const text = updateText(buildUpdate(snap, true, BODY_RECORD, 6, true, null, null, { asks, surface: 'terminal', focus: f }), wire).text
      const plain = updateText(buildUpdate(snap, true, BODY_RECORD, 6, true, null, null, { asks, surface: 'terminal' }), wire).text
      const body = JSON.parse(text)
      expect([name, body.focus]).toEqual([name, f])
      expect([name, Object.keys(body).slice(7, 10)]).toEqual([name, ['interactive', 'surface', 'focus']])
      expect([name, Object.keys(body)[10]]).toEqual([name, 'record'])
      expect([name, text]).toEqual([name, plain.replace('"surface":"terminal",', `"surface":"terminal","focus":"${f}",`)])
      expect([name, 'focus' in JSON.parse(plain)]).toEqual([name, false])
    }
    const none = updateText(buildUpdate(snap, true, BODY_RECORD, 6, true, null, null, { asks, surface: 'terminal', focus: null }), wire).text
    expect([name, none.includes('focus')]).toEqual([name, false])
  }
})

test('focus pure: focus is not part of the tab reading\'s key', () => {
  expect(tabsKey({ read_at: 5, windows: [[{ n: 'one' }]] } as any)).toBe(tabsKey({ read_at: 5, windows: [[{ n: 'one' }]] } as any))
  expect(tabsKey(null)).toBe('')
})

type FocusOpts = Opts & {
  // the engine's word the stubbed state.get answers; 'throw' rejects it; absent leaves the kit's own answer
  engine?: 'focused' | 'blurred' | 'unknown' | 'throw'
  // the answer to the one read of which tab is in front; 'throw' rejects the run
  front?: string | 'throw'
  // the answer to the tty read
  tty?: string
}
const frontWire = (on: any, o: FocusOpts = {}) => {
  const { engine, front, tty, ...rest } = o
  const w = wire(on, {
    home: CLI,
    run: (e: any) => {
      if (e.argv[0] === '/bin/sh') return runOk(tty ?? 'Apple_Terminal ttys003\n')
      if (e.argv[0] === '/usr/bin/osascript') {
        if (front === 'throw') throw new Error('process.run timed out after 1500 ms')
        return runOk(front ?? 'true, /dev/ttys003\n')
      }
      return runOk('')
    },
    engineFocus: engine,
    ...rest,
  })
  return w
}
const ttyRuns = (w: ReturnType<typeof wire>) => w.runs.filter(r => r.argv[0] === '/bin/sh')
const frontRuns = (w: ReturnType<typeof wire>) => w.runs.filter(r => r.argv[0] === '/usr/bin/osascript')
const focusSent = (w: ReturnType<typeof wire>) => w.sent.map(s => s.body.focus)

test('focus: at an app\'s first 200 one tty read and one script, and the read\'s end asks for one send', { timeoutMs: 3000 }, async ($, on) => {
  const w = frontWire(on)
  await start($)
  await w.clock.settle()
  expect([ttyRuns(w).length, frontRuns(w).length]).toEqual([1, 1])
  expect(frontRuns(w)[0].argv).toEqual(FRONT_ARGV)
  expect(w.sent.length).toBe(2)
  expect(focusSent(w)).toEqual([undefined, 'focused'])
  expect(Object.keys(last(w)).slice(7, 10)).toEqual(['interactive', 'surface', 'focus'])
})

test('focus: at a second 200 neither the tty read nor the script runs again', { timeoutMs: 3000 }, async ($, on) => {
  const w = frontWire(on)
  await start($)
  await w.clock.settle()
  const before = w.sent.length
  await w.clock.advance(40_000)
  await prompt($)
  await w.clock.settle()
  expect(w.sent.length).toBeGreaterThan(before)
  expect([ttyRuns(w).length, frontRuns(w).length]).toEqual([1, 1])
  expect(last(w).focus).toBe('focused')
})

for (const front of ['true, /dev/ttys009\n', 'false, /dev/ttys003\n', 'false, /dev/ttys009\n'])
  test(`focus: the answer ${JSON.stringify(front)} (another tab selected, or another app in front) reads blurred`, async ($, on) => {
    const w = frontWire(on, { front })
    await start($)
    await w.clock.settle()
    expect(last(w).focus).toBe('blurred')
    expect(frontRuns(w).length).toBe(1)
  })

for (const engine of ['focused', 'blurred'] as const)
  test(`focus: the start read is not run when the engine already says ${engine}`, async ($, on) => {
    const w = frontWire(on, { engine, front: 'true, /dev/ttys009\n' })
    await start($)
    await w.clock.settle()
    expect(frontRuns(w).length).toBe(0)
    expect(ttyRuns(w).length).toBe(1)
    expect(last(w).focus).toBe(engine)
  })

for (const engine of ['unknown', 'throw'] as const)
  test(`focus: an engine that says ${engine === 'throw' ? 'nothing (its state read is refused)' : engine} leads to the start read`, async ($, on) => {
    const w = frontWire(on, { engine })
    await start($)
    await w.clock.settle()
    expect(frontRuns(w).length).toBe(1)
    expect(last(w).focus).toBe('focused')
  })

for (const front of ['throw', '', 'execution error: Not authorized to send Apple events to Terminal. (-1743)\n', 'true, /dev/tty\n'])
  test(`focus: a failed read (${JSON.stringify(front)}) sends none`, async ($, on) => {
    const w = frontWire(on, { front })
    await start($)
    await w.clock.settle()
    expect(frontRuns(w).length).toBe(1)
    expect(focusSent(w).every(f => f === undefined)).toBe(true)
  })

test('focus: a read that exits with an error sends none', async ($, on) => {
  const w2 = frontWire(on, { run: (e: any) => (e.argv[0] === '/bin/sh' ? runOk('Apple_Terminal ttys003\n') : { value: { exitCode: 1, stdout: 'true, /dev/ttys003\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }) })
  await start($)
  await w2.clock.settle()
  expect(focusSent(w2).every(f => f === undefined)).toBe(true)
})

test('focus: while no app answers, no process is run for it', async ($, on) => {
  const w = frontWire(on, { fetch: () => replyOf('{}', 500) })
  await start($)
  await w.clock.settle()
  await w.clock.advance(40_000)
  expect(w.sent.length).toBeGreaterThan(0)
  expect(w.runs.length).toBe(0)
})

test('focus: while the app\'s socket refuses, no process is run for it', async ($, on) => {
  const w = frontWire(on, { fetch: () => ({ deny: 'connect refused' }) })
  await start($)
  await w.clock.settle()
  expect(w.sent.length).toBeGreaterThan(0)
  expect(w.runs.length).toBe(0)
})

const FOCUS_NONE: [string, FocusOpts, boolean][] = [
  ['a desktop session', { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' }, engine: 'focused' }, true],
  ['a daemon session', { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_CODE_SESSION_KIND: 'bg' }, engine: 'focused' }, true],
  ['a not-interactive run', { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }, engine: 'focused' }, false],
  ['a session in another terminal program', { tty: 'iTerm.app ttys003\n', engine: 'focused' }, true],
  ['a session in tmux', { tty: 'tmux ttys003\n', engine: 'focused' }, true],
  ['a session with no tty', { tty: 'Apple_Terminal ??\n', engine: 'focused' }, true],
]
for (const [name, o, interactive] of FOCUS_NONE)
  test(`focus: ${name} sends none`, async ($, on) => {
    const w = frontWire(on, o)
    await start($, interactive)
    await w.clock.settle()
    await w.clock.advance(40_000)
    expect(w.sent.length > 0).toBe(true)
    expect(focusSent(w).every(f => f === undefined)).toBe(true)
    expect(frontRuns(w).length).toBe(0)
  })

// ---------------------------------------------------------------- the focus logic, as pure functions

test('focus pure: focusReport clears the start read at the first focused or blurred word', () => {
  for (const word of ['focused', 'blurred'] as const)
    for (const start of [null, 'focused', 'blurred'] as const)
      expect([word, start, focusReport({ engine: 'unknown', start }, word, true)]).toEqual([word, start, { kept: { engine: word, start: null }, send: true }])
})

test('focus pure: focusReport sends nothing for the same word twice, and keeps the word on unknown', () => {
  expect(focusReport({ engine: 'focused', start: null }, 'focused', true)).toEqual({ kept: { engine: 'focused', start: null }, send: false })
  expect(focusReport({ engine: 'blurred', start: null }, 'blurred', true)).toEqual({ kept: { engine: 'blurred', start: null }, send: false })
  // a repeat of a word still clears a start read that was set meanwhile
  expect(focusReport({ engine: 'focused', start: 'blurred' }, 'focused', true)).toEqual({ kept: { engine: 'focused', start: null }, send: false })
  // unknown, or anything that is not a word, after a word: the engine's word stays
  for (const v of ['unknown', undefined, null, 3, '', 'Focused'])
    expect([v, focusReport({ engine: 'blurred', start: null }, v, true)]).toEqual([v, { kept: { engine: 'blurred', start: null }, send: false }])
  // unknown while unknown changes nothing and keeps the start read
  expect(focusReport({ engine: 'unknown', start: 'focused' }, 'unknown', true)).toEqual({ kept: { engine: 'unknown', start: 'focused' }, send: false })
})

test('focus pure: focusReport changes of word send, and send only for Apple\'s Terminal once its tty read resolved', () => {
  expect(focusReport({ engine: 'focused', start: null }, 'blurred', true)).toEqual({ kept: { engine: 'blurred', start: null }, send: true })
  expect(focusReport({ engine: 'blurred', start: null }, 'focused', true)).toEqual({ kept: { engine: 'focused', start: null }, send: true })
  // another terminal program, tmux, or the tty read not yet resolved (the flag is false): the word is kept and no send is asked
  expect(focusReport({ engine: 'focused', start: null }, 'blurred', false)).toEqual({ kept: { engine: 'blurred', start: null }, send: false })
  expect(focusReport({ engine: 'unknown', start: 'focused' }, 'focused', false)).toEqual({ kept: { engine: 'focused', start: null }, send: false })
})

test('focus pure: focusToSend gives a value only for a terminal session whose tty read was started and gave a tty', () => {
  const kept = { engine: 'blurred', start: 'focused' } as const
  const none = { engine: 'unknown', start: null } as const
  const tty = { started: true, tty: '/dev/ttys003' }
  expect(focusToSend('terminal', tty, kept)).toBe('blurred')
  expect(focusToSend('terminal', tty, { engine: 'unknown', start: 'focused' })).toBe('focused')
  expect(focusToSend('terminal', tty, none)).toBe(null)
  for (const surface of ['desktop', 'daemon', 'ide', null])
    expect([surface, focusToSend(surface, tty, kept)]).toEqual([surface, null])
  expect(focusToSend('terminal', { started: false, tty: null }, kept)).toBe(null)
  expect(focusToSend('terminal', { started: true, tty: null }, kept)).toBe(null)
})

test('focus pure: startAfterGet ignores the answer when a word arrived meanwhile, takes a word, else runs the script', () => {
  for (const engineNow of ['focused', 'blurred'])
    for (const answer of ['focused', 'blurred', 'unknown', undefined])
      expect([engineNow, answer, startAfterGet(engineNow, answer)]).toEqual([engineNow, answer, { step: 'ignore' }])
  expect(startAfterGet('unknown', 'focused')).toEqual({ step: 'take', word: 'focused' })
  expect(startAfterGet('unknown', 'blurred')).toEqual({ step: 'take', word: 'blurred' })
  for (const answer of ['unknown', undefined, null, 3, {}])
    expect([answer, startAfterGet('unknown', answer)]).toEqual([answer, { step: 'run' }])
})

// ---------------------------------------------------------------- commands from the phone (mod 1.14.0)

const CS = (o: Partial<CmdState> = {}): CmdState => ({ turnRuns: false, background: false, ask: false, hold: 'none', remote: false, pending: null, ...o })
const acting = (s: CmdState): string[] => COMMAND_WORDS.filter(w => commandAction(w, s) === 'act')

test('commands pure: the five words, their constants and the limits', () => {
  expect([...COMMAND_WORDS]).toEqual(['stop', 'continue', 'quiet', 'notify', 'remote'])
  expect([MOD_VERSION, STOP_WAIT_MS, STOP_WAIT_ROUNDS, CC_MIN_COMMAND_VERSION]).toEqual(['1.31.0', 2000, 5, '2.1.341'])
  expect(STOP_TEXT).toBe(
    'Stop. Your last turn was interrupted, and a command it was running may still be running in the background. Stop any background command you started in that turn, then wait until I say continue. Do not start anything else.',
  )
  expect(CONTINUE_TEXT).toBe('continue')
  expect(QUIET_TEXT).toBe("Don't send me push notifications from now on, until I say you may again. Keep working as before.")
  expect(NOTIFY_TEXT).toBe('You may send me push notifications again when something needs me.')
  expect(Object.keys(PROMPT_TEXTS)).toEqual(['continue', 'quiet', 'notify'])
  expect(COMMAND_RUNS).toEqual({ remote: 'remote-control' })
  for (const w of COMMAND_WORDS) expect([w, isCommandWord(w), isPromptWord(w) || isRunWord(w) || w === 'stop']).toEqual([w, true, true])
  for (const bad of ['', 'Summary', 'summary', 'progress', 'pause', 'resume', 'compact', 'prepare', 'exit', 'constructor', '__proto__', 'toString', 'stop ', 7, null, undefined, {}]) expect([bad, isCommandWord(bad), isPromptWord(bad), isRunWord(bad)]).toEqual([bad, false, false, false])
})

test('commands pure: no text the mod submits names a product or a path', () => {
  for (const t of [...Object.values(PROMPT_TEXTS), STOP_TEXT]) expect([t.slice(0, 30), /claude|anthropic|halfmarble|\/Users|~\//i.test(t)]).toEqual([t.slice(0, 30), false])
})

test('commands pure: a command id is 16 lowercase hex digits, made over the session, the time, the counter and the word command', () => {
  const p = { sessionId: 's1', nowS: 1000, counter: 1 }
  const id = commandIdOf(p)
  expect(/^[0-9a-f]{16}$/.test(id)).toBe(true)
  expect(id).toBe(fnv1a64(['s1', '1000', '1', 'command'].join('\x1f')))
  expect(commandIdOf(p)).toBe(id)
  expect(new Set([id, commandIdOf({ ...p, counter: 2 }), commandIdOf({ ...p, nowS: 1001 }), commandIdOf({ ...p, sessionId: 's2' })]).size).toBe(4)
  expect(commandIdOf(p)).not.toBe(handoffIdOf(p))
})

test('commands pure: commandAction, quiet: no ask, not held, nothing pending, in any state', () => {
  for (const w of ['quiet'] as const) {
    for (const o of [{}, { turnRuns: true }, { background: true }, { turnRuns: true, background: true }, { remote: true }])
      expect([w, JSON.stringify(o), commandAction(w, CS(o))]).toEqual([w, JSON.stringify(o), 'act'])
    for (const o of [{ ask: true }, { hold: 'stopped' as const }, { pending: 'quiet' as const }, { pending: 'stop' as const }])
      expect([w, JSON.stringify(o), commandAction(w, CS(o))]).toEqual([w, JSON.stringify(o), 'refuse'])
  }
})

test('commands pure: commandAction, stop: no ask; a turn runs or background work is listed; refused while a stop pends', () => {
  expect(commandAction('stop', CS({ turnRuns: true }))).toBe('act')
  expect(commandAction('stop', CS({ background: true }))).toBe('act')
  // at an idle session with nothing running it sends nothing
  expect(commandAction('stop', CS())).toBe('refuse')
  expect(commandAction('stop', CS({ turnRuns: true, ask: true }))).toBe('refuse')
  for (const hold of ['none', 'stopped'] as const) expect([hold, commandAction('stop', CS({ turnRuns: true, hold }))]).toEqual([hold, 'act'])
  // a word pending: every one but stop lets a stop through
  for (const w of COMMAND_WORDS) {
    const want = w === 'stop' ? 'refuse' : 'act'
    expect([w, commandAction('stop', CS({ turnRuns: true, pending: w }))]).toEqual([w, want])
    expect([w, commandAction('stop', CS({ background: true, pending: w }))]).toEqual([w, want])
  }
})

test('commands pure: commandAction, continue: the main thread is idle, no ask, nothing pending, held by a stop or not', () => {
  for (const o of [{}, { hold: 'stopped' as const }, { background: true }, { hold: 'stopped' as const, background: true }, { remote: true }])
    expect([JSON.stringify(o), commandAction('continue', CS(o))]).toEqual([JSON.stringify(o), 'act'])
  for (const o of [{ turnRuns: true }, { turnRuns: true, hold: 'stopped' as const }, { ask: true }, { pending: 'quiet' as const }, { pending: 'stop' as const, hold: 'stopped' as const }])
    expect([JSON.stringify(o), commandAction('continue', CS(o))]).toEqual([JSON.stringify(o), 'refuse'])
})

test('commands pure: commandAction, notify: no ask and nothing pending, whatever the state and the hold', () => {
  for (const o of [{}, { turnRuns: true }, { background: true }, { hold: 'stopped' as const }])
    expect([JSON.stringify(o), commandAction('notify', CS(o))]).toEqual([JSON.stringify(o), 'act'])
  for (const o of [{ ask: true }, { pending: 'quiet' as const }, { pending: 'stop' as const }]) expect([JSON.stringify(o), commandAction('notify', CS(o))]).toEqual([JSON.stringify(o), 'refuse'])
})

test('commands pure: commandAction, remote: also while busy, never while the mark is set, not held, no ask, nothing pending', () => {
  for (const o of [{}, { turnRuns: true }, { background: true }]) expect([JSON.stringify(o), commandAction('remote', CS(o))]).toEqual([JSON.stringify(o), 'act'])
  for (const o of [{ remote: true }, { ask: true }, { hold: 'stopped' as const }, { pending: 'remote' as const }])
    expect([JSON.stringify(o), commandAction('remote', CS(o))]).toEqual([JSON.stringify(o), 'refuse'])
})

test('commands pure: the words that act, state by state, are the phone\'s lists in the five words\' order', () => {
  expect(acting(CS())).toEqual(['continue', 'quiet', 'notify', 'remote'])
  expect(acting(CS({ turnRuns: true }))).toEqual(['stop', 'quiet', 'notify', 'remote'])
  expect(acting(CS({ background: true }))).toEqual(['stop', 'continue', 'quiet', 'notify', 'remote'])
  expect(acting(CS({ remote: true }))).toEqual(['continue', 'quiet', 'notify'])
  expect(acting(CS({ turnRuns: true, pending: 'quiet' }))).toEqual(['stop'])
  expect(acting(CS({ turnRuns: true, pending: 'stop' }))).toEqual([])
  expect(acting(CS({ ask: true, turnRuns: true, background: true }))).toEqual([])
})

test('commands pure: while stopped every word but continue, stop and notify is refused, each where it fits', () => {
  expect(acting(CS({ hold: 'stopped' }))).toEqual(['continue', 'notify'])
  expect(acting(CS({ hold: 'stopped', turnRuns: true }))).toEqual(['stop', 'notify'])
  expect(acting(CS({ hold: 'stopped', background: true }))).toEqual(['stop', 'continue', 'notify'])
})

test('commands pure: the hold after a word: stop holds, continue ends it, any other leaves it', () => {
  for (const h of ['none', 'stopped'] as const) {
    expect([h, holdAfter('stop', h), holdAfter('continue', h)]).toEqual([h, 'stopped', 'none'])
    for (const w of ['quiet', 'notify', 'remote'] as const) expect([w, h, holdAfter(w, h)]).toEqual([w, h, h])
  }
})

test('commands pure: commandAction refuses an unknown word and every word while an ask is open', () => {
  for (const bad of ['', 'Summary', 'exit ', 'remote-control', 'constructor', 7, null, undefined]) expect([bad, commandAction(bad, CS({ turnRuns: true }))]).toEqual([bad, 'refuse'])
  for (const o of [{}, { turnRuns: true }, { background: true }, { hold: 'stopped' as const }, { remote: true }]) expect(acting(CS({ ask: true, ...o }))).toEqual([])
})

test('commands pure: cflags: 1 never set now, 2 pending, 4 remote, 8 stopped, never 1 and 8 together', () => {
  const c = emptyCmd()
  expect(cflagsOf(c)).toBe(0)
  c.hold = 'stopped'
  expect(cflagsOf(c)).toBe(8)
  c.pending = { word: 'quiet', n: 1 }
  expect(cflagsOf(c)).toBe(10)
  c.remote = true
  expect(cflagsOf(c)).toBe(14)
  for (const h of ['none', 'stopped'] as const)
    for (const p of [null, { word: 'stop' as const, n: 2 }])
      for (const r of [false, true]) {
        const f = cflagsOf({ ...emptyCmd(), hold: h, pending: p, remote: r })
        expect([h, p === null, r, (f & 1) !== 0 && (f & 8) !== 0, f >= 0 && f <= 15]).toEqual([h, p === null, r, false, true])
      }
})

test('commands pure: a prompt is submitted as the user\'s, entering the turn (wait false) only while the main turn runs', () => {
  for (const w of Object.keys(PROMPT_TEXTS) as (keyof typeof PROMPT_TEXTS)[]) {
    expect(promptArgs(w, true)).toEqual({ text: PROMPT_TEXTS[w], asUser: true, wait: false })
    expect(promptArgs(w, false)).toEqual({ text: PROMPT_TEXTS[w], asUser: true })
    expect('wait' in promptArgs(w, false)).toBe(false)
  }
})

test('commands pure: noteCmdPrompt: only his own typing at the Mac (composer) ends a stop\'s hold; any other kind, and a row with an agent id, keeps it', () => {
  for (const hold of ['stopped'] as const) {
    const c = (): Cmd => ({ ...emptyCmd(), hold })
    const a = c()
    expect([noteCmdPrompt(a, { origin: { kind: 'composer' } }), a.hold]).toEqual([true, 'none'])
    for (const kind of ['bridge', 'peer', 'peer-send-message', 'task-notification', 'sdk', 'plugin', 'unclassified', 'a-kind-not-seen-yet', '']) {
      const b = c()
      expect([hold, kind, noteCmdPrompt(b, { origin: { kind } }), b.hold]).toEqual([hold, kind, false, hold])
    }
    const d = c()
    expect([noteCmdPrompt(d, { origin: { kind: 'composer' }, agentId: 'ag1' }), d.hold]).toEqual([false, hold])
    for (const origin of [undefined, null, {}, 'composer', { kind: 7 }]) {
      const f = c()
      expect([hold, noteCmdPrompt(f, { origin }), f.hold]).toEqual([hold, false, hold])
    }
  }
  const none = emptyCmd()
  expect([noteCmdPrompt(none, { origin: { kind: 'composer' } }), none.hold]).toEqual([false, 'none'])
})

test('commands pure: noteCmdPrompt: a prompt of his own (composer, bridge, sdk) ends a stop\'s guard, held or not; any other kind and a subagent\'s row keep it', () => {
  const guard = { abort: () => undefined, n: 0, expired: false }
  for (const hold of ['none', 'stopped'] as const) {
    const a: Cmd = { ...emptyCmd(), hold, guard }
    noteCmdPrompt(a, { origin: { kind: 'composer' } })
    expect([hold, a.guard]).toEqual([hold, null])
  }
  for (const kind of ['bridge', 'sdk']) {
    const e: Cmd = { ...emptyCmd(), hold: 'stopped', guard }
    noteCmdPrompt(e, { origin: { kind } })
    expect([kind, e.guard, e.hold]).toEqual([kind, null, 'stopped'])
  }
  for (const kind of ['task-notification', 'peer', 'plugin', '']) {
    const b: Cmd = { ...emptyCmd(), hold: 'stopped', guard }
    noteCmdPrompt(b, { origin: { kind } })
    expect([kind, b.guard === guard]).toEqual([kind, true])
  }
  const d: Cmd = { ...emptyCmd(), hold: 'stopped', guard }
  noteCmdPrompt(d, { origin: { kind: 'composer' }, agentId: 'ag1' })
  expect(d.guard === guard).toBe(true)
})

test('commands pure: noteTurnStart and noteTurnComplete: the main turn\'s id held from start to complete, the id replaced at each, a subagent\'s turn changes nothing', () => {
  const c = emptyCmd()
  c.cid = '0123456789abcdef'
  noteTurnStart(c, { turnId: 'T1', agentId: 'ag1' })
  expect([c.turn, c.cid]).toEqual([null, '0123456789abcdef'])
  noteTurnStart(c, { turnId: 'T1' })
  expect([c.turn, c.cid]).toEqual(['T1', null])
  c.cid = '0123456789abcdef'
  noteTurnComplete(c, { turnId: 'T9', agentId: 'ag1' })
  expect([c.turn, c.cid]).toEqual(['T1', '0123456789abcdef'])
  // a complete that names another turn leaves the one held, and still replaces the id
  noteTurnComplete(c, { turnId: 'T0' })
  expect([c.turn, c.cid]).toEqual(['T1', null])
  c.cid = '0123456789abcdef'
  noteTurnComplete(c, { turnId: 'T1' })
  expect([c.turn, c.cid]).toEqual([null, null])
  // a complete with no id lets the turn go
  noteTurnStart(c, { turnId: 'T2' })
  noteTurnComplete(c, {})
  expect(c.turn).toBe(null)
  // a start with no id holds none, and replaces the id
  c.cid = '0123456789abcdef'
  noteTurnStart(c, {})
  expect([c.turn, c.cid]).toEqual([null, null])
})

test('commands pure: noteTurnStart under a stop\'s guard aborts and counts every main turn but one whose text holds STOP_TEXT, which ends the guard', () => {
  const seen: string[] = []
  const c = emptyCmd()
  const guard = { abort: (id: string) => seen.push(id), n: 0, expired: false }
  c.guard = guard
  noteTurnStart(c, { turnId: 'A', text: '<task-notification>\n<status>completed</status>' })
  noteTurnStart(c, { turnId: 'B', agentId: 'ag1', text: 'a subagent' })
  noteTurnStart(c, { turnId: 'C' })
  noteTurnStart(c, { text: 'no id' })
  noteTurnStart(c, { turnId: '', text: 'empty id' })
  expect([seen, guard.n, c.guard === guard, c.turn]).toEqual([['A', 'C'], 2, true, 'C'])
  // a turn of the stop text, alone or joined to a queued prompt, runs, and the guard is down
  noteTurnStart(c, { turnId: 'D', text: `${QUIET_TEXT}\n\n${STOP_TEXT}` })
  expect([seen, guard.n, c.guard, c.turn]).toEqual([['A', 'C'], 2, null, 'D'])
  noteTurnStart(c, { turnId: 'E', text: 'after the stop' })
  expect(seen).toEqual(['A', 'C'])
  c.guard = { abort: (id: string) => seen.push(id), n: 0, expired: false }
  noteTurnStart(c, { turnId: 'F', text: STOP_TEXT })
  expect([seen, c.guard]).toEqual([['A', 'C'], null])
})

test('commands pure: noteTurnStart under an expired guard aborts and counts nothing, and leaves the guard up', () => {
  const seen: string[] = []
  const c = emptyCmd()
  const guard = { abort: (id: string) => seen.push(id), n: 0, expired: true }
  c.guard = guard
  noteTurnStart(c, { turnId: 'A', text: '<task-notification>' })
  expect([seen, guard.n, c.guard === guard, c.turn]).toEqual([[], 0, true, 'A'])
})

test('commands pure: noteCmdWord: the main thread\'s waiting word replaces the id; busy and idle words and a subagent\'s words do not', () => {
  const at = (word: 'busy' | 'waiting' | 'idle', agent?: string): string | null => {
    const c = emptyCmd()
    c.cid = '0123456789abcdef'
    noteCmdWord(c, word, agent)
    return c.cid
  }
  expect([at('waiting'), at('busy'), at('idle'), at('waiting', 'ag1'), at('busy', 'ag1')]).toEqual([null, '0123456789abcdef', '0123456789abcdef', '0123456789abcdef', '0123456789abcdef'])
})

test('commands pure: a clear ends the hold and forgets the ids but keeps the remote mark and the slot; the end forgets all but the counters', () => {
  const c: Cmd = { ...emptyCmd(), cid: '0123456789abcdef', cdone: 'fedcba9876543210', hold: 'stopped', remote: true, pending: { word: 'stop', n: 4 }, acts: 4, counter: 9, turn: 'T1' }
  clearCmd(c)
  expect(c).toEqual({ ...emptyCmd(), remote: true, pending: { word: 'stop', n: 4 }, acts: 4, counter: 9, turn: 'T1' })
  c.guard = { abort: () => undefined, n: 1, expired: false }
  clearCmd(c)
  expect(c.guard).not.toBe(null)
  endCmd(c)
  expect(c).toEqual({ ...emptyCmd(), acts: 4, counter: 9 })
})

test('commands pure: commandOffered: interactive, a terminal, Claude Code 2.1.341 or later, Terminal\'s tty, and no ask open', () => {
  const ok = { asksOpen: false, interactive: true, surface: 'terminal', version: '2.1.341', tty: true }
  expect(commandOffered(ok)).toBe(true)
  expect(commandOffered({ ...ok, version: '2.1.400' })).toBe(true)
  for (const o of [{ asksOpen: true }, { interactive: false }, { surface: 'desktop' }, { surface: 'daemon' }, { surface: null }, { version: '2.1.340' }, { version: undefined }, { version: 'x' }, { tty: false }])
    expect([JSON.stringify(o), commandOffered({ ...ok, ...o })]).toEqual([JSON.stringify(o), false])
})

test('commands pure: parseReply counts "cmds" only as an integer of 1 or more, and the longest reply is 90 bytes', () => {
  expect(parseReply('{"cmds":1}')).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false, cmds: true })
  expect(parseReply('{"cmds":2}').cmds).toBe(true)
  expect(parseReply('{"hand":1,"cmds":1}')).toMatchObject({ hand: true, cmds: true })
  for (const bad of ['{"cmds":true}', '{"cmds":"1"}', '{"cmds":1.5}', '{"cmds":0}', '{"cmds":-1}', '{"cmds":null}', '{"hand":1}', '{}']) expect([bad, 'cmds' in parseReply(bad)]).toEqual([bad, false])
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":4,"steps":1,"hand":1,"cmds":1}`
  expect(bytes(longest)).toBe(90)
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: true, permits: true, steps: true, hand: true, cmds: true })
})

test('commands pure: parseWaitReply takes {"cmd":"<word>","id":"<16 hex>"} and refuses five shapes; the other replies keep their meaning', () => {
  const id = '0123456789abcdef'
  for (const word of COMMAND_WORDS) expect(parseWaitReply(`{"cmd":"${word}","id":"${id}"}`)).toEqual({ kind: 'cmd', word, id })
  expect(bytes(`{"cmd":"continue","id":"${id}"}`)).toBe(42)
  expect(parseWaitReply(` { "id" : "${id}" , "cmd" : "remote" } `)).toEqual({ kind: 'cmd', word: 'remote', id })
  expect(parseWaitReply('{}')).toBe('none')
  expect(parseWaitReply('{"select":true}')).toBe('select')
  expect(parseWaitReply(`{"handoff":"${id}"}`)).toEqual({ kind: 'handoff', id })
  for (const bad of [
    // a third key
    `{"cmd":"stop","id":"${id}","x":1}`,
    `{"cmd":"stop","id":"${id}","select":true}`,
    // an unknown word
    `{"cmd":"reboot","id":"${id}"}`,
    `{"cmd":"Stop","id":"${id}"}`,
    `{"cmd":"","id":"${id}"}`,
    `{"cmd":"stop ","id":"${id}"}`,
    // an id that is not 16 lowercase hex
    '{"cmd":"stop","id":"0123456789abcde"}',
    '{"cmd":"stop","id":"0123456789abcdef0"}',
    '{"cmd":"stop","id":"0123456789ABCDEF"}',
    '{"cmd":"stop","id":""}',
    // a non-string value
    `{"cmd":1,"id":"${id}"}`,
    `{"cmd":["stop"],"id":"${id}"}`,
    `{"cmd":null,"id":"${id}"}`,
    '{"cmd":"stop","id":1234567890123456}',
    '{"cmd":"stop","id":null}',
    // a missing key
    '{"cmd":"stop"}',
    `{"id":"${id}"}`,
    `{"cmd":"stop","handoff":"${id}"}`,
    `{"cmd":"stop","select":true}`,
  ])
    expect([bad, parseWaitReply(bad)]).toEqual([bad, 'bad'])
  expect(parseWaitReply(`{"cmd":"continue","id":"${id}"${' '.repeat(30)}}`)).toBe('bad')
})

test('commands pure: state.cid, state.cdone and state.cflags are the last keys of state, only when given, and cflags only when not 0', () => {
  const idle = { ...emptySnap(), main: 'idle 5', handoff: true }
  const full = buildUpdate(idle, true, recOf(), 6, true, null, null, { hid: '0123456789abcdef', step: { k: 'model', more: 0, at: 5 }, prompt: { at: 5 }, cid: TOKEN, cdone: TOKEN2, cflags: 6 })
  expect(Object.keys(full.state)).toEqual(['main', 'agents', 'ask', 'handoff', 'step', 'prompt', 'hid', 'cid', 'cdone', 'cflags'])
  expect([full.state.cid, full.state.cdone, full.state.cflags]).toEqual([TOKEN, TOKEN2, 6])
  const zero = buildUpdate(idle, true, recOf(), 6, true, null, null, { cid: TOKEN, cdone: null, cflags: 0 })
  expect(Object.keys(zero.state)).toEqual(['main', 'agents', 'ask', 'handoff', 'cid'])
  const none = buildUpdate(idle, true, recOf(), 6, true, null, null, { cid: null, cdone: null })
  expect(JSON.stringify(none)).toBe(JSON.stringify(buildUpdate(idle, true, recOf(), 6, true, null, null, {})))
  expect(['cid', 'cdone', 'cflags'].some(k => k in none.state)).toBe(false)
  expect(buildUpdate(idle, true, recOf(), 6, true, null, null, {}).mod).toBe('1.31.0')
})

// ---- the mod through the kit: a terminal session, an app that says "wait":true and "cmds":1, the app's GET /v1/wait held

const CMD_REPLY = { value: { status: 200, ok: true, text: '{"wait":true,"cmds":1}' } }
type CmdOpts = Opts & {
  // Held until the test releases it, for the mod's own submit, command and abort
  submitGate?: ReturnType<typeof holder>
  commandGate?: ReturnType<typeof holder>
  abortGate?: ReturnType<typeof holder>
  // The mod's own submit rejects
  submitFails?: boolean
  // The aborts of these turns take no effect: no turn.complete follows them. Every other abort is followed by the aborted
  // turn's turn.complete (isAborted), raised a microtask after the abort hook returns, so the mod sees it before its awaited
  // abort resumes. The engine sends it a few milliseconds after the abort resolves; that moment is not modelled here
  abortHolds?: string[]
  // A bundle ID (part of it) whose app answers {}: it takes neither waits nor commands
  plain?: string
  // The text of the app's 200 reply to an update, and its answer to a GET /v1/answer/<id>
  replyText?: string
  answer?: unknown
  // What happens to a prompt a test raises: 'late' dropped after its UserPromptSubmit, 'early' dropped before it
  drops?: { at: null | 'late' | 'early'; wait?: Promise<void> }
}
// The kit gives a hook the event, not the call: the mod's own submit shows as origin {kind:'plugin', name:'usage-feed', asUser:true}, and
// its `wait` as false whether given or not, so whether the mod passed wait:false is held by the pure promptArgs test
const ownSubmit = (e: any) => e.origin?.kind === 'plugin' && e.origin?.name === MOD_NAME && e.origin?.asUser === true
const cmdWire = (on: any, o: CmdOpts = {}) => {
  const { submitGate, commandGate, abortGate, submitFails, abortHolds, plain, replyText, answer, drops, ...rest } = o
  const waits = holder()
  const log: { kind: string; e: any }[] = []
  // the test's engine, set by cmdReady, so that an abort can raise the aborted turn's turn.complete
  const engine: { $: any } = { $: null }
  const w = wire(on, {
    version: '2.1.341',
    home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'cli' },
    run: (e: any) => (e.argv[0] === '/bin/sh' ? runOk('Apple_Terminal ttys007\n') : runOk('')),
    fetch: (e: any) =>
      isWait(e)
        ? waits.hook()
        : String(e.url).includes('/v1/answer/')
          ? answer
          : plain !== undefined && String(e.init?.socketPath).includes(plain)
            ? ok
            : replyText !== undefined
              ? { value: { status: 200, ok: true, text: replyText } }
              : CMD_REPLY,
    ...rest,
  })
  on('prompt.submit', async (_: any, e: any) => {
    log.push({ kind: 'submit', e })
    // only the mod's own submits wait at the gate or fail; his typing, raised by a test, passes
    if (ownSubmit(e) && submitGate) await submitGate.hook()
    if (ownSubmit(e) && submitFails) throw new Error('rejected')
    // wait holds another session's message on its way in
    if (e.origin?.kind === 'peer') await drops?.wait
    if (!ownSubmit(e) && drops?.at === 'late') await prompt(engine.$, { prompt: e.text })
    if (!ownSubmit(e) && drops?.at) return { drop: 'dropped' }
    return { text: e.text }
  })
  on('command.run', async (_: any, e: any) => {
    log.push({ kind: 'command', e })
    if (commandGate) await commandGate.hook()
    return {}
  })
  on('turn.abort', async (_: any, e: any) => {
    log.push({ kind: 'abort', e })
    if (abortGate) await abortGate.hook()
    const $ = engine.$
    if ($ !== null && !(abortHolds ?? []).includes(e.turnId))
      void Promise.resolve()
        .then(() => turn($, { turnId: e.turnId, isAborted: true, reason: 'aborted' }))
        .catch(() => undefined)
    return { value: {} }
  })
  on('turn.start', (_: any, e: any) => ({ text: e.text, turnId: e.turnId }))
  // saved is read from the harness each time: a spread would copy its value at this moment, undefined
  return {
    ...w,
    get saved() {
      return w.saved
    },
    waits,
    log,
    engine,
  }
}
type CW = ReturnType<typeof cmdWire>
const cmdPost = (w: { sent: Sent[] }) => w.sent.filter(s => String(s.init.url).endsWith('/v1/session') && String(s.path).includes('com.halfmarblellc.upmonitor')).pop()?.body
const cmdState = async ($: any, w: CW) => {
  await $.session.measure({ context: w.usage.context, rateLimits: [], changed: [] })
  await w.clock.settle()
  return cmdPost(w).state
}
// What the mod itself submitted (as the user's), commanded, and aborted, in order
const mine = (w: CW) => w.log.filter(l => (l.kind === 'submit' && ownSubmit(l.e)) || l.kind !== 'submit').map(l => (l.kind === 'submit' ? `submit ${l.e.text}` : l.kind === 'command' ? `command ${l.e.command}` : `abort ${l.e.turnId}`))
const submitsOf = (w: CW) => w.log.filter(l => l.kind === 'submit' && ownSubmit(l.e)).map(l => ({ text: l.e.text }))
const cmdReady = async ($: any, w: CW) => {
  w.engine.$ = $
  await start($)
  await w.clock.settle()
}
const cidNow = async ($: any, w: CW): Promise<string> => (await cmdState($, w)).cid
const turnStart = ($: any, turnId: string, extra: object = {}) => $.turn.start({ text: 'a task', turnId, ...extra })
const tapCmd = (w: CW, word: string, id: string) => tapWith(w as unknown as HW, JSON.stringify({ cmd: word, id }))
// A session running a turn: its turn.start and its busy word
const running = async ($: any, w: CW, turnId = 'T1') => {
  await prompt($)
  await turnStart($, turnId)
  await w.clock.settle()
}
const WITH_BG = { background_tasks: [{ type: 'shell', id: 'b1' }] }

test('commands hook: an app that says "cmds":1 gets an id of 16 hex digits, and no cdone and no cflags until there is one', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const st = cmdPost(w).state
  expect(HID_RE.test(st.cid ?? '')).toBe(true)
  expect([st.cdone, st.cflags]).toEqual([undefined, undefined])
  expect(Object.keys(st).slice(-1)).toEqual(['cid'])
  expect(cmdPost(w).mod).toBe('1.31.0')
  expect(w.waits.count()).toBe(1)
})

test('commands hook: an app that does not say "cmds" gets a body that is the other\'s without cid, cdone and cflags', { options: { extraBundleIds: 'com.a.b' } }, async ($, on) => {
  const w = cmdWire(on, { plain: 'com.a.b' })
  await cmdReady($, w)
  await running($, w)
  const id = await cidNow($, w)
  await tapCmd(w, 'stop', id)
  await w.clock.settle()
  const posts = (who: string) => w.sent.filter(s => String(s.init.url).endsWith('/v1/session') && String(s.path).includes(who))
  const a = posts('com.halfmarblellc.upmonitor').pop()!.body
  const b = posts('com.a.b').pop()!.body
  expect(HID_RE.test(a.state.cid)).toBe(true)
  expect([a.state.cdone, a.state.cflags]).toEqual([id, 10])
  expect(['cid', 'cdone', 'cflags'].some(k => k in b.state)).toBe(false)
  expect(b.mod).toBe('1.31.0')
  const { cid: _c, cdone: _d, cflags: _f, ...stateA } = a.state
  expect(JSON.stringify({ ...a, state: stateA })).toBe(JSON.stringify(b))
})

test('commands hook: no id for Claude Code 2.1.340, for a desktop session, for a session that is not interactive, or where Terminal\'s tty is not the process\'s', async ($, on) => {
  const old = cmdWire(on, { version: '2.1.340' })
  await cmdReady($, old)
  expect('cid' in cmdPost(old).state).toBe(false)
})

test('commands hook: no id for a desktop session', async ($, on) => {
  const w = cmdWire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' } })
  await cmdReady($, w)
  expect('cid' in cmdPost(w).state).toBe(false)
})

test('commands hook: no id for a session that is not interactive', async ($, on) => {
  const w = cmdWire(on)
  await start($, false)
  await w.clock.settle()
  expect('cid' in cmdPost(w).state).toBe(false)
})

test('commands hook: no id where the process\'s tty is not Terminal\'s', async ($, on) => {
  const w = cmdWire(on, { run: (e: any) => (e.argv[0] === '/bin/sh' ? runOk('tmux ttys007\n') : runOk('')) })
  await cmdReady($, w)
  expect('cid' in cmdPost(w).state).toBe(false)
  expect(w.waits.count()).toBe(0)
})

test('commands hook: the id is replaced once per main turn: at its start, at its end and at a waiting word, never at a busy word or by a subagent', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const id0 = await cidNow($, w)
  // busy words: the user's prompt, a tool's end, a tool's failure
  await prompt($)
  await tool($)
  await toolFail($)
  expect(await cidNow($, w)).toBe(id0)
  // a subagent's words and turns
  await subStart($, 'ag1')
  await turnStart($, 'TA', { agentId: 'ag1' })
  await turn($, { agentId: 'ag1', turnId: 'TA' })
  await subStop($, 'ag1')
  expect(await cidNow($, w)).toBe(id0)
  // the main turn's start
  await turnStart($, 'T1')
  const id1 = await cidNow($, w)
  expect(HID_RE.test(id1)).toBe(true)
  expect(id1).not.toBe(id0)
  // many tool calls inside the turn leave it
  for (let i = 0; i < 5; i++) {
    await tool($, { tool_use_id: `t${i}` })
    await toolFail($, { tool_use_id: `f${i}` })
  }
  expect(await cidNow($, w)).toBe(id1)
  // a main waiting word: none while the question is open (an id is not offered under an ask), a new one after
  await perm($)
  expect('cid' in (await cmdState($, w))).toBe(false)
  await tool($)
  const id2 = await cidNow($, w)
  expect(HID_RE.test(id2)).toBe(true)
  expect([id2 !== id0, id2 !== id1]).toEqual([true, true])
  // the main turn's end
  await turn($, { turnId: 'T1' })
  const id3 = await cidNow($, w)
  expect([id3 !== id0, id3 !== id1, id3 !== id2]).toEqual([true, true, true])
})

for (const [word, text, turnRuns] of [
  ['quiet', QUIET_TEXT, false],
  ['notify', NOTIFY_TEXT, false],
  ['continue', CONTINUE_TEXT, false],
  ['quiet', QUIET_TEXT, true],
] as const)
  test(`commands hook: ${word}${turnRuns ? ' under a turn' : ' at idle'} submits its own constant`, async ($, on) => {
    const w = cmdWire(on)
    await cmdReady($, w)
    if (turnRuns) await running($, w)
    await tapCmd(w, word, await cidNow($, w))
    expect(submitsOf(w)).toEqual([{ text }])
  })

test('commands hook: the id is spent before the act: an update goes out with a new id, cdone and the pending flag while the submit is held; a second tap with the old id does nothing', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  const id = await cidNow($, w)
  await tapCmd(w, 'quiet', id)
  expect(submitsOf(w).length).toBe(1)
  const st = await cmdState($, w)
  expect([st.cdone, st.cflags]).toEqual([id, 2])
  expect(st.cid).not.toBe(id)
  // the wait loop did not wait for the act: it is parked again
  expect(w.waits.count()).toBe(1)
  await tapCmd(w, 'quiet', id)
  expect(submitsOf(w).length).toBe(1)
  // the act settles: the slot is cleared and the update says so
  gate.release(undefined)
  await w.clock.settle()
  const after = await cmdState($, w)
  expect(after.cflags).toBeUndefined()
  expect(after.cdone).toBe(id)
})

test('commands hook: an id that is not the one held changes nothing: no submit, the id and cdone stay', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const id = await cidNow($, w)
  const wrong = id === '0000000000000000' ? '1111111111111111' : '0000000000000000'
  await tapCmd(w, 'quiet', wrong)
  expect(submitsOf(w)).toEqual([])
  const st = await cmdState($, w)
  expect([st.cid, 'cdone' in st]).toEqual([id, false])
  // the id held still acts after it
  await tapCmd(w, 'quiet', id)
  expect(submitsOf(w).length).toBe(1)
  // and an earlier id, spent, does nothing
  await tapCmd(w, 'quiet', id)
  expect(submitsOf(w).length).toBe(1)
})

test('commands hook: a word the table refuses spends the id, submits nothing and leaves cdone as it was', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const id = await cidNow($, w)
  // stop at an idle session: nothing runs to stop
  await tapCmd(w, 'stop', id)
  expect(mine(w)).toEqual([])
  const st = await cmdState($, w)
  expect([st.cid !== id, HID_RE.test(st.cid), 'cdone' in st, 'cflags' in st]).toEqual([true, true, false, false])
  // an accepted word sets cdone; a refused one after it leaves that
  await tapCmd(w, 'notify', st.cid)
  const acted = await cmdState($, w)
  expect(acted.cdone).toBe(st.cid)
  await tapCmd(w, 'stop', acted.cid)
  expect(submitsOf(w).length).toBe(1)
  const refused = await cmdState($, w)
  expect([refused.cdone, refused.cid !== acted.cid]).toEqual([st.cid, true])
})

test('commands hook: a refused word gives the debug log one line: the state read, or the id held; a word that acts gives none', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  // the word does not fit: a stop at an idle session
  const id = await cidNow($, w)
  await tapCmd(w, 'stop', id)
  const state = (o: string) => ({ text: `command refused: stop, id ${id}: ${o}`, to: 'debug' })
  expect(w.logs.length).toBe(1)
  expect(w.logs[0]).toMatchObject(state('turnRuns=false background=false ask=false hold=none remote=false pending=none'))
  // the id is not the one held: that one is spent
  const held = await cidNow($, w)
  await tapCmd(w, 'quiet', id)
  expect(w.logs.length).toBe(2)
  expect(w.logs[1]).toMatchObject({ text: `command refused: quiet, id ${id}: the held id is ${held}`, to: 'debug' })
  expect(mine(w)).toEqual([])
  // the id held acts, with no line
  await tapCmd(w, 'notify', held)
  expect(submitsOf(w).length).toBe(1)
  expect(w.logs.length).toBe(2)
})

test('commands hook: with a tool request open no id is held, and the debug line of a refused word says so', async ($, on) => {
  const answer = holder()
  const w = cmdWire(on, { replyText: '{"wait":true,"cmds":1,"asks":4}', answer: answer.hook() })
  await cmdReady($, w)
  const id = await cidNow($, w)
  const asked = perm($, { tool_name: 'Bash', tool_input: { command: 'ls' }, cwd: '/home/t' })
  await w.clock.settle()
  expect('cid' in cmdPost(w).state).toBe(false)
  await tapCmd(w, 'quiet', id)
  expect(w.logs.length).toBe(1)
  expect(w.logs[0]).toMatchObject({ text: `command refused: quiet, id ${id}: no id is held`, to: 'debug' })
  expect(mine(w)).toEqual([])
  answer.release({ value: { status: 200, ok: true, text: '{"allow":true}' } })
  await asked
})

test('commands hook: the debug line of a refusal names the turn, the hold and the word that pends', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  await running($, w)
  await tapCmd(w, 'quiet', await cidNow($, w))
  await tapCmd(w, 'notify', await cidNow($, w))
  expect(w.logs.length).toBe(1)
  expect(w.logs[0].text).toContain('turnRuns=true background=false ask=false hold=none remote=false pending=quiet')
  await tapCmd(w, 'stop', await cidNow($, w))
  await tapCmd(w, 'remote', await cidNow($, w))
  expect(w.logs.length).toBe(2)
  expect(w.logs[1].text).toContain('command refused: remote, ')
  expect(w.logs[1].text).toContain('hold=stopped remote=false pending=stop')
  gate.release(undefined)
  await w.clock.settle()
})

test('commands hook: the debug line of a refusal names the background work and the remote mark; the remote that acts gives none', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await prompt($)
  await stop($, WITH_BG)
  await w.clock.settle()
  await tapCmd(w, 'remote', await cidNow($, w))
  expect(mine(w)).toEqual(['command remote-control'])
  expect(w.logs).toEqual([])
  await tapCmd(w, 'remote', await cidNow($, w))
  expect(mine(w)).toEqual(['command remote-control'])
  expect(w.logs.length).toBe(1)
  expect(w.logs[0].text).toContain('turnRuns=false background=true ask=false hold=none remote=true pending=none')
})

test('commands hook: a wait reply that carries more than a word and an id, or an unknown word, is refused whole and nothing is submitted', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const id = await cidNow($, w)
  await tapWith(w as unknown as HW, JSON.stringify({ cmd: 'quiet', id, text: 'rm -rf /' }))
  await tapWith(w as unknown as HW, JSON.stringify({ cmd: 'rm -rf /', id }))
  await tapWith(w as unknown as HW, JSON.stringify({ cmd: 'quiet' }))
  expect(mine(w)).toEqual([])
  expect(w.logs).toEqual([])
})

test('commands hook: stop under a turn aborts the main turn, waits STOP_WAIT_MS after the abort resolves, then submits STOP_TEXT with the default wait; stopped is set before the abort', async ($, on) => {
  const abort = holder()
  const w = cmdWire(on, { abortGate: abort })
  await cmdReady($, w)
  await running($, w, 'T7')
  await tapCmd(w, 'stop', await cidNow($, w))
  expect(mine(w)).toEqual(['abort T7'])
  // stopped and pending, the abort still open
  expect((await cmdState($, w)).cflags).toBe(10)
  await w.clock.advance(STOP_WAIT_MS + 1000)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T7'])
  abort.release(undefined)
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS - 1)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T7'])
  await w.clock.advance(1)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T7', `submit ${STOP_TEXT}`])
  expect(submitsOf(w)).toEqual([{ text: STOP_TEXT }])
  // the act settled: stopped stays, nothing pends
  expect((await cmdState($, w)).cflags).toBe(8)
})

test('commands hook: stop while only background work is listed submits STOP_TEXT at once, with no abort', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await prompt($)
  await stop($, WITH_BG)
  await w.clock.settle()
  await tapCmd(w, 'stop', await cidNow($, w))
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`])
  expect((await cmdState($, w)).cflags).toBe(8)
})

test('commands hook: continue ends a stop\'s hold and submits the word', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w)
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.advance(STOP_WAIT_MS)
  await w.clock.settle()
  expect((await cmdState($, w)).cflags).toBe(8)
  await turn($, { turnId: 'T1', isAborted: true })
  await tapCmd(w, 'continue', await cidNow($, w))
  expect(submitsOf(w).pop()).toEqual({ text: CONTINUE_TEXT })
  expect((await cmdState($, w)).cflags).toBeUndefined()
  // a stop and a continue that act give no debug line
  expect(w.logs).toEqual([])
})

test('commands hook: while stopped, quiet and remote are refused and the hold stays; notify acts and keeps it', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w)
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.advance(STOP_WAIT_MS)
  await w.clock.settle()
  await turn($, { turnId: 'T1', isAborted: true })
  const before = mine(w).length
  for (const word of ['quiet', 'remote']) await tapCmd(w, word, await cidNow($, w))
  expect(mine(w).length).toBe(before)
  expect((await cmdState($, w)).cflags).toBe(8)
  await tapCmd(w, 'notify', await cidNow($, w))
  expect(submitsOf(w).pop()).toEqual({ text: NOTIFY_TEXT })
  expect((await cmdState($, w)).cflags).toBe(8)
})

test('commands hook: stop at an idle session with nothing running sends nothing', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await prompt($)
  await stop($)
  await w.clock.settle()
  await tapCmd(w, 'stop', await cidNow($, w))
  expect(mine(w)).toEqual([])
  expect('cflags' in (await cmdState($, w))).toBe(false)
})

test('commands hook: every word but stop is refused while an act pends, a stop included while a stop pends', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  await running($, w)
  await tapCmd(w, 'quiet', await cidNow($, w))
  expect(submitsOf(w).length).toBe(1)
  for (const word of ['continue', 'quiet', 'notify', 'remote']) await tapCmd(w, word, await cidNow($, w))
  expect(mine(w)).toEqual([`submit ${QUIET_TEXT}`])
  // a stop acts, and a second stop is refused while it pends
  await tapCmd(w, 'stop', await cidNow($, w))
  expect(mine(w)[1]).toBe('abort T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  expect(mine(w).filter(m => m.startsWith('abort')).length).toBe(1)
  // the first prompt settles late: it leaves the stop's pending alone
  gate.release(undefined)
  await w.clock.settle()
  expect((await cmdState($, w)).cflags! & 2).toBe(2)
})

test('commands hook: stop with a prompt pending aborts the turn, then the turn that prompt starts, and submits STOP_TEXT once STOP_WAIT_MS pass with no turn started', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'quiet', await cidNow($, w))
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${QUIET_TEXT}`, 'abort T1'])
  // the pending prompt starts a turn of its own after the abort: aborted, and the wait starts again
  await w.clock.advance(100)
  await turnStart($, 'T2', { text: QUIET_TEXT })
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${QUIET_TEXT}`, 'abort T1', 'abort T2'])
  await w.clock.advance(2 * STOP_WAIT_MS - 101)
  await w.clock.settle()
  expect(mine(w).length).toBe(3)
  await w.clock.advance(1)
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${QUIET_TEXT}`, 'abort T1', 'abort T2', `submit ${STOP_TEXT}`])
})

test('commands hook: stop during many short calls: the turn a moved command\'s notice starts in the wait is aborted, STOP_TEXT goes after a span with none, and its own turn runs', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1'])
  // the command the abort moved to the background ends 1.5 s later; its notice starts a main turn
  await w.clock.advance(1500)
  await turnStart($, 'N1', { text: '<task-notification>\n<status>completed</status>\n</task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1'])
  // a subagent's turn is let be
  await turnStart($, 'S1', { agentId: 'ag1', text: 'a subagent' })
  await w.clock.settle()
  await w.clock.advance(2 * STOP_WAIT_MS - 1501)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1'])
  await w.clock.advance(1)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1', `submit ${STOP_TEXT}`])
  // the stop text's own turn runs, and a turn after it is let be: the guard is down
  await turnStart($, 'S2', { text: STOP_TEXT })
  await turnStart($, 'N2', { text: '<task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1', `submit ${STOP_TEXT}`])
  expect((await cmdState($, w)).cflags).toBe(8)
})

test('commands hook: a stop whose wait is never quiet submits STOP_TEXT after STOP_WAIT_ROUNDS spans', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  for (let i = 0; i < STOP_WAIT_ROUNDS; i += 1) {
    await w.clock.advance(STOP_WAIT_MS / 2)
    await turnStart($, `N${i}`, { text: 'a notice' })
    await w.clock.settle()
    await w.clock.advance(STOP_WAIT_MS / 2 - (i === STOP_WAIT_ROUNDS - 1 ? 1 : 0))
    await w.clock.settle()
  }
  expect(mine(w).filter(m => m.startsWith('submit'))).toEqual([])
  expect(mine(w).length).toBe(1 + STOP_WAIT_ROUNDS)
  await w.clock.advance(1)
  await w.clock.settle()
  expect(mine(w).pop()).toBe(`submit ${STOP_TEXT}`)
})

test('commands hook: his typing at the Mac during a stop\'s wait takes the guard down and ends the hold; STOP_TEXT is not sent and his turn runs', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await w.clock.advance(500)
  await ($ as any).prompt.submit({ text: 'typed', wait: false, origin: { kind: 'composer' } })
  await turnStart($, 'H1', { text: 'typed' })
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS * STOP_WAIT_ROUNDS)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1'])
  expect((await cmdState($, w)).cflags).toBeUndefined()
})

test('commands hook: stop while only background work is listed raises the guard too: a notice turn before the stop text\'s is aborted', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  await prompt($)
  await stop($, WITH_BG)
  await w.clock.settle()
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`])
  // the submit has not settled: a notice's turn starts first
  await turnStart($, 'N1', { text: '<task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`, 'abort N1'])
  await turnStart($, 'S1', { text: STOP_TEXT })
  gate.release(undefined)
  await w.clock.settle()
  await turnStart($, 'N2', { text: '<task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`, 'abort N1'])
})

test('commands hook: a turn the guard\'s abort leaves running is aborted again after the span, and STOP_TEXT is not sent while it is held', async ($, on) => {
  const w = cmdWire(on, { abortHolds: ['N1'] })
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await w.clock.advance(1500)
  await turnStart($, 'N1', { text: '<task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1'])
  // the span ends with N1 still held: it is aborted again, and no STOP_TEXT goes
  await w.clock.advance(STOP_WAIT_MS - 1500)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1', 'abort N1'])
  // this time it takes: N1 completes, aborted
  await turn($, { turnId: 'N1', isAborted: true, reason: 'aborted' })
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS - 1)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1', 'abort N1'])
  await w.clock.advance(1)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1', 'abort N1', `submit ${STOP_TEXT}`])
})

test('commands hook: a turn that stays held through every span is aborted at each, and STOP_TEXT goes after STOP_WAIT_ROUNDS spans', async ($, on) => {
  const w = cmdWire(on, { abortHolds: ['N1'] })
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await turnStart($, 'N1', { text: '<task-notification>' })
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS * STOP_WAIT_ROUNDS - 1)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', 'abort N1', ...Array(STOP_WAIT_ROUNDS - 1).fill('abort N1')])
  await w.clock.advance(1)
  await w.clock.settle()
  expect(mine(w).slice(-2)).toEqual(['abort N1', `submit ${STOP_TEXT}`])
})

test('commands hook: the session\'s end during a stop\'s wait takes the guard down, and STOP_TEXT is not sent', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await w.clock.advance(500)
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS * STOP_WAIT_ROUNDS)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1'])
})

test('commands hook: a prompt of his own by Remote Control (bridge) during a stop\'s wait takes the guard down: his turn runs and STOP_TEXT is not sent', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await w.clock.advance(500)
  await ($ as any).prompt.submit({ text: 'from the phone app', wait: false, origin: { kind: 'bridge' } })
  await turnStart($, 'R1', { text: 'from the phone app' })
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS * STOP_WAIT_ROUNDS)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1'])
  // the hold is his typing's at the Mac alone to end: a bridge keeps it
  expect((await cmdState($, w)).cflags).toBe(8)
})

test('commands hook: the guard comes down when the STOP_TEXT submit settles, before any turn starts', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  await prompt($)
  await stop($, WITH_BG)
  await w.clock.settle()
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  gate.release(undefined)
  await w.clock.settle()
  await turnStart($, 'N1', { text: '<task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`])
})

test('commands hook: a STOP_TEXT submit that never settles holds the guard at most twice STOP_WAIT_ROUNDS spans from when it went up', async ($, on) => {
  const gate = holder()
  const w = cmdWire(on, { submitGate: gate })
  await cmdReady($, w)
  await prompt($)
  await stop($, WITH_BG)
  await w.clock.settle()
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await w.clock.advance(2 * STOP_WAIT_MS * STOP_WAIT_ROUNDS - 1)
  await turnStart($, 'N1', { text: 'a message from another session' })
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`, 'abort N1'])
  await w.clock.advance(1)
  await w.clock.settle()
  await turnStart($, 'N2', { text: 'a message from another session' })
  await w.clock.settle()
  expect(mine(w)).toEqual([`submit ${STOP_TEXT}`, 'abort N1'])
})

test('commands hook: a guard the time limit takes down during a hung abort still lets STOP_TEXT go once the abort settles', async ($, on) => {
  const abort = holder()
  const w = cmdWire(on, { abortGate: abort })
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  // the abort hangs past the limit: the guard is down, and a turn that starts then is let be
  await w.clock.advance(2 * STOP_WAIT_MS * STOP_WAIT_ROUNDS)
  await w.clock.settle()
  await turnStart($, 'N1', { text: '<task-notification>' })
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1'])
  await turn($, { turnId: 'N1' })
  abort.release(undefined)
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1', `submit ${STOP_TEXT}`])
})

test('commands hook: his prompt after the time limit ran out during a hung abort still holds STOP_TEXT back, and his turn is not aborted', async ($, on) => {
  const abort = holder()
  const w = cmdWire(on, { abortGate: abort })
  await cmdReady($, w)
  await running($, w, 'T1')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  await w.clock.advance(2 * STOP_WAIT_MS * STOP_WAIT_ROUNDS)
  await w.clock.settle()
  await ($ as any).prompt.submit({ text: 'typed', wait: false, origin: { kind: 'composer' } })
  await turnStart($, 'H1', { text: 'typed' })
  await w.clock.settle()
  abort.release(undefined)
  await w.clock.settle()
  await w.clock.advance(STOP_WAIT_MS * STOP_WAIT_ROUNDS)
  await w.clock.settle()
  expect(mine(w)).toEqual(['abort T1'])
})

test('commands hook: remote runs /remote-control, sets the mark when the run resolves, and is never offered twice', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await tapCmd(w, 'remote', await cidNow($, w))
  expect(mine(w)).toEqual(['command remote-control'])
  const st = await cmdState($, w)
  expect(st.cflags).toBe(4)
  await tapCmd(w, 'remote', st.cid)
  expect(mine(w)).toEqual(['command remote-control'])
  expect((await cmdState($, w)).cflags).toBe(4)
})

test('commands hook: a /remote-control typed at the Mac sets the mark, and so does nothing else typed', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await ($ as any).command.run({ command: 'help', args: '', origin: { kind: 'composer' } })
  await w.clock.settle()
  expect('cflags' in (await cmdState($, w))).toBe(false)
  await ($ as any).command.run({ command: 'remote-control', args: '', origin: { kind: 'composer' } })
  await w.clock.settle()
  expect((await cmdState($, w)).cflags).toBe(4)
  // the mark is kept across a clear and goes with the session's end
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'clear' })
  await w.clock.settle()
  expect((await cmdState($, w)).cflags).toBe(4)
})

for (const hold of ['stop'] as const)
  test(`commands hook: his own typing at the Mac ends a ${hold}; a message from another session, a task's notice, a bridge or a kind not seen yet keeps it`, async ($, on) => {
    const w = cmdWire(on)
    await cmdReady($, w)
    await running($, w)
    await tapCmd(w, hold, await cidNow($, w))
    await w.clock.advance(STOP_WAIT_MS)
    await w.clock.settle()
    const want = 8
    expect([hold, (await cmdState($, w)).cflags]).toEqual([hold, want])
    for (const kind of ['peer', 'peer-send-message', 'task-notification', 'bridge', 'new-kind'])
      await ($ as any).prompt.submit({ text: 'x', wait: false, origin: { kind } })
    // a row with an agent id, even of kind composer
    await ($ as any).prompt.submit({ text: 'x', wait: false, origin: { kind: 'composer' }, agentId: 'ag1' })
    expect([hold, (await cmdState($, w)).cflags]).toEqual([hold, want])
    await ($ as any).prompt.submit({ text: 'typed', wait: false, origin: { kind: 'composer' } })
    await w.clock.settle()
    expect([hold, (await cmdState($, w)).cflags]).toEqual([hold, undefined])
  })

test('commands hook: a clear ends the hold and forgets the id acted on, keeps the remote mark, and gives a new id', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await running($, w)
  await tapCmd(w, 'remote', await cidNow($, w))
  await tapCmd(w, 'stop', await cidNow($, w))
  const before = await cmdState($, w)
  expect([before.cflags, HID_RE.test(before.cdone)]).toEqual([14, true])
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'clear' })
  await w.clock.settle()
  const after = await cmdState($, w)
  // the stop's act is still pending: a clear keeps the slot, so the pending bit (2) stays with the remote mark (4)
  expect([after.cflags, 'cdone' in after, HID_RE.test(after.cid), after.cid !== before.cid]).toEqual([6, false, true, true])
})

test('commands hook: a rejected act is not retried, and the slot is cleared', async ($, on) => {
  const w = cmdWire(on, { submitFails: true })
  await cmdReady($, w)
  const id = await cidNow($, w)
  await tapCmd(w, 'quiet', id)
  await w.clock.advance(60_000)
  await w.clock.settle()
  expect(submitsOf(w).length).toBe(1)
  const st = await cmdState($, w)
  expect([st.cdone, 'cflags' in st]).toEqual([id, false])
  expect(w.logs).toEqual([])
})

test('commands hook: nothing of a command that acts is stored in $.state or logged', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const id = await cidNow($, w)
  await tapCmd(w, 'quiet', id)
  expect(w.saved).toBeDefined()
  expect(JSON.stringify(w.saved)).not.toContain(id)
  for (const k of ['cid', 'cdone', 'cflags', 'hold', 'pending']) expect(JSON.stringify(w.saved)).not.toContain(k)
  expect(submitsOf(w).length).toBe(1)
  expect(w.logs).toEqual([])
})

test('commands hook: a permit answered from the phone (the busy word it raises) leaves the id: the id made after the question is the one the sends after it carry', async ($, on) => {
  const w = cmdWire(on, { replyText: '{"wait":true,"cmds":1,"asks":4}', answer: { value: { status: 200, ok: true, text: '{"allow":true}' } } })
  await cmdReady($, w)
  const id0 = await cidNow($, w)
  const r: any = await perm($, { tool_name: 'Bash', tool_input: { command: 'ls' }, cwd: '/home/t' })
  await w.clock.settle()
  expect(r.decision).toEqual({ behavior: 'allow' })
  // the waiting word replaced the id; the answer's busy word did not replace the one made since
  const id1 = await cidNow($, w)
  expect([HID_RE.test(id1), id1 !== id0]).toEqual([true, true])
  await tool($)
  expect(await cidNow($, w)).toBe(id1)
  expect(await cidNow($, w)).toBe(id1)
})

// ================================================================ the task table (tasksOf, state.tasks) and /usage-feed-tasks

const TASK_HEAD = '| # | Task | State | Time left (reasoned) |'
const TASK_SEP = '|---|---|---|---|'
const taskRow = (n: number) => `| ${n} | Step ${n} | done | — |`
const taskTable = (rows: number) => [TASK_HEAD, TASK_SEP, ...Array.from({ length: rows }, (_, i) => taskRow(i + 1))].join('\n')

test('tasksOf: a table after a bold Progress line gives the Progress line (marks kept), the header, the separator and the rows', () => {
  const text = `Here is where I am.\n\n**Progress: 2/3 tasks (66%)**\n\n${taskTable(3)}\n\nMore words.`
  expect(tasksOf(text)).toBe(`**Progress: 2/3 tasks (66%)**\n${taskTable(3)}`)
})

test('tasksOf: no Progress line, none within 12 lines above, or one over 200 units, gives the table alone', () => {
  expect(tasksOf(taskTable(2))).toBe(taskTable(2))
  const far = `**Progress: 1/2**\n${'x\n'.repeat(12)}${taskTable(2)}`
  expect(tasksOf(far)).toBe(taskTable(2))
  const near = `**Progress: 1/2**\n${'x\n'.repeat(11)}${taskTable(2)}`
  expect(tasksOf(near)).toBe(`**Progress: 1/2**\n${taskTable(2)}`)
  expect(tasksOf(`Progress: ${'p'.repeat(200)}\n${taskTable(1)}`)).toBe(taskTable(1))
  expect(tasksOf(`Progress: ${'p'.repeat(190)}\n${taskTable(1)}`)).toBe(`Progress: ${'p'.repeat(190)}\n${taskTable(1)}`)
})

test('tasksOf: the header takes any parenthetical after "Time left", any case and space; the nearest Progress line above wins', () => {
  for (const h of ['| # | Task | State | Time left |', '|#|Task|State|Time left (reasoned, 20 min)|', '| # | TASK | state | time left (measured) |'])
    expect(tasksOf(`${h}\n${TASK_SEP}\n| 1 | a | done | — |`)).toBe(`${h}\n${TASK_SEP}\n| 1 | a | done | — |`)
  expect(tasksOf(`Progress: old\nProgress: new\n${taskTable(1)}`)).toBe(`Progress: new\n${taskTable(1)}`)
})

test('tasksOf: the LAST table of the text wins, a table inside a code fence is read, and a table with no body row is none', () => {
  const second = `${TASK_HEAD}\n${TASK_SEP}\n| 1 | second | in progress | 5 min |`
  expect(tasksOf(`${taskTable(2)}\n\ntext\n\n${second}`)).toBe(second)
  expect(tasksOf(`\`\`\`\n${taskTable(2)}\n\`\`\``)).toBe(taskTable(2))
  // a later table with no rows is no table: the earlier one stands
  expect(tasksOf(`${taskTable(2)}\n\nthen\n${TASK_HEAD}\n${TASK_SEP}\n`)).toBe(taskTable(2))
})

test('tasksOf: header only, no State column, no separator, a row text that is not a table give null', () => {
  expect(tasksOf(`${TASK_HEAD}\n${TASK_SEP}`)).toBe(null)
  expect(tasksOf(`${TASK_HEAD}\n${TASK_SEP}\n`)).toBe(null)
  expect(tasksOf('| # | Task |\n|---|---|\n| 1 | a |')).toBe(null)
  expect(tasksOf('| # | Task | Time left |\n|---|---|---|\n| 1 | a | b |')).toBe(null)
  expect(tasksOf(`${TASK_HEAD}\n| 1 | a | done | b |`)).toBe(null)
  expect(tasksOf('')).toBe(null)
  expect(tasksOf('just words')).toBe(null)
})

test('tasksOf: 40 rows are kept, 45 become rows 1-39 and a marker row that counts the rest', () => {
  expect(tasksOf(taskTable(40))).toBe(taskTable(40))
  const t = tasksOf(taskTable(45))!
  const lines = t.split('\n')
  expect(lines.length).toBe(2 + 40)
  expect(lines[2]).toBe(taskRow(1))
  expect(lines[40]).toBe(taskRow(39))
  expect(lines[41]).toBe('| … | 6 more rows | | |')
  expect(tasksOf(taskTable(41))!.split('\n').pop()).toBe('| … | 2 more rows | | |')
})

test('tasksOf: the text is at most 4,000 units, whole rows are dropped from the end and the marker counts them', () => {
  const long = (n: number) => `| ${n} | ${'x'.repeat(200)} | done | — |`
  const text = [TASK_HEAD, TASK_SEP, ...Array.from({ length: 30 }, (_, i) => long(i + 1))].join('\n')
  const t = tasksOf(text)!
  expect(t.length).toBeLessThanOrEqual(4000)
  const lines = t.split('\n')
  const kept = lines.length - 3
  expect(lines[lines.length - 1]).toBe(`| … | ${30 - kept} more rows | | |`)
  // every kept row is whole
  for (const l of lines.slice(2, -1)) expect(l).toMatch(/^\| \d+ \| x{200} \| done \| — \|$/)
  // one row more would not have fitted
  const more = [...lines.slice(0, -1), long(kept + 1), `| … | ${30 - kept - 1} more rows | | |`].join('\n')
  expect(more.length).toBeGreaterThan(4000)
})

test('tasksOf: a refused character other than a newline is removed, a CR too, a tab becomes a space, rows are trimmed', () => {
  const text = `${TASK_HEAD}\r\n${TASK_SEP}\r\n| 1 | a\u202Eb\u200Bc\tz\u0000 | done |   |  \r\n  | 2 | d | x | y |`
  expect(tasksOf(text)).toBe(`${TASK_HEAD}\n${TASK_SEP}\n| 1 | abc z | done |   |\n| 2 | d | x | y |`)
  const t = tasksOf(`${TASK_HEAD}\n${TASK_SEP}\n| 1 | a\u00A0b\u2028c\uD800d | s | t |`)!
  expect(t.split('\n')[2]).toBe('| 1 | abcd | s | t |')
  expect(/[\p{Cc}\p{Cf}]/u.test(t.replace(/\n/g, ''))).toBe(false)
})

test('parseReply: "tasks":1 is read as steps is, any other value is not', () => {
  expect(parseReply('{"steps":1,"tasks":1}')).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false, permits: false, steps: true, tasks: true })
  expect(parseReply('{"tasks":2}').tasks).toBe(true)
  for (const bad of ['{}', '{"tasks":0}', '{"tasks":true}', '{"tasks":"1"}', '{"tasks":1.5}', '{"tasks":null}'])
    expect([bad, parseReply(bad).tasks]).toEqual([bad, undefined])
  expect(utf8Len(`{"tabs":true,"wait":true,"update":"${TOKEN}","asks":4,"steps":1,"tasks":1,"hand":1,"cmds":1}`)).toBeLessThanOrEqual(REPLY_MAX_BYTES)
})
const utf8Len = (t: string) => new TextEncoder().encode(t).length

test('buildUpdate: state.tasks is last in state, and only when given', () => {
  const rec = recOf()
  const withT = buildUpdate(emptySnap(), true, rec, 6, false, null, null, { cid: 'c', cflags: 4, tasks: { text: 'T', at: 5 } })
  expect(Object.keys(withT.state).pop()).toBe('tasks')
  expect(withT.state.tasks).toEqual({ text: 'T', at: 5 })
  expect('tasks' in buildUpdate(emptySnap(), true, rec, 6, false, null, null, {}).state).toBe(false)
  expect('tasks' in buildUpdate(emptySnap(), true, rec, 6, false, null, null, { tasks: null }).state).toBe(false)
})

test('buildUpdate: state.tasks_on is sent true or false only when given, right before tasks', () => {
  const rec = recOf()
  const on = buildUpdate(emptySnap(), true, rec, 6, false, null, null, { tasksOn: true, tasks: { text: 'T', at: 5 } })
  expect(on.state.tasks_on).toBe(true)
  expect(Object.keys(on.state).slice(-2)).toEqual(['tasks_on', 'tasks'])
  const off = buildUpdate(emptySnap(), true, rec, 6, false, null, null, { tasksOn: false })
  expect(off.state.tasks_on).toBe(false)
  expect(Object.keys(off.state).pop()).toBe('tasks_on')
  expect('tasks_on' in buildUpdate(emptySnap(), true, rec, 6, false, null, null, {}).state).toBe(false)
})

test('updateText: past the body limit the task table is dropped first, before the tabs', () => {
  const rec = recOf()
  const tabs = { read_at: 5, windows: [[{ n: 'one', f: 'p' }]] } as any
  const big = buildUpdate(emptySnap(), true, rec, 6, true, tabs, null, { tasks: { text: 'x'.repeat(3000), at: 5 } })
  const full = JSON.stringify(big)
  // limit just under the whole body: the table goes, the tabs stay
  const cut = updateText(big, { ...WIRE_LEGACY, bodyMax: full.length - 10 })
  expect(cut.droppedTabs).toBe(false)
  expect(JSON.parse(cut.text).state.tasks).toBeUndefined()
  expect(JSON.parse(cut.text).tabs).toEqual(tabs)
  // under the body with no table and no tabs, both go
  const tiny = updateText(big, { ...WIRE_LEGACY, bodyMax: 300 })
  expect(tiny.droppedTabs).toBe(true)
  expect(JSON.parse(tiny.text).state.tasks).toBeUndefined()
  // a body that fits keeps it
  expect(JSON.parse(updateText(big, WIRE_FULL).text).state.tasks.text.length).toBe(3000)
})

const TASKS_REPLY = { value: { status: 200, ok: true, text: '{"steps":1,"tasks":1}' } }
const tasksAsking = (on: any, o: Opts = {}) => wire(on, { fetch: () => TASKS_REPLY, ...o })

test('hook: an app that said "tasks":1 gets state.tasks in every update from the read until a later table replaces it', async ($, on) => {
  const w = tasksAsking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await tick($, w, 3000)
  await says($, `**Progress: 1/2**\n${taskTable(2)}`)
  await tick($, w, 2000)
  let b = await body($, w)
  expect(b.state.tasks.text).toBe(`**Progress: 1/2**\n${taskTable(2)}`)
  near(b.state.tasks.at, SEC + 3)
  expect(Object.keys(b.state).pop()).toBe('tasks')
  expect('tasks_on' in b.state).toBe(false)
  b = await body($, w)
  expect(b.state.tasks.text).toBe(`**Progress: 1/2**\n${taskTable(2)}`)
  await says($, taskTable(3))
  expect((await body($, w)).state.tasks.text).toBe(taskTable(3))
  // a reply with no table changes nothing
  await says($, 'Working.')
  expect((await body($, w)).state.tasks.text).toBe(taskTable(3))
})

test('hook: the table is kept at rest and with no prompt of the user; a subagent\'s text never sets it', async ($, on) => {
  const w = tasksAsking(on)
  await start($)
  await w.clock.settle()
  // no user prompt has been seen
  await says($, taskTable(1))
  expect((await body($, w)).state.tasks.text).toBe(taskTable(1))
  await says($, taskTable(4), 'agent-1')
  expect((await body($, w)).state.tasks.text).toBe(taskTable(1))
  await hisPrompt($, w)
  await stop($)
  await w.clock.settle()
  const b = await body($, w)
  expect(b.state.prompt).toBeUndefined()
  expect(b.state.tasks.text).toBe(taskTable(1))
})

test('hook: an app that did not say "tasks" gets none, though the table is kept for one that does', async ($, on) => {
  const w = asking(on)
  await start($)
  await w.clock.settle()
  await says($, taskTable(2))
  const b = await body($, w)
  expect('tasks' in b.state).toBe(false)
  expect('tasks_on' in b.state).toBe(false)
  expect(JSON.stringify(b)).not.toContain('Step 1')
})

test('hook: an app that said "tasks":1 gets state.tasks_on while the conversation has had no table: false until /usage-feed-tasks on, true after it, false after off', async ($, on) => {
  const w = tasksAsking(on)
  on('session.messages', () => ({ value: [] }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($)
  await w.clock.settle()
  expect((await body($, w)).state.tasks_on).toBe(false)
  const run = (args: string) => ($ as any).command.run({ command: 'usage-feed-tasks', args, origin: { kind: 'composer' } })
  await run('on')
  let b = await body($, w)
  expect(b.state.tasks_on).toBe(true)
  expect('tasks' in b.state).toBe(false)
  await run('off')
  b = await body($, w)
  expect(b.state.tasks_on).toBe(false)
})

test('hook: once the conversation has had a table, tasks_on is left out, kept in the snapshot, and a clear sends it again', async ($, on) => {
  const w = tasksAsking(on)
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($)
  await w.clock.settle()
  expect((await body($, w)).state.tasks_on).toBe(false)
  expect(w.saved?.tasksHad).toBeUndefined()
  await says($, taskTable(2))
  let b = await body($, w)
  expect(b.state.tasks).toBeDefined()
  expect('tasks_on' in b.state).toBe(false)
  expect(w.saved?.tasksHad).toBe(true)
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'clear' })
  await w.clock.settle()
  expect(w.saved?.tasksHad).toBeUndefined()
  b = await body($, w)
  expect('tasks' in b.state).toBe(false)
  expect(b.state.tasks_on).toBe(false)
})

test('hook: after a reload a snapshot that says the table was had sends no tasks_on, though no table is held', async ($, on) => {
  const w = tasksAsking(on, { seed: { seq: 41, main: `idle ${NOW / 1000}`, agents: {}, interactive: true, tasksHad: true } })
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($)
  await w.clock.settle()
  const b = await body($, w)
  expect('tasks' in b.state).toBe(false)
  expect('tasks_on' in b.state).toBe(false)
  expect(w.saved?.tasksHad).toBe(true)
})

test('hook: a session whose /usage-feed-tasks the engine refused sends no tasks_on to an app that said "tasks":1', async ($, on) => {
  const w = tasksAsking(on)
  on('command.register', () => {
    throw new Error('a built-in\'s name is refused')
  })
  await start($)
  await w.clock.settle()
  const b = await body($, w)
  expect(b.state).toHaveProperty('main')
  expect('tasks_on' in b.state).toBe(false)
})

// The install option tasksDefault (1.22.0): every new session starts with /usage-feed-tasks on
test('tasksDefaultOn: "on" or "true" in any case with spaces around, or true; anything else is off', () => {
  for (const v of ['on', 'ON', ' On ', 'true', 'TRUE', true]) expect(tasksDefaultOn(v)).toBe(true)
  for (const v of ['off', '', ' ', 'yes', '1', 'onn', 'o n', undefined, null, false, 1, {}, ['on']]) expect(tasksDefaultOn(v)).toBe(false)
})

test('applyTasksDefault: sets the flag only where the session has never set it', () => {
  expect(applyTasksDefault(emptySnap())?.tasksPrompt).toBe(true)
  expect(applyTasksDefault({ ...emptySnap(), tasksPrompt: false })).toBeNull()
  expect(applyTasksDefault({ ...emptySnap(), tasksPrompt: true })).toBeNull()
  const s = { ...emptySnap(), seq: 7, main: 'idle 5', tasksHad: true }
  expect(applyTasksDefault(s)).toEqual({ ...s, tasksPrompt: true })
})

const tasksSections = async ($: any) =>
  (((await $.prompt.compose({ promptModel: 'claude-test-model', outputStyle: null, tools: [], traits: [], surfaces: [], sections: [{ id: 'base', text: 'B', scope: 'session' }] })) as any).sections as any[])

test('hook: with tasksDefault on, a new session has the flag on from its start: the section in the first compose, tasks_on true, and off typed later stays off over a second start', { options: { tasksDefault: 'on' } }, async ($, on) => {
  const w = tasksAsking(on)
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  on('session.messages', () => ({ value: [] }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBe(true)
  expect(await tasksSections($)).toEqual([
    { id: 'base', text: 'B', scope: 'session' },
    { id: 'usage-feed:tasks', text: WHERE_ARE_YOU_PROMPT, scope: 'session' },
  ])
  expect((await body($, w)).state.tasks_on).toBe(true)
  expect(await ($ as any).command.run({ command: 'usage-feed-tasks', args: 'off', origin: { kind: 'composer' } })).toEqual({ text: TASKS_OFF_NOTE, context: [TASKS_OFF_NOTE] })
  expect(w.saved?.tasksPrompt).toBe(false)
  await start($)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBe(false)
  expect((await tasksSections($)).map((x: any) => x.id)).toEqual(['base'])
  expect((await body($, w)).state.tasks_on).toBe(false)
})

test('hook: with tasksDefault on, a snapshot that has the flag off (after a reload) stays off', { options: { tasksDefault: 'on' } }, async ($, on) => {
  const w = tasksAsking(on, { seed: { seq: 41, main: `idle ${NOW / 1000}`, agents: {}, interactive: true, tasksPrompt: false } })
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBe(false)
  expect((await tasksSections($)).map((x: any) => x.id)).toEqual(['base'])
  expect((await body($, w)).state.tasks_on).toBe(false)
})

test('hook: with tasksDefault off, or not set, a new session starts with the flag unset and no section', { options: { tasksDefault: 'off' } }, async ($, on) => {
  const w = tasksAsking(on)
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBeUndefined()
  expect((await tasksSections($)).map((x: any) => x.id)).toEqual(['base'])
  expect((await body($, w)).state.tasks_on).toBe(false)
})

test('scriptedRun: not interactive and an sdk entry point; a desktop or terminal session, or any interactive one, is not', () => {
  expect(scriptedRun(false, 'sdk-cli')).toBe(true)
  expect(scriptedRun(false, 'sdk-ts')).toBe(true)
  expect(scriptedRun(undefined, 'sdk-py')).toBe(true)
  expect(scriptedRun(false, 'claude-desktop')).toBe(false)
  expect(scriptedRun(false, 'cli')).toBe(false)
  expect(scriptedRun(false, undefined)).toBe(false)
  expect(scriptedRun(false, null)).toBe(false)
  expect(scriptedRun(true, 'sdk-cli')).toBe(false)
})

test('hook: with tasksDefault on, a claude -p run (not interactive, entry point sdk-cli) is left unset, with no section', { options: { tasksDefault: 'on' } }, async ($, on) => {
  const w = tasksAsking(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' } })
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($, false)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBeUndefined()
  expect((await tasksSections($)).map((x: any) => x.id)).toEqual(['base'])
})

test('hook: with tasksDefault on, a desktop-app session (not interactive at session.start, entry point claude-desktop) starts with the flag on', { options: { tasksDefault: 'on' } }, async ($, on) => {
  const w = tasksAsking(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' } })
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  await start($, false)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBe(true)
  expect((await tasksSections($)).map((x: any) => x.id)).toEqual(['base', 'usage-feed:tasks'])
})

test('hook: with tasksDefault on and the command name refused, nothing is set and nothing is added to the prompt', { options: { tasksDefault: 'on' } }, async ($, on) => {
  const w = tasksAsking(on)
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  on('command.register', () => {
    throw new Error('a built-in\'s name is refused')
  })
  await start($)
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBeUndefined()
  expect((await tasksSections($)).map((x: any) => x.id)).toEqual(['base'])
  expect('tasks_on' in (await body($, w)).state).toBe(false)
})

test('afterClear: forgets that the conversation had a table, keeps the /usage-feed-tasks setting', () => {
  const s = afterClear({ ...emptySnap(), tasksHad: true, tasksPrompt: true }, 7)
  expect(s.tasksHad).toBeUndefined()
  expect(s.tasksPrompt).toBe(true)
})

test('hook: a clear and the end of the session forget the table', async ($, on) => {
  const w = tasksAsking(on)
  await start($)
  await w.clock.settle()
  await says($, taskTable(2))
  expect((await body($, w)).state.tasks).toBeDefined()
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'clear' })
  await w.clock.settle()
  expect('tasks' in (await body($, w)).state).toBe(false)
})

test('hook: no app asks, no table is read from a reply, and one kept is dropped when none asks any more', async ($, on) => {
  const w = wire(on, { fetch: () => ({ value: { status: 200, ok: true, text: '{}' } }) })
  await start($)
  await w.clock.settle()
  await says($, taskTable(2))
  expect('tasks' in (await body($, w)).state).toBe(false)
  const p = emptyProgress()
  noteRow(p, { door: 'response', message: { content: [{ type: 'text', text: taskTable(2) }] }, origin: { kind: 'model' } }, true, 5000)
  expect(p.tasks).toEqual({ text: taskTable(2), at: 5000 })
  clearUnasked(p)
  expect(p.tasks).toBe(null)
  noteRow(p, { door: 'response', message: { content: [{ type: 'text', text: taskTable(2) }] }, origin: { kind: 'model' } }, true, 6000)
  clearAll(p)
  expect(p.tasks).toBe(null)
})

// The task table as a Bash call (1.20.0): noteRow reads it as it reads a reply's table
let callN = 0
const tableCall = (command: string, agentId?: string): any => ({
  door: 'response',
  message: { content: [{ type: 'tool_use', id: `tc${(callN += 1)}`, name: 'Bash', input: { command } }] },
  origin: { kind: 'model' },
  ...(agentId !== undefined ? { agentId } : {}),
})
const replyRow = (text: string): any => ({ door: 'response', message: { content: [{ type: 'text', text }] }, origin: { kind: 'model' } })

test('noteRow: a main table call sets the table, with and without a kept prompt; with one it sets the percentage too', () => {
  const p = emptyProgress()
  noteRow(p, tableCall(`echo '${CALL_TABLE}'`), true, 5000)
  expect(p.tasks).toEqual({ text: CALL_TABLE, at: 5000 })
  expect(p.prompt).toBe(null)
  const k = emptyProgress()
  k.prompt = { at: 1000 }
  noteRow(k, tableCall(`echo "${CALL_TABLE}"`), true, 6000)
  expect(k.tasks).toEqual({ text: CALL_TABLE, at: 6000 })
  expect(k.prompt).toEqual({ at: 1000, pct: 40, pctAt: 6000 })
  // what is kept is the table tasksOf gives back, not the whole echo text
  const text = `intro\n${'x\n'.repeat(13)}${CALL_TABLE}\nnot a row`
  expect(tasksCallOf('Bash', { command: `echo '${text}'` })).toBe(text)
  expect(tasksOf(text)).toBe(CALL_TABLE)
  const w = emptyProgress()
  noteRow(w, tableCall(`echo '${text}'`), true, 9000)
  expect(w.tasks).toEqual({ text: CALL_TABLE, at: 9000 })
})

test('noteRow: a subagent\'s table call, a multi-line echo with no table, a refused shape, and any call while no app asks set nothing', () => {
  const p = emptyProgress()
  p.prompt = { at: 1000, pct: 10, pctAt: 2000 }
  noteRow(p, tableCall(`echo '${CALL_TABLE}'`, 'agent-1'), true, 5000)
  noteRow(p, tableCall("echo 'Progress: 3/5 tasks (60%)\nno table here'"), true, 5100)
  noteRow(p, tableCall(`echo '${CALL_TABLE.replace('Read the code', "Read the user's code")}'`), true, 5200)
  noteRow(p, tableCall(`ls; echo '${CALL_TABLE}'`), true, 5300)
  noteRow(p, tableCall(`echo '${CALL_TABLE}'`), false, 5400)
  expect(p.tasks).toBe(null)
  expect(p.prompt).toEqual({ at: 1000, pct: 10, pctAt: 2000 })
  // another tool with the same input is not read either
  noteRow(p, { door: 'response', message: { content: [{ type: 'tool_use', id: 'r1', name: 'Read', input: { command: `echo '${CALL_TABLE}'` } }] }, origin: { kind: 'model' } }, true, 5500)
  expect(p.tasks).toBe(null)
})

test('noteRow: the newer of a table call and a reply\'s table wins, both ways; a one-line echo still goes to progressCallOf alone', () => {
  const p = emptyProgress()
  noteRow(p, tableCall(`echo '${CALL_TABLE}'`), true, 5000)
  noteRow(p, replyRow(taskTable(2)), true, 6000)
  expect(p.tasks).toEqual({ text: taskTable(2), at: 6000 })
  noteRow(p, tableCall(`echo '${CALL_TABLE}'`), true, 7000)
  expect(p.tasks).toEqual({ text: CALL_TABLE, at: 7000 })
  const k = emptyProgress()
  k.prompt = { at: 1000 }
  noteRow(k, tableCall("echo 'Progress: 3/5 tasks (60%)'"), true, 8000)
  expect(k.prompt).toEqual({ at: 1000, pct: 60, pctAt: 8000 })
  expect(k.tasks).toBe(null)
})

test('hook: a mid-turn reply filed as thinking drops the table, and a table call after it puts the table in the next update\'s state.tasks', async ($, on) => {
  const w = tasksAsking(on)
  await start($)
  await w.clock.settle()
  await hisPrompt($, w)
  await tick($, w, 3000)
  await append($, 'response', [{ type: 'thinking', thinking: 'Claude reported 2 of 5 tasks.' }], { kind: 'model' })
  expect('tasks' in (await body($, w)).state).toBe(false)
  await opens($, 'tcall-1', 'Bash', { command: `echo '${CALL_TABLE}'` })
  const b = await body($, w)
  expect(b.state.tasks.text).toBe(CALL_TABLE)
  expect(Object.keys(b.state).pop()).toBe('tasks')
})

// The prompt of /usage-feed-tasks on: the approved text, byte for byte. The first md5 is of the
// block's lines as a file holds them (each ends in a newline), the second of the constant as it stands (no final newline).
const PROMPT_LINES_MD5 = '2cb7601ad1e7cd8bb4cba69becba12c2'
const PROMPT_MD5 = 'f60ff134f22795d7f057b732a138a94b'
// MD5 of a text's UTF-8 bytes, as lowercase hex (RFC 1321); a hooks module may import nothing but its own files
const md5Hex = (text: string): string => {
  const bytes = Array.from(new TextEncoder().encode(text))
  const bits = bytes.length * 8
  bytes.push(0x80)
  while (bytes.length % 64 !== 56) bytes.push(0)
  for (let i = 0; i < 8; i++) bytes.push(i < 4 ? (bits >>> (8 * i)) & 255 : 0)
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0)
  const R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let o = 0; o < bytes.length; o += 64) {
    const M = Array.from({ length: 16 }, (_, i) => (bytes[o + 4 * i]! | (bytes[o + 4 * i + 1]! << 8) | (bytes[o + 4 * i + 2]! << 16) | (bytes[o + 4 * i + 3]! << 24)) >>> 0)
    let [A, B, C, D] = [a0, b0, c0, d0]
    for (let i = 0; i < 64; i++) {
      let F: number
      let g: number
      if (i < 16) [F, g] = [(B & C) | (~B & D), i]
      else if (i < 32) [F, g] = [(D & B) | (~D & C), (5 * i + 1) % 16]
      else if (i < 48) [F, g] = [B ^ C ^ D, (3 * i + 5) % 16]
      else [F, g] = [C ^ (B | ~D), (7 * i) % 16]
      const t = (A + (F >>> 0) + K[i]! + M[g]!) >>> 0
      const r = R[(i >> 4) * 4 + (i % 4)]!
      ;[A, D, C] = [D, C, B]
      B = (B + (((t << r) | (t >>> (32 - r))) >>> 0)) >>> 0
    }
    a0 = (a0 + A) >>> 0
    b0 = (b0 + B) >>> 0
    c0 = (c0 + C) >>> 0
    d0 = (d0 + D) >>> 0
  }
  return [a0, b0, c0, d0].map(v => [0, 8, 16, 24].map(sh => ((v >>> sh) & 255).toString(16).padStart(2, '0')).join('')).join('')
}
test('prompt: WHERE_ARE_YOU_PROMPT is the approved block byte for byte (md5 of its lines, and of the constant)', () => {
  const md5 = md5Hex
  expect(md5('abc')).toBe('900150983cd24fb0d6963f7d28e17f72')
  expect(md5(WHERE_ARE_YOU_PROMPT)).toBe(PROMPT_MD5)
  expect(md5(`${WHERE_ARE_YOU_PROMPT}\n`)).toBe(PROMPT_LINES_MD5)
  expect(WHERE_ARE_YOU_PROMPT.split('\n').length).toBe(76)
})

test('prompt: the echo the block asks for, filled in, is a call progressCallOf reads, and its line gives the percent', () => {
  const asked = WHERE_ARE_YOU_PROMPT.match(/`(echo '[^`\n]*')`/)
  expect(asked?.[1]).toBe("echo 'Progress: <done>/<total> tasks (<percent>%)'")
  const command = asked![1]!.replace('<done>', '3').replace('<total>', '5').replace('<percent>', '60')
  const line = progressCallOf('Bash', { command })
  expect(line).toBe('Progress: 3/5 tasks (60%)')
  expect(percentOf(line!)).toBe(60)
})

test('prompt: the table call the block asks for, filled in, is read by tasksCallOf, tasksOf gives the table back and percentOf the percent', () => {
  expect(WHERE_ARE_YOU_PROMPT).toContain("so `echo '`, then the bold")
  expect(WHERE_ARE_YOU_PROMPT).toContain("then the table's lines, then `'`")
  const opening = WHERE_ARE_YOU_PROMPT.match(/so `(echo ')`/)![1]!
  const progress = WHERE_ARE_YOU_PROMPT.match(/PROGRESS LINE, in bold: "([^"]*)"/)![1]!
  expect(progress).toBe('Progress: <done>/<total> tasks (<percent>%).')
  const header = WHERE_ARE_YOU_PROMPT.split('\n').map(l => l.trim()).find(l => l.startsWith('| # |'))!
  expect(header).toBe('| # | Task | State | Time left (reasoned) |')
  const bold = `**${progress.replace('<done>', '2').replace('<total>', '5').replace('<percent>', '40')}**`
  const table = [bold, header, '|---|---|---|---|', '| 1 | Read the code | done | — |', '| 2 | Write the reader | in progress ← I am here | 10 min |'].join('\n')
  const command = `${opening}${table}'`
  const text = tasksCallOf('Bash', { command })
  expect(text).toBe(table)
  expect(tasksOf(text!)).toBe(table)
  expect(percentOf(text!)).toBe(40)
})

test('tasksArg, applyTasksPrompt: on and off, anything else is a usage line; a flag already so changes nothing', () => {
  expect([tasksArg('on'), tasksArg(' OFF '), tasksArg(''), tasksArg('maybe'), tasksArg(undefined)]).toEqual(['on', 'off', null, null, null])
  const s = emptySnap()
  expect(applyTasksPrompt(s, false)).toBe(null)
  expect(applyTasksPrompt(s, true)?.tasksPrompt).toBe(true)
  expect(applyTasksPrompt({ ...s, tasksPrompt: true }, true)).toBe(null)
  expect(applyTasksPrompt({ ...s, tasksPrompt: true }, false)?.tasksPrompt).toBe(false)
})

test('madeRequest: a conversation has made a request once its rows hold a reply, a prompt or a compaction\'s summary; rows of local commands alone, or none, have not; rows it cannot read count as a request', () => {
  const row = (role: string, text: string) => ({ role, text })
  // measured live (2.1.351): a fresh conversation lists no rows before its first prompt; a cleared one lists the clear
  expect(madeRequest([])).toBe(false)
  expect(madeRequest([row('user', '<command-name>/clear</command-name>\n            <command-message>clear</command-message>')])).toBe(false)
  expect(madeRequest([
    row('user', '<local-command-caveat>Caveat: the command below was run directly</local-command-caveat>'),
    row('user', '<command-name>/model</command-name>'),
    row('user', '<local-command-stdout>Set model to Opus</local-command-stdout>'),
    row('user', '  <bash-input>ls</bash-input>'),
    row('user', '<bash-stdout>a b</bash-stdout><bash-stderr></bash-stderr>'),
  ])).toBe(false)
  // after a prompt, and after `claude --continue` of a conversation that had one
  expect(madeRequest([row('user', 'Reply with the single word ok'), row('assistant', 'ok')])).toBe(true)
  expect(madeRequest([row('user', '<command-name>/clear</command-name>'), row('assistant', '')])).toBe(true)
  // a resume of a compacted conversation reads the summary, a user row, and the compact command's rows
  expect(madeRequest([
    row('user', 'This session is being continued from a previous conversation that ran out of context.'),
    row('user', '<command-name>/compact</command-name>'),
    row('user', '<local-command-stdout>Compacted</local-command-stdout>'),
  ])).toBe(true)
  // a summary that quotes a command's markup inside its text is still a request: only a row that opens with markup is a command's
  expect(madeRequest([row('user', 'This session is being continued. Earlier: <command-name>/model</command-name> was run.')])).toBe(true)
  // a prompt whose turn stopped before its first request counts too (the block may then be sent twice, never not at all)
  expect(madeRequest([row('user', '<command-name>/clear</command-name>'), row('user', 'Do the thing')])).toBe(true)
  // markup the list does not know is a request, and so are rows that cannot be read
  expect(madeRequest([row('user', '<command-new>/x</command-new>')])).toBe(true)
  expect(madeRequest({ deny: 'unread' })).toBe(true)
})

test('hook: the session section holds the prompt whenever the flag is on; /usage-feed-tasks on sends it in its context too once the main conversation\'s rows show a request (after a resume or a reload too: the rows decide, not a mark), again on a repeat; turns, swaps and compactions change nothing but the rows; off removes it and sends only its note; no argument shows the usage; the flag is in the snapshot', async ($, on) => {
  const w = wire(on)
  on('prompt.compose', (_: any, e: any) => ({ sections: e.sections }))
  const summary = [{ role: 'user', text: 'summary', toolUses: [] }]
  on('session.compact', () => ({ messages: summary }))
  on('session.load', () => ({ skip: 'no swap in the kit' }))
  on('turn.start', (_: any, e: any) => ({ text: e.text, turnId: e.turnId }))
  // the main conversation's rows, as the engine would list them, or a refusal
  let rows: any = []
  const reads: any[] = []
  on('session.messages', (_: any, e: any) => {
    reads.push(e)
    return { value: rows }
  })
  const registered: any[] = []
  on('command.register', (_: any, e: any) => {
    registered.push(e)
    return { value: { command: e.name } }
  })
  await start($)
  await w.clock.settle()
  const run = (args: string) => ($ as any).command.run({ command: 'usage-feed-tasks', args, origin: { kind: 'composer' } })
  const sections = async () => ((await ($ as any).prompt.compose({ promptModel: 'claude-test-model', outputStyle: null, tools: [], traits: [], surfaces: [], sections: [{ id: 'base', text: 'B', scope: 'session' }] })) as any).sections
  const ids = async () => (await sections()).map((x: any) => x.id)
  const noteOnly = { text: TASKS_ON_NOTE, context: [TASKS_ON_NOTE] }
  const withBlock = { text: TASKS_ON_NOTE, context: [TASKS_ON_NOTE, WHERE_ARE_YOU_PROMPT] }
  expect(registered).toEqual([{ name: 'usage-feed-tasks', description: "Show this session's task table on your iPhone: on or off", argumentHint: 'on | off' }])
  // the read at the start, for the state a resumed conversation was left in
  expect(reads).toEqual([{ as: 'api', last: STAND_ROWS }])
  reads.length = 0
  expect(await ids()).toEqual(['base'])
  expect(await run('')).toMatchObject({ text: TASKS_USAGE })
  expect(await run('sideways')).toMatchObject({ text: TASKS_USAGE })
  expect(await ids()).toEqual(['base'])
  expect(reads).toEqual([])
  // no rows yet: the note alone, and the section, which goes out with the first request
  expect(await run('on')).toEqual(noteOnly)
  expect(reads).toHaveLength(1)
  expect(reads[0]?.agentId).toBeUndefined()
  // the whole main conversation is read, not a cut of it
  expect(reads[0]?.last).toBeUndefined()
  expect(reads[0]?.after).toBeUndefined()
  await w.clock.settle()
  expect(w.saved.tasksPrompt).toBe(true)
  expect(await sections()).toEqual([
    { id: 'base', text: 'B', scope: 'session' },
    { id: 'usage-feed:tasks', text: WHERE_ARE_YOU_PROMPT, scope: 'session' },
  ])
  // a main turn and a subagent's turn set nothing: while the rows show no request, the note goes alone
  await turnStart($, 'sub-turn', { agentId: 'agent-1' })
  await turnStart($, 'turn-1')
  expect(await run('on')).toEqual(noteOnly)
  // rows that show a request (as after a prompt, or a resume or reload of a conversation that had one): the block too,
  // again on a repeat, and the section stays
  rows = [{ role: 'user', text: 'Reply with the single word ok', toolUses: [] }, { role: 'assistant', text: 'ok', toolUses: [] }]
  expect(await run('on')).toEqual(withBlock)
  expect(await run('on')).toEqual(withBlock)
  // a local command after the reply (its rows newest) leaves it a conversation that has made a request
  rows = [...rows, { role: 'user', text: '<command-name>/model</command-name>', toolUses: [] }, { role: 'user', text: '<local-command-stdout>Set model</local-command-stdout>', toolUses: [] }]
  expect(await run('on')).toEqual(withBlock)
  await w.clock.settle()
  expect(w.saved.tasksPrompt).toBe(true)
  expect(await ids()).toEqual(['base', 'usage-feed:tasks'])
  // a refused swap and a main compaction change nothing; the section is composed whenever the flag is on
  await ($ as any).session.load({ messages: [] }).catch(() => undefined)
  await ($ as any).session.compact({ trigger: 'auto', messages: summary })
  expect(await run('on')).toEqual(withBlock)
  expect(await ids()).toEqual(['base', 'usage-feed:tasks'])
  // a clear's rows hold only the clear: the note alone again
  rows = [{ role: 'user', text: '<command-name>/clear</command-name>', toolUses: [] }]
  expect(await run('on')).toEqual(noteOnly)
  // rows that cannot be read count as a request
  rows = { deny: 'refused by a hook above' }
  expect(await run('on')).toEqual(withBlock)
  rows = []
  expect(await run('off')).toEqual({ text: TASKS_OFF_NOTE, context: [TASKS_OFF_NOTE] })
  await w.clock.settle()
  expect(w.saved.tasksPrompt).toBe(false)
  expect(await ids()).toEqual(['base'])
})

test('hook: another command passes through the mod\'s command hooks; the remote-control mark still works beside the tasks command', async ($, on) => {
  const w = wire(on)
  on('command.run', () => ({ text: 'help text' }))
  await start($)
  await w.clock.settle()
  const r = await ($ as any).command.run({ command: 'help', args: 'on', origin: { kind: 'composer' } })
  expect(r).toEqual({ text: 'help text' })
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBeUndefined()
})

test('hook: a command name the engine refuses is not served: /usage-feed-tasks then goes to whatever owns it, and the flag stays off', async ($, on) => {
  const w = wire(on)
  on('command.register', () => {
    throw new Error('a built-in\'s name is refused')
  })
  on('command.run', () => ({ text: 'the built-in answered' }))
  await start($)
  await w.clock.settle()
  expect(await ($ as any).command.run({ command: 'usage-feed-tasks', args: 'on', origin: { kind: 'composer' } })).toEqual({ text: 'the built-in answered' })
  await w.clock.settle()
  expect(w.saved?.tasksPrompt).toBeUndefined()
})

// ---------------------------------------------------------------- paused

const TABLE = (...states: string[]) =>
  ['Here it is.', '', '| # | Task | State | Time left (reasoned) |', '|---|---|---|---|', ...states.map((s, i) => `| ${i + 1} | a task | ${s} | 5 min |`), '', 'Done for now.'].join('\n')
const OPEN = TABLE('done', 'next')
const DONE = TABLE('done', 'dropped')

test('paused pure: openRowsOf: a next or in progress row is open; all done, or done and dropped, is not; no table is null', () => {
  expect(openRowsOf(OPEN)).toBe(true)
  expect(openRowsOf(TABLE('done', 'in progress ← I am here'))).toBe(true)
  expect(openRowsOf(TABLE('done', '**In Progress** ← I am here'))).toBe(true)
  expect(openRowsOf(TABLE('**next**, in a fresh session'))).toBe(true)
  expect(openRowsOf(TABLE('done', 'done'))).toBe(false)
  expect(openRowsOf(DONE)).toBe(false)
  expect(openRowsOf(TABLE('done, the next one too'))).toBe(false)
  expect(openRowsOf(TABLE('nextcloud'))).toBe(false)
  expect(openRowsOf('All done, next I wait.')).toBe(null)
  expect(openRowsOf(TABLE())).toBe(null)
  expect([openRowsOf(undefined), openRowsOf(5)]).toEqual([null, null])
})

test('paused pure: openRowsOf: only the State cell is read, a "\\|" does not split a cell, the last table wins, a fence and CRLF are read', () => {
  const head = '| # | Task | State | Time left |\n|---|---|---|---|\n'
  expect(openRowsOf(head + '| 1 | next, in progress | done | next |')).toBe(false)
  expect(openRowsOf(head + '| 1 | run a \\| b | next | 1 min |')).toBe(true)
  expect(openRowsOf(head + '| 1 | a \\| next | done | — |')).toBe(false)
  expect([openRowsOf(`${OPEN}\n\n${DONE}`), openRowsOf(`${DONE}\n\n${OPEN}`)]).toEqual([false, true])
  expect(openRowsOf('```\n' + OPEN + '\n```')).toBe(true)
  expect(openRowsOf(OPEN.replace(/\n/g, '\r\n'))).toBe(true)
})

test('paused pure: openRowsOf reads all 45 rows of a table, where the sent table is cut at 40', () => {
  const done = Array.from({ length: 44 }, () => 'done')
  expect(openRowsOf(TABLE(...done, 'next'))).toBe(true)
  expect(openRowsOf(TABLE(...done, 'done'))).toBe(false)
})

test('paused pure: pausedAtStop and pausedAtNoStop', () => {
  // prev, own, open, stopStands
  const rows: [boolean, boolean, boolean | null, boolean, boolean][] = [
    [true, true, null, false, false],
    [false, true, true, false, true],
    [true, true, false, false, false],
    [true, false, null, false, true],
    [false, false, null, false, false],
    [true, false, false, false, false],
    [false, false, true, false, true],
    [false, true, false, true, true],
    [false, true, null, true, true],
  ]
  for (const [prev, own, open, stands, want] of rows) expect([prev, own, open, stands, pausedAtStop(prev, own, open, stands)]).toEqual([prev, own, open, stands, want])
  expect(['answer', 'aborted', undefined, 'error', 'refusal'].map(x => pausedAtNoStop(x, false))).toEqual([true, true, true, false, false])
  expect(['aborted', 'error', 'refusal'].map(x => pausedAtNoStop(x, true))).toEqual([true, true, true])
})

test('paused pure: busy and waiting end paused, idle keeps it, a subagent\'s word leaves it; a clear ends it', () => {
  const s = { ...emptySnap(), main: 'idle 1', paused: true }
  expect(applyWord(s, undefined, 'busy', 2)?.paused).toBe(false)
  expect(applyWord(s, undefined, 'waiting', 2)?.paused).toBe(false)
  expect(applyWord(s, undefined, 'idle', 2)).toBe(null)
  expect(applyWord({ ...s, main: 'busy 1' }, undefined, 'idle', 2)?.paused).toBe(true)
  expect(applyWord(s, 'ag1', 'busy', 2)?.paused).toBe(true)
  expect([applyPaused(s, true), applyPaused(s, false)?.paused, applyPaused(emptySnap(), false)]).toEqual([null, false, null])
  expect(afterClear(s, 3).paused).toBe(false)
})

test('paused pure: the message carries paused only when true, beside background', () => {
  const st = (extra: object) => buildUpdate({ ...emptySnap(), main: 'idle 1', ...extra }, true, recOf(), 6, true, null, null, {}).state as any
  expect('paused' in st({})).toBe(false)
  expect('paused' in st({ paused: false })).toBe(false)
  expect(st({ paused: true }).paused).toBe(true)
  expect(st({ paused: true, background: true })).toMatchObject({ paused: true, background: true })
})

test('paused pure: noteCmdPrompt ends stopStands for a prompt of his own of any kind only; the words set it as they set the hold; a clear ends it', () => {
  const after = (kind: string, agentId?: string) => {
    const c = { ...emptyCmd(), hold: 'stopped' as const, stopStands: true }
    noteCmdPrompt(c, { origin: { kind }, agentId })
    return c.stopStands
  }
  expect(['composer', 'bridge', 'sdk'].map(k => after(k))).toEqual([false, false, false])
  expect(['peer', 'task-notification', 'plugin', 'unclassified', 'scheduled-trigger'].map(k => after(k))).toEqual([true, true, true, true, true])
  expect(after('composer', 'ag1')).toBe(true)
  expect(COMMAND_WORDS.map(x => [stopStandsAfter(x, false), stopStandsAfter(x, true)])).toEqual([[true, true], [false, false], [false, true], [false, true], [false, true]])
  const c = { ...emptyCmd(), stopStands: true }
  clearCmd(c)
  expect(c.stopStands).toBe(false)
})

test('paused pure: a Notify turn is one whose whole text is the constant; a joined prompt is his; a subagent\'s turn changes nothing', () => {
  const at = (text: unknown, agentId?: string) => {
    const p = { ...emptyPause(), stopSeen: true }
    notePauseTurn(p, { text, agentId })
    return [p.notify, p.stopSeen]
  }
  expect([at(QUIET_TEXT), at(`${NOTIFY_TEXT}\n`)]).toEqual([[true, false], [true, false]])
  expect([at(`fix it\n${NOTIFY_TEXT}`), at('hi'), at(undefined)]).toEqual([[false, false], [false, false], [false, false]])
  expect(at(NOTIFY_TEXT, 'ag1')).toEqual([false, true])
})

test('paused pure: undoPrompt puts back the hold and the standing stop, but not once a word from the phone acted', () => {
  const c = { ...emptyCmd(), hold: 'stopped' as const, stopStands: true, acts: 1 } as ReturnType<typeof emptyCmd>
  const p = emptyPause()
  const m = markPrompt(c, p)
  noteCmdPrompt(c, { origin: { kind: 'composer' } })
  expect([c.hold, c.stopStands]).toEqual(['none', false])
  expect(undoPrompt(c, p, m)).toBe(true)
  expect([c.hold, c.stopStands]).toEqual(['stopped', true])
  noteCmdPrompt(c, { origin: { kind: 'composer' } })
  c.acts = 2
  expect(undoPrompt(c, p, m)).toBe(false)
  expect([c.hold, c.stopStands]).toEqual(['none', false])
})

// One turn as the engine raises it: its prompt's hook, its row (none for a typed slash command's), its turn.start
const begins = async ($: any, w: CW, id: string, kind: string | null, text = 'a task') => {
  await prompt($)
  if (kind !== null) await append($, 'prompt', [{ type: 'text', text }], { kind })
  await turnStart($, id, { text })
  await w.clock.settle()
}
const ends = async ($: any, w: CW, id: string, reply: string, extra: object = {}) => {
  await stop($, { last_assistant_message: reply, ...extra })
  await turn($, { turnId: id })
  await w.clock.settle()
}
const cutOff = async ($: any, w: CW, id: string, extra: object = {}) => {
  await turn($, { turnId: id, isAborted: true, reason: 'aborted', ...extra })
  await w.clock.settle()
}
const types = async ($: any, w: CW, kind = 'composer', text = 'a task') => {
  await $.prompt.submit({ text, wait: false, origin: { kind } })
  await w.clock.settle()
}
// The main word and whether the message says paused
const shows = async ($: any, w: CW): Promise<string> => {
  const s = await cmdState($, w)
  return `${word(s.main)}${s.paused === true ? ' paused' : ''}${s.background === true ? ' bg' : ''}`
}
const pausedOpen = async ($: any, on: any, o: CmdOpts = {}): Promise<CW> => {
  const w = cmdWire(on, o)
  await cmdReady($, w)
  await begins($, w, 'P1', 'composer')
  await ends($, w, 'P1', OPEN)
  expect(await shows($, w)).toBe('idle paused')
  return w
}

test('paused hook: his turn that ends with open rows is paused; his next prompt is busy, and its reply decides', async ($, on) => {
  const w = await pausedOpen($, on)
  await begins($, w, 'T2', 'composer')
  expect(await shows($, w)).toBe('busy')
  await ends($, w, 'T2', DONE)
  expect(await shows($, w)).toBe('idle')
  await begins($, w, 'T3', 'composer')
  await ends($, w, 'T3', OPEN)
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T4', 'composer')
  await ends($, w, 'T4', 'All done.')
  expect(await shows($, w)).toBe('idle')
})

for (const kind of ['peer', 'task-notification'])
  test(`paused hook: a turn begun by ${kind} keeps paused with no table, whatever words come in it, and a table decides`, async ($, on) => {
    const w = await pausedOpen($, on)
    await begins($, w, 'T2', kind)
    await tool($)
    expect(await shows($, w)).toBe('busy')
    await ends($, w, 'T2', 'Noted.')
    expect(await shows($, w)).toBe('idle paused')
    // the first word is a permission
    await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind })
    await perm($)
    await tool($)
    await ends($, w, 'T3', 'Noted.')
    expect(await shows($, w)).toBe('idle paused')
    await begins($, w, 'T4', kind)
    await ends($, w, 'T4', DONE)
    expect(await shows($, w)).toBe('idle')
    // not paused before: a turn not his with no table does not make it so
    await begins($, w, 'T5', kind)
    await ends($, w, 'T5', 'Noted.')
    expect(await shows($, w)).toBe('idle')
  })

test('paused hook: his own turn with a peer row in it, and an unclassified row, count as his', async ($, on) => {
  const w = await pausedOpen($, on)
  await begins($, w, 'T2', 'composer')
  await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'peer' })
  await ends($, w, 'T2', 'Fine.')
  expect(await shows($, w)).toBe('idle')
  await begins($, w, 'T3', 'composer')
  await ends($, w, 'T3', OPEN)
  await begins($, w, 'T4', 'unclassified')
  await ends($, w, 'T4', 'Fine.')
  expect(await shows($, w)).toBe('idle')
})

test('paused hook: a turn with no Stop is paused (an Esc, also with reason answer), and a peer turn after it keeps that', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await cutOff($, w, 'T1')
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T2', 'peer')
  await tool($)
  await ends($, w, 'T2', 'Noted.')
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T3', 'composer')
  await ends($, w, 'T3', 'Fine.')
  expect(await shows($, w)).toBe('idle')
  await begins($, w, 'T4', 'composer')
  await cutOff($, w, 'T4', { isAborted: false, reason: 'answer' })
  expect(await shows($, w)).toBe('idle paused')
  // a subagent's turn that ends with no Stop pauses nothing
  await begins($, w, 'T5', 'composer')
  await ends($, w, 'T5', 'Fine.')
  await turn($, { turnId: 'A', agentId: 'ag1', isAborted: true, reason: 'aborted' })
  expect(await shows($, w)).toBe('idle')
})

for (const how of ['error', 'refusal', 'StopFailure', 'clear'])
  test(`paused hook: paused, then a turn that ends by ${how}: not paused, and a later turn not his does not bring it back`, async ($, on) => {
    const w = await pausedOpen($, on)
    await begins($, w, 'T2', 'peer')
    if (how === 'StopFailure') {
      await stopFail($)
      await turn($, { turnId: 'T2', reason: 'error' })
    } else if (how === 'clear') await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } })
    else await cutOff($, w, 'T2', { isAborted: false, reason: how })
    await w.clock.settle()
    expect(await shows($, w)).toBe('idle')
    await begins($, w, 'T3', 'peer')
    await ends($, w, 'T3', 'Noted.')
    expect(await shows($, w)).toBe('idle')
  })

test('paused hook: a tool that runs after a Stop (a Stop hook sent the turn on), then an Esc: paused; a prompt typed between the Stop and the turn\'s end is not one', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await stop($, { last_assistant_message: 'Fine.' })
  await tool($)
  await cutOff($, w, 'T1')
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T2', 'composer')
  await stop($, { last_assistant_message: DONE })
  await prompt($)
  await turn($, { turnId: 'T2' })
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle')
})

test('paused hook: a prompt typed during a turn that is then cut off has no prompt hook of its own: busy from its turn.start, then its reply decides', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await types($, w)
  await prompt($)
  await cutOff($, w, 'T1')
  expect(await shows($, w)).toBe('idle paused')
  await append($, 'prompt', [{ type: 'text', text: 'queued' }], { kind: 'composer' })
  await turnStart($, 'T2')
  await w.clock.settle()
  expect(await shows($, w)).toBe('busy')
  await ends($, w, 'T2', 'Fine.')
  expect(await shows($, w)).toBe('idle')
})

test('paused hook: Notify ON and OFF turns keep paused and do not make it; one he types into is his', async ($, on) => {
  const w = await pausedOpen($, on)
  for (const [id, text] of [['T2', NOTIFY_TEXT], ['T3', QUIET_TEXT]] as const) {
    await begins($, w, id, 'plugin', text)
    expect(await shows($, w)).toBe('busy')
    await ends($, w, id, 'Understood.')
    expect(await shows($, w)).toBe('idle paused')
  }
  await begins($, w, 'T4', 'plugin', NOTIFY_TEXT)
  await types($, w)
  await append($, 'delivery', [{ type: 'text', text: 'also' }], { kind: 'composer' })
  await ends($, w, 'T4', 'Fine.')
  expect(await shows($, w)).toBe('idle')
  await begins($, w, 'T5', 'plugin', QUIET_TEXT)
  await ends($, w, 'T5', 'Understood.')
  expect(await shows($, w)).toBe('idle')
})

test('paused hook: background work listed at a Stop with open rows: both are sent; paused alone after the notice\'s turn', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await ends($, w, 'T1', OPEN, WITH_BG)
  expect(await shows($, w)).toBe('idle paused bg')
  await begins($, w, 'T2', 'task-notification')
  await ends($, w, 'T2', 'It ended.')
  expect(await shows($, w)).toBe('idle paused')
})

for (const at of ['late', 'early'] as const)
  test(`paused hook: a prompt dropped ${at === 'late' ? 'after' : 'before'} its UserPromptSubmit leaves the session paused`, async ($, on) => {
    const drops: { at: null | 'late' | 'early' } = { at: null }
    const w = await pausedOpen($, on, { drops })
    drops.at = at
    await types($, w)
    expect(await shows($, w)).toBe('idle paused')
    drops.at = null
    // the note was used up: a turn of his ends it, and a peer turn after that does not bring it back
    await begins($, w, 'T2', 'composer')
    await ends($, w, 'T2', 'Fine.')
    await begins($, w, 'T3', 'peer')
    await ends($, w, 'T3', 'Noted.')
    expect(await shows($, w)).toBe('idle')
  })

// A turn of his stopped from the phone: the abort, the wait, STOP_TEXT submitted, not yet its turn
const stopped = async ($: any, on: any, o: CmdOpts = {}): Promise<CW> => {
  const w = cmdWire(on, o)
  await cmdReady($, w)
  await begins($, w, 'S1', 'composer')
  await tapCmd(w, 'stop', await cidNow($, w))
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle paused')
  await w.clock.advance(STOP_WAIT_MS)
  await w.clock.settle()
  expect(submitsOf(w).pop()).toEqual({ text: STOP_TEXT })
  return w
}
const stopTurn = async ($: any, w: CW, reply = 'Stopped.', extra: object = {}) => {
  await begins($, w, 'S2', 'plugin', STOP_TEXT)
  expect(await shows($, w)).toBe('busy')
  await ends($, w, 'S2', reply, extra)
}

test('paused hook: a phone stop stands: its own turn, a notice, a peer, Notify and an API error all end paused, whatever their table says', async ($, on) => {
  const w = await stopped($, on)
  await stopTurn($, w)
  expect(await shows($, w)).toBe('idle paused')
  let n = 0
  for (const [kind, text, reply] of [['task-notification', 'x', DONE], ['peer', 'x', DONE], ['plugin', NOTIFY_TEXT, 'Fine.'], ['plugin', STOP_TEXT, DONE]] as const) {
    await begins($, w, `N${(n += 1)}`, kind, text)
    await ends($, w, `N${n}`, reply)
    expect([kind, await shows($, w)]).toEqual([kind, 'idle paused'])
  }
  for (const reason of ['error', 'refusal']) {
    await begins($, w, `E${reason}`, 'peer')
    await cutOff($, w, `E${reason}`, { isAborted: false, reason })
    expect([reason, await shows($, w)]).toEqual([reason, 'idle paused'])
  }
  await begins($, w, 'F1', 'peer')
  await stopFail($)
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle paused')
})

test('paused hook: continue ends a phone stop: its turn\'s reply decides, and a later turn not his does not bring paused back', async ($, on) => {
  const w = await stopped($, on)
  await stopTurn($, w)
  await tapCmd(w, 'continue', await cidNow($, w))
  await begins($, w, 'C1', 'plugin', CONTINUE_TEXT)
  await ends($, w, 'C1', 'Fine.')
  expect(await shows($, w)).toBe('idle')
  await begins($, w, 'C2', 'peer')
  await ends($, w, 'C2', DONE)
  expect(await shows($, w)).toBe('idle')
})

for (const kind of ['composer', 'bridge'])
  test(`paused hook: a prompt of his (${kind}) ends a phone stop, after its turn or during its wait`, async ($, on) => {
    const w = await stopped($, on)
    await stopTurn($, w)
    await types($, w, kind)
    await begins($, w, 'H1', kind)
    await ends($, w, 'H1', 'Fine.')
    expect(await shows($, w)).toBe('idle')
    // during the wait: no STOP_TEXT goes, and his turn ends as its reply says
    await begins($, w, 'H2', kind)
    const sent = submitsOf(w).length
    await tapCmd(w, 'stop', await cidNow($, w))
    await types($, w, kind)
    await begins($, w, 'H3', kind)
    await w.clock.advance(STOP_WAIT_MS * 2)
    await w.clock.settle()
    expect(submitsOf(w).length).toBe(sent)
    await ends($, w, 'H3', 'Fine.')
    expect(await shows($, w)).toBe('idle')
  })

test('paused hook: a clear ends a phone stop', async ($, on) => {
  const w = await stopped($, on)
  await stopTurn($, w)
  await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } })
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle')
  await begins($, w, 'T1', 'peer')
  await ends($, w, 'T1', DONE)
  expect(await shows($, w)).toBe('idle')
})

test('paused hook: a phone stop with only background work listed pauses at its own turn\'s Stop; work still listed there is sent beside it', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await ends($, w, 'T1', 'Fine.', WITH_BG)
  expect(await shows($, w)).toBe('idle bg')
  await tapCmd(w, 'stop', await cidNow($, w))
  await stopTurn($, w, 'Stopped.', WITH_BG)
  expect(await shows($, w)).toBe('idle paused bg')
  await begins($, w, 'T2', 'task-notification')
  await ends($, w, 'T2', 'It ended.')
  expect(await shows($, w)).toBe('idle paused')
})

for (const at of ['late', 'early'] as const)
  test(`paused hook: a prompt dropped ${at === 'late' ? 'after' : 'before'} its UserPromptSubmit leaves a phone stop standing, its stopped flag too`, async ($, on) => {
    const drops: { at: null | 'late' | 'early' } = { at: null }
    const w = await stopped($, on, { drops })
    await stopTurn($, w)
    drops.at = at
    await types($, w)
    expect(await shows($, w)).toBe('idle paused')
    expect((await cmdState($, w)).cflags).toBe(8)
    drops.at = null
    await begins($, w, 'T2', 'task-notification')
    await ends($, w, 'T2', DONE)
    expect(await shows($, w)).toBe('idle paused')
  })

test('paused hook: a dropped message from another session puts back nothing', async ($, on) => {
  let release = () => {}
  const drops: { at: null | 'late' | 'early'; wait?: Promise<void> } = { at: null, wait: new Promise(res => (release = res)) }
  const w = await stopped($, on, { drops })
  await stopTurn($, w)
  // the message is still on its way in when he types, which ends the stop; then it is dropped
  const peer = $.prompt.submit({ text: 'x', wait: false, origin: { kind: 'peer' } })
  await w.clock.settle()
  await types($, w)
  drops.at = 'early'
  release()
  await peer
  await begins($, w, 'T2', 'composer')
  await ends($, w, 'T2', 'Fine.')
  expect(await shows($, w)).toBe('idle')
  expect((await cmdState($, w)).cflags).toBeUndefined()
})

test('paused hook: a subagent changes nothing of the main turn: its turn.start writes no busy word, its turn.complete keeps the note, its tool\'s end keeps the Stop seen', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await ends($, w, 'T1', OPEN, WITH_BG)
  await turnStart($, 'A1', { agentId: 'ag1', text: 'sub' })
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle paused bg')
  await begins($, w, 'T2', 'peer')
  await turn($, { turnId: 'A1', agentId: 'ag1' })
  await w.clock.settle()
  await ends($, w, 'T2', 'Noted.')
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T3', 'composer')
  await stop($, { last_assistant_message: 'Fine.' })
  await tool($, { agent_id: 'ag1' })
  await turn($, { turnId: 'T3' })
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle')
})

test('paused hook: a message whose UserPromptSubmit came during his turn and whose own turn has none keeps paused, and with a handoff the handoff', async ($, on) => {
  const HAND = 'Start a new session with:\n\n```\ngo on\n```\n'
  const w = cmdWire(on)
  await cmdReady($, w)
  let n = 0
  for (const [reply, flag] of [[OPEN, 'paused'], [HAND, 'handoff']] as const) {
    await begins($, w, `H${(n += 1)}`, 'composer')
    await prompt($)
    await ends($, w, `H${n}`, reply)
    await append($, 'prompt', [{ type: 'text', text: 'x' }], { kind: 'peer' })
    await turnStart($, `Q${n}`)
    await w.clock.settle()
    expect(await shows($, w)).toBe('busy')
    expect((await cmdState($, w)).handoff).toBeUndefined()
    await ends($, w, `Q${n}`, 'Noted.')
    expect([flag, (await cmdState($, w))[flag]]).toEqual([flag, true])
  }
})

test('paused hook: a prompt he typed into a Notify turn that is dropped leaves it a Notify turn', async ($, on) => {
  const drops: { at: null | 'late' | 'early' } = { at: null }
  const w = await pausedOpen($, on, { drops })
  await begins($, w, 'T4', 'plugin', NOTIFY_TEXT)
  drops.at = 'early'
  await types($, w)
  await ends($, w, 'T4', 'Understood.')
  expect(await shows($, w)).toBe('idle paused')
})

test('paused hook: a tool that fails, or a permission asked, after a Stop that sent the turn on, then an Esc: paused; an API error sees its own end: not paused', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await stop($, { last_assistant_message: 'Fine.' })
  await toolFail($)
  await cutOff($, w, 'T1')
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T1b', 'composer')
  await stop($, { last_assistant_message: 'Fine.' })
  await perm($)
  await cutOff($, w, 'T1b')
  expect(await shows($, w)).toBe('idle paused')
  await begins($, w, 'T2', 'composer')
  await stopFail($)
  await turn($, { turnId: 'T2' })
  await w.clock.settle()
  expect(await shows($, w)).toBe('idle')
})

test('paused hook, with a handoff: his turn cut off ends the handoff for good (also a typed slash command\'s, with no row); a turn not his that is cut off keeps its note', async ($, on) => {
  const HAND = 'Start a new session with:\n\n```\ngo on\n```\n'
  const w = cmdWire(on)
  await cmdReady($, w)
  const flags = async () => {
    const s = await cmdState($, w)
    return [s.handoff === true, s.paused === true]
  }
  let n = 0
  for (const kind of ['composer', null, 'peer']) {
    await begins($, w, `A${(n += 1)}`, 'composer')
    await ends($, w, `A${n}`, HAND)
    expect(await flags()).toEqual([true, false])
    await begins($, w, `B${n}`, kind)
    await cutOff($, w, `B${n}`)
    expect(await flags()).toEqual([false, true])
    await begins($, w, `C${n}`, 'peer')
    await ends($, w, `C${n}`, 'Noted.')
    expect([kind, await flags()]).toEqual([kind, [kind === 'peer', true]])
  }
})

test('paused hook: nothing of the reply is stored, sent or logged', async ($, on) => {
  const w = cmdWire(on, { replyText: '{}' })
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await ends($, w, 'T1', OPEN.replace('a task', 'SECRET-ROW'))
  const all = JSON.stringify([w.saved, w.sent, w.logs])
  expect(all).toContain('"paused":true')
  expect(all).not.toContain('SECRET-ROW')
})

// ---------------------------------------------------------------- no CPU reading (1.26.0 took it out)

test('hook: an app that still says "cpu":1 (devTopBars built for 1.25.0) is sent no state.cpu, and the mod runs no perl', async ($, on) => {
  const w = wire(on, { fetch: () => ({ value: { status: 200, ok: true, text: '{"steps":1,"cpu":1}' } }), run: () => runOk('4242 3 4843748875\n') })
  await start($)
  await w.clock.settle()
  await body($, w)
  await w.clock.advance(HEARTBEAT_MS)
  expect('cpu' in (await body($, w)).state).toBe(false)
  expect(w.sent.every((s: any) => !('cpu' in (s.body.state ?? {})))).toBe(true)
  expect(w.runs.filter(r => r.argv?.[0] === '/usr/bin/perl').length).toBe(0)
})

// ---------------------------------------------------------------- done, and a handoff queued for another folder

test('isGoHandoff: the wordings real replies used that 1.27.0 missed', () => {
  for (const text of [
    'To load it, type `/clear` here then `go`, or in a new terminal in `~/x` run `claude go`.',
    'Then type `/clear` and `go` here.',
    '- **Here:** type `/clear`, press Enter, then type `go`.',
    "- **The rest doesn't have to wait.** It can be built in a fresh session: `/clear`, then `go`.",
    'Type **`/clear`**, then **`go`**.',
  ])
    expect([text, isGoHandoff(text)]).toEqual([text, true])
  for (const bad of ['Type /clear and go to the folder.', "**Please don't type `/clear` and `go` yet.**"]) expect([bad, isGoHandoff(bad)]).toEqual([bad, false])
})

test('a handoff queued for another folder: the flag with no id, and it ends the mark of this terminal', () => {
  const out = (stdout: string) => ({ tool_name: 'Bash', tool_response: { stdout } })
  const elsewhere = 'queued /h/1.md (900 characters)\nTo load it in a new terminal in /w/other: `claude go`.'
  expect(queuedMark(out(elsewhere))).toBe('elsewhere')
  expect(queuedMark(out('nothing queued'))).toBe(null)
  const reply = 'The prompt is queued. In a new terminal in `/w/other`, type `claude go`. If that does not load it, paste this.'
  const h = emptyHand()
  expect(stopOn(h, reply)).toBe(false)
  noteQueued(h, 'here')
  noteQueued(h, null)
  expect(h.queued).toBe(true)
  noteQueued(h, 'elsewhere')
  expect([h.queued, h.elsewhere]).toEqual([false, true])
  expect(stopOn(h, 'To load it: `/clear`, then `go`.')).toBe(false)
  expect(stopOn(h, reply)).toBe(true)
  expect(h.id).toBe(null)
  expect(isClaudeGoHandoff('Type `claude "go some_task"`.')).toBe(true)
  for (const bad of ['Do not type `claude go` yet.', 'Ask claude to go on.', 'Run `claude go-fast`.', null]) expect([bad, isClaudeGoHandoff(bad)]).toEqual([bad, false])
})

test('a handoff queued for another folder counts until his next request: a later reminder of it is none', () => {
  const reply = 'Outcome: partly done. The prompt is queued: run `claude go` in `/w/other`.'
  const row = (h: Hand, kind: string, door = 'prompt') => noteHandRow(h, { door, origin: { kind } })
  const queuedNow = (): Hand => {
    const h = emptyHand()
    row(h, 'composer')
    noteQueued(h, 'elsewhere')
    return h
  }
  // the request that queued it, also with a message of his after the queueing; then his next request
  const h = queuedNow()
  row(h, 'composer', 'delivery')
  expect(stopOn(h, reply)).toBe(true)
  row(h, 'composer')
  expect(stopOn(h, reply)).toBe(false)
  row(h, 'task-notification')
  expect(stopOn(h, reply)).toBe(false)
  // turns of another session or of a task, or one no row tells of, keep it
  const k = queuedNow()
  stopOn(k, reply)
  row(k, 'task-notification')
  expect(stopOn(k, reply)).toBe(true)
  row(k, 'peer')
  expect(stopOn(k, reply)).toBe(true)
  expect(stopOn(k, reply)).toBe(true)
  // his line inside a notice's turn is a request of his
  row(k, 'task-notification')
  row(k, 'composer', 'delivery')
  expect(stopOn(k, reply)).toBe(false)
  // one queued anew counts again
  row(k, 'composer')
  noteQueued(k, 'elsewhere')
  expect(stopOn(k, reply)).toBe(true)
  // a turn cut with no Stop: the one that queued it keeps it, a later one of his ends it
  const c = queuedNow()
  endHandTurn(c)
  row(c, 'peer')
  expect(stopOn(c, reply)).toBe(true)
  row(c, 'composer')
  endHandTurn(c)
  row(c, 'peer')
  expect(stopOn(c, reply)).toBe(false)
  // the command alone in a block reminds of the one that is over; a prompt in a block hands off, and so does the command once queued anew
  const block = (held: string) => `Outcome: partly done. In a new terminal in \`/w/other\`, start the session with:\n\n\`\`\`\n${held}\n\`\`\`\n`
  const b = queuedNow()
  expect(stopOn(b, block('claude go'))).toBe(true)
  for (const held of ['claude go', 'claude "go a_task"', 'cd /w/other && claude go', 'cd /w/other\nclaude go']) {
    row(b, 'composer')
    expect([held, stopOn(b, block(held))]).toEqual([held, false])
  }
  for (const held of ['Go on with a_task.', 'claude go\nThen read NOTES.md']) {
    row(b, 'composer')
    expect([held, stopOn(b, block(held))]).toEqual([held, true])
  }
  row(b, 'composer')
  noteQueued(b, 'elsewhere')
  expect(stopOn(b, block('claude go'))).toBe(true)
  expect(isHandoff(block('claude go'))).toBe(true)
  // a slash command he typed is a request of his; the door's other rows are none, nor is a Notify's prompt
  const s = queuedNow()
  stopOn(s, reply)
  row(s, 'system', 'command')
  expect(stopOn(s, reply)).toBe(true)
  row(s, 'plugin')
  expect(handAtStop(s, reply, 's', 1, true)).toBe(true)
  row(s, 'plugin')
  endHandTurn(s, true)
  expect(stopOn(s, reply)).toBe(true)
  row(s, 'composer', 'command')
  expect(stopOn(s, reply)).toBe(false)
  // a done session's is for a new task, wherever it is queued: none, with no id, and a later reminder is none either
  for (const mark of ['here', 'elsewhere'] as const) {
    const d = emptyHand()
    row(d, 'composer')
    noteQueued(d, mark)
    const says = `Outcome: done. Type \`/clear\`, then \`go\`, or run \`claude go\`. Or start a fresh session with:\n\n\`\`\`\nDo b_task.\n\`\`\`\n`
    expect([mark, handAtStop(d, says, 's', 1, false, true), d.id]).toEqual([mark, false, null])
    row(d, 'composer')
    expect([mark, stopOn(d, 'Type `/clear`, then `go`, or run `claude go`.'), d.id]).toEqual([mark, false, null])
    row(d, 'composer')
    expect([mark, stopOn(d, block('claude go'))]).toEqual([mark, false])
    row(d, 'composer')
    noteQueued(d, mark)
    expect([mark, stopOn(d, reply)]).toEqual([mark, true])
  }
  // one queued for this terminal is not touched
  const t = emptyHand()
  row(t, 'composer')
  noteQueued(t, 'here')
  stopOn(t, reply)
  row(t, 'composer')
  expect(stopOn(t, reply)).toBe(true)
})

test('finishedOf: a mark that says finished, any mark that says open, and none', () => {
  const table = (state: string) => `| # | Task | State | Time left (reasoned) |\n|---|---|---|---|\n| 1 | a | done | — |\n| 2 | b | ${state} | — |`
  const rows: [unknown, boolean | null][] = [
    ['**1. Outcome: done.** The old rig', true],
    ['1. **Outcome:** done, and pushed.', true],
    ['**Progress: 8/8 tasks (100%).**', true],
    [table('done'), true],
    ['Outcome: partly done.', false],
    ['1. **Outcome:** done, except the push.', false],
    ['Outcome: done, but not seen on screen.\n\nProgress: 5/5 tasks (100%).', true],
    ['Progress: 7/7 tasks (100%).\n\n' + table('done') + '\n\n1. **Outcome:** done, except the push.', true],
    ['Outcome: done, except the push.\n\n' + table('done'), true],
    ['Outcome: done, except the push.\nProgress: 4/5 tasks (80%).', false],
    ['Outcome: done, except the push.\nProgress: 5/5 tasks (100%).\n\n' + table('next'), false],
    ['Outcome: done, but partially.\nProgress: 3/3 tasks', false],
    ['Outcome: done, but only in part.\nProgress: 3/3 tasks', false],
    ['Outcome: partly done.\nProgress: 3/3 tasks', false],
    ['Outcome: not done.\n\n' + table('done'), false],
    ['Outcome: done in part.\nProgress: 3/3 tasks', false],
    ['Outcome: done except `a.b`.', false],
    ['Outcome: done. Nothing changed but the docs.', true],
    [table('blocked'), false],
    [table('waits for your go'), false],
    [table('dropped'), true],
    ['```\n' + table('done') + '\n```', null],
    ['**Outcome: not done.**', false],
    ['Progress: 7/8 tasks (88%).', false],
    [table('next'), false],
    ['Outcome: done.\n\nProgress: 3/4 tasks (75%).', false],
    [`Outcome: done.\n\n${table('in progress')}`, false],
    ['Progress: 1/2 tasks (50%).\nProgress: 2/2 tasks (100%).', true],
    ['Outcome: the review is done.', null],
    ['Progress: 0/0 tasks.', null],
    ['```\nOutcome: done.\n```', null],
    ['All good, that is done.', null],
    [undefined, null],
  ]
  for (const [text, want] of rows) expect([text, finishedOf(text)]).toEqual([text, want])
})

test('doneAtStop: a mark decides; with none, his turn ends it and any other keeps it', () => {
  for (const prev of [false, true])
    for (const own of [false, true]) {
      expect(doneAtStop(prev, own, true)).toBe(true)
      expect(doneAtStop(prev, own, false)).toBe(false)
      expect(doneAtStop(prev, own, null)).toBe(own ? false : prev)
    }
})

const flags = async ($: any, w: CW): Promise<string> => {
  const s = await cmdState($, w)
  return [word(s.main), ...['handoff', 'paused', 'done', 'your_turn'].filter(k => s[k] === true)].join(' ')
}

test('done hook: a finished reply is done; a turn not his keeps it, his ends it, and a cut-off or failed turn is not done', async ($, on) => {
  const FINISHED = '**1. Outcome: done.** Built.\n\n**Progress: 8/8 tasks (100%).**'
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  expect(await flags($, w)).toBe('busy')
  await ends($, w, 'T1', FINISHED)
  expect(await flags($, w)).toBe('idle done')
  await begins($, w, 'T2', 'peer')
  expect(await flags($, w)).toBe('busy')
  await ends($, w, 'T2', 'Noted.')
  expect(await flags($, w)).toBe('idle done')
  await begins($, w, 'T3', 'peer')
  await ends($, w, 'T3', OPEN)
  expect(await flags($, w)).toBe('idle paused')
  await begins($, w, 'T4', 'composer')
  await ends($, w, 'T4', FINISHED)
  await begins($, w, 'T5', 'composer')
  await ends($, w, 'T5', 'Yes, it is there.')
  expect(await flags($, w)).toBe('idle')
  await begins($, w, 'T6', 'composer')
  await ends($, w, 'T6', FINISHED)
  await begins($, w, 'T7', 'composer')
  await cutOff($, w, 'T7')
  expect(await flags($, w)).toBe('idle paused')
  await begins($, w, 'T8', 'composer')
  await ends($, w, 'T8', FINISHED)
  await begins($, w, 'T9', 'peer')
  await stopFail($)
  await w.clock.settle()
  expect(await flags($, w)).toBe('idle')
})

test('handoff hook: one queued for another folder sends the flag with no hid', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await tool($, { tool_response: { stdout: 'queued /h/1.md (900 characters)\nTo load it in a new terminal in /w/other: `claude go`.' } })
  await ends($, w, 'T1', 'The prompt is queued: in a new terminal in `/w/other`, type `claude go`.')
  expect(await flags($, w)).toBe('idle handoff')
  expect('hid' in (await cmdState($, w))).toBe(false)
})

test('handoff hook: one queued for another folder, then his next request: its finished reply is done, though it names the handoff again', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await tool($, { tool_response: { stdout: 'queued /h/1.md (900 characters)\nTo load it in a new terminal in /w/other: `claude go`.' } })
  await ends($, w, 'T1', 'The prompt is queued: in a new terminal in `/w/other`, type `claude go`.')
  await begins($, w, 'T2', 'task-notification')
  await ends($, w, 'T2', 'The watcher ended. Type `claude go` in `/w/other`.')
  expect(await flags($, w)).toBe('idle handoff')
  await begins($, w, 'T3', 'composer')
  await ends($, w, 'T3', '**Outcome:** Done.\n\nThe other one is already queued: run `claude go` in `/w/other`.')
  expect(await flags($, w)).toBe('idle done')
  await begins($, w, 'T4', 'composer')
  await ends($, w, 'T4', '**Outcome:** Done.\n\nIn a new terminal in `/w/other`, start the session with:\n\n```\nclaude go\n```')
  expect(await flags($, w)).toBe('idle done')
})

test('handoff hook: one queued for another folder: a slash command of his ends it, a Notify from the phone does not', async ($, on) => {
  const w = cmdWire(on)
  await cmdReady($, w)
  const again = '**Outcome:** partly done. Already queued: run `claude go` in `/w/other`.'
  await begins($, w, 'T1', 'composer')
  await tool($, { tool_response: { stdout: 'queued /h/1.md (900 characters)' } })
  await ends($, w, 'T1', again)
  await begins($, w, 'T2', 'plugin', QUIET_TEXT)
  await ends($, w, 'T2', again)
  expect(await flags($, w)).toBe('idle handoff')
  await append($, 'command', [{ type: 'text', text: '/a-command' }], { kind: 'composer' })
  await turnStart($, 'T3', { text: '/a-command' })
  await w.clock.settle()
  await ends($, w, 'T3', again)
  expect(await flags($, w)).toBe('idle')
})

test('handoff hook: one he asked for stays a handoff though its reply says done, until his next request; one a done session\'s next turn queued is none', async ($, on) => {
  const w = cmdWire(on, { replyText: '{"wait":true,"cmds":1,"hand":1}' })
  await cmdReady($, w)
  const queue = () => tool($, { tool_response: { stdout: `queued /h/1.md (900 characters)\n${HANDOFF_LINE}` } })
  const load = 'Type `/clear`, then `go`.'
  await begins($, w, 'T1', 'composer', 'prep handoff')
  await queue()
  await stop($, { last_assistant_message: `**Outcome:** done. ${load}` })
  await ends($, w, 'T1', `**Outcome:** done; the task itself is still at 5/9 and goes on there. ${load}`)
  expect(await flags($, w)).toBe('idle handoff done')
  expect((await cmdState($, w)).hid).toMatch(/^[0-9a-f]{16}$/)
  await begins($, w, 'T2', 'task-notification')
  await ends($, w, 'T2', '**Outcome:** done. The handoff is ready.')
  expect(await flags($, w)).toBe('idle handoff done')
  await begins($, w, 'T3', 'composer')
  await ends($, w, 'T3', `**Outcome:** done. ${load}`)
  expect(await flags($, w)).toBe('idle done')
  // done stands: what another session's message, or his own ask, then queues is a new task
  await begins($, w, 'T4', 'peer')
  await queue()
  await ends($, w, 'T4', `Start the next task fresh. ${load}`)
  expect(await flags($, w)).toBe('idle done')
  await begins($, w, 'T5', 'composer', 'prep handoff')
  await queue()
  await ends($, w, 'T5', `**Outcome:** done. ${load}`)
  expect(await flags($, w)).toBe('idle done')
})

test('asksHandoff: a short message that asks for one or names a new session', () => {
  for (const t of ['prep handoff', 'load new rules, prep for handoff', 'Write a hand-off', 'how do i continue in new session?', 'start a fresh session', 'handoff', 'i need you to create a handoff, so i can test it']) expect([t, asksHandoff(t)]).toEqual([t, true])
  for (const t of ['continue', 'fix the session list', 'handoffs', 'why is the session "a:b" showing as "wrap-up" not "hand-off"?', 'session "a:b" shows handoff not done?', 'the new session is slow', `${'x'.repeat(200)} handoff`]) expect([t, asksHandoff(t)]).toEqual([t, false])
})

test('handoff hook: what a finished reply hands on is a new task: done, also at a later notice\'s reminder; an unfinished one is a handoff', async ($, on) => {
  const w = cmdWire(on, { replyText: '{"wait":true,"cmds":1,"hand":1}' })
  await cmdReady($, w)
  const queue = () => tool($, { tool_response: { stdout: `queued /h/1.md (900 characters)\n${HANDOFF_LINE}` } })
  const load = 'Type `/clear`, then `go`.'
  await begins($, w, 'T1', 'composer')
  await queue()
  await ends($, w, 'T1', `**Outcome:** done. The next task is queued. ${load}`)
  expect(await flags($, w)).toBe('idle done')
  expect('hid' in (await cmdState($, w))).toBe(false)
  await begins($, w, 'T2', 'task-notification')
  await ends($, w, 'T2', `The watcher ended; nothing changes. ${load}`)
  expect(await flags($, w)).toBe('idle done')
  // the same terminal's next task, cut short: its rest goes on in a new session
  await begins($, w, 'T3', 'composer')
  await queue()
  await ends($, w, 'T3', `**Outcome:** partly done. The rest goes on in a fresh session. ${load}`)
  expect(await flags($, w)).toBe('idle handoff')
  expect((await cmdState($, w)).hid).toMatch(/^[0-9a-f]{16}$/)
  await begins($, w, 'T4', 'plugin', QUIET_TEXT)
  await ends($, w, 'T4', 'Understood: no more notifications.')
  expect(await flags($, w)).toBe('idle handoff')
  await begins($, w, 'T5', 'plugin', NOTIFY_TEXT)
  await ends($, w, 'T5', '**Outcome:** done, notifications are on.')
  expect(await flags($, w)).toBe('idle handoff done')
})

test('done hook: open rows in his turn, then a finished reply with no table in a turn not his: done, not paused', async ($, on) => {
  for (const kind of ['peer', 'task-notification']) expect([kind, pausedAtStop(true, false, null, false, true)]).toEqual([kind, false])
  expect(pausedAtStop(true, false, null, true, true)).toBe(true)
  expect(pausedAtStop(true, false, null, false, false)).toBe(true)
  const w = await pausedOpen($, on)
  await begins($, w, 'T2', 'peer')
  await ends($, w, 'T2', 'The second check is still at work.')
  expect(await flags($, w)).toBe('idle paused')
  await begins($, w, 'T3', 'task-notification')
  await ends($, w, 'T3', '**1. Outcome: done.** Built.\n\n**Progress: 8/8 tasks (100%).**')
  expect(await flags($, w)).toBe('idle done')
})

test('your turn pure: yourTurnOf reads the current row only, by what its State says', () => {
  const NOW = 'in progress ← I am here'
  const yes = [
    `${NOW}, waiting for you`, `${NOW}, waits on your print`, `${NOW} (waits on you)`, `**${NOW}**, waiting for your run`, `${NOW} (blocked on your run)`,
    'next, needs you', 'next, needs your terminal', 'blocked: needs your phone and a tap', 'next, waits on your go', 'next, on your word', 'next, only on your word',
    'blocked: your go needed to quit the running copy', 'next (yours)', 'next (you, needs your password)', 'next, your step', 'on hold until you decide',
    'next, after you run the command', 'not started: needs your go', 'waiting on you', 'blocked: that copy is yours; I will not quit it without your go',
    'next (your part: the form)', 'waiting: you quit the app, then tell me', 'next, awaits your answer', 'next (after your restart)', 'next (on your "go on")',
    'next, not merged without your go', 'next, on your `go`', 'next, holding on your word', 'next, to be sent on your go', `${NOW}, waits on your print; the suite does not need a rerun`, 'next, needs your go; not blocked by the gate',
    'paused: waits on your print', `${NOW}, the run stopped; waits on you`,
  ]
  const no = [
    NOW, 'next', `${NOW}, paused at your word`, `${NOW}, paused on your word`, `${NOW}, stopped on your word`, 'next, in a fresh session (your pick)',
    'next, after the gate (your choice: "Gate first")', `${NOW} (round 1, then your change)`, `${NOW}, waiting on the checks`, `${NOW}, waiting for the load`,
    'next, held by the pause', 'blocked: the other session holds the phone', 'done, waited on you', 'dropped, needs you',
    `${NOW} (merging on your go)`, `${NOW}, does not need you`, `${NOW}, no longer waits on you`, 'next, doesn\'t need your go',
    `${NOW} (started on your word)`, 'next (you asked for it)', 'next (your word given, after task 1)', `${NOW}, not waiting on you`, `${NOW} (second pass after your ruling)`, `${NOW} (fixing your part of the table)`,
  ]
  for (const s of yes) expect([s, yourTurnOf(TABLE('done', s))]).toEqual([s, true])
  for (const s of no) expect([s, yourTurnOf(TABLE('done', s))]).toEqual([s, false])
  // the row in progress decides; with none, the first one open; a later row that waits is not read
  expect(yourTurnOf(TABLE('done', NOW, 'next, waits on your go'))).toBe(false)
  expect(yourTurnOf(TABLE('next, needs you', NOW))).toBe(false)
  expect(yourTurnOf(TABLE('next', 'next, needs you'))).toBe(false)
  expect(yourTurnOf(TABLE(NOW, `${NOW}, waiting for you`))).toBe(true)
  expect([yourTurnOf('Waiting for you.'), yourTurnOf(undefined), yourTurnOf(TABLE('done'))]).toEqual([null, null, false])
  // a table in fenced code is an example, as for finishedOf
  expect(yourTurnOf('Outcome: done.\n\n```\n' + TABLE('next, needs you') + '\n```')).toBe(null)
  // a row "next" or "in progress" is also open for paused, so an app that does not know your turn shows paused
  expect(openRowsOf(TABLE('done', `${NOW}, waiting for you`))).toBe(true)
})

test('your turn pure: turnAtStop: a table decides, his turn or a finished reply ends it, another keeps it, a phone stop wins', () => {
  // prev, own, waits, stopStands, finished
  const rows: [boolean, boolean, boolean | null, boolean, boolean | null, boolean][] = [
    [false, true, true, false, false, true],
    [true, true, false, false, false, false],
    [true, true, null, false, null, false],
    [true, false, null, false, null, true],
    [true, false, null, false, true, false],
    [false, false, null, false, null, false],
    [true, false, true, true, false, false],
  ]
  for (const [prev, own, waits, stands, fin, want] of rows) expect([prev, own, waits, stands, fin, turnAtStop(prev, own, waits, stands, fin)]).toEqual([prev, own, waits, stands, fin, want])
})

test('your turn hook: it stands through turns he did not start, beside background work, and ends with his prompt, an Esc or a finished reply', async ($, on) => {
  const WAITS = TABLE('done', 'in progress ← I am here, waits on your print', 'next')
  const w = cmdWire(on)
  await cmdReady($, w)
  await begins($, w, 'T1', 'composer')
  await ends($, w, 'T1', WAITS, { background_tasks: [{ id: 'b1', type: 'shell' }] })
  expect(await flags($, w)).toBe('idle paused your_turn')
  expect((await cmdState($, w)).background).toBe(true)
  for (const [i, kind] of ['peer', 'task-notification'].entries()) {
    await begins($, w, `P${i}`, kind)
    expect(await flags($, w)).toBe('busy')
    await ends($, w, `P${i}`, 'The other session has merged.')
    expect([kind, await flags($, w)]).toEqual([kind, 'idle paused your_turn'])
  }
  await begins($, w, 'T2', 'composer')
  await ends($, w, 'T2', 'Good, the joints fit.')
  expect(await flags($, w)).toBe('idle')
  await begins($, w, 'T3', 'composer')
  await ends($, w, 'T3', WAITS)
  await begins($, w, 'T4', 'peer')
  await ends($, w, 'T4', '**1. Outcome: done.** Built.\n\n**Progress: 3/3 tasks (100%).**')
  expect(await flags($, w)).toBe('idle done')
  await begins($, w, 'T5', 'composer')
  await ends($, w, 'T5', WAITS)
  await begins($, w, 'T6', 'composer')
  await cutOff($, w, 'T6')
  expect(await flags($, w)).toBe('idle paused')
})

const TURN_WAITS = TABLE('done', 'in progress ← I am here, waits on your print')
const yourTurn = async ($: any, on: any, o: CmdOpts = {}): Promise<CW> => {
  const w = cmdWire(on, o)
  await cmdReady($, w)
  await begins($, w, 'Y1', 'composer')
  await ends($, w, 'Y1', TURN_WAITS)
  expect(await flags($, w)).toBe('idle paused your_turn')
  return w
}

for (const how of ['error', 'StopFailure', 'clear'])
  test(`your turn hook: a turn that ends by ${how} ends it, and a later turn not his does not bring it back`, async ($, on) => {
    const w = await yourTurn($, on)
    await begins($, w, 'T2', 'peer')
    if (how === 'StopFailure') {
      await stopFail($)
      await turn($, { turnId: 'T2', reason: 'error' })
    } else if (how === 'clear') await $.session.end({ reason: 'clear', sessionId: 'sess-1', resume: { id: 'sess-1' } })
    else await cutOff($, w, 'T2', { isAborted: false, reason: how })
    await w.clock.settle()
    expect(await flags($, w)).toBe('idle')
    await begins($, w, 'T3', 'peer')
    await ends($, w, 'T3', 'Noted.')
    expect(await flags($, w)).toBe('idle')
  })

for (const at of ['late', 'early'] as const)
  test(`your turn hook: a prompt dropped ${at === 'late' ? 'after' : 'before'} its UserPromptSubmit leaves it standing`, async ($, on) => {
    const drops: { at: null | 'late' | 'early' } = { at: null }
    const w = await yourTurn($, on, { drops })
    drops.at = at
    await types($, w)
    expect(await flags($, w)).toBe('idle paused your_turn')
  })

test('your turn hook: while a phone stop stands the session is paused, not your turn, whatever the table says', async ($, on) => {
  const w = await stopped($, on)
  await stopTurn($, w, TURN_WAITS)
  expect(await flags($, w)).toBe('idle paused')
  await begins($, w, 'T2', 'peer')
  await ends($, w, 'T2', TURN_WAITS)
  expect(await flags($, w)).toBe('idle paused')
})

test('finishedOf: a full count behind a percentage counts too', () => {
  expect(finishedOf('Outcome: done, except the push.\n\n**100% (6/6 tasks).**')).toBe(true)
  expect(finishedOf('83% (5/6 tasks)')).toBe(false)
  expect(finishedOf('Coverage is 83% (5/6 files).')).toBe(null)
})

// ---------------------------------------------------------------- the state after a restart or a resume

const u = (...texts: string[]) => ({ role: 'user', content: texts.map(text => ({ type: 'text', text })) })
const a = (text: string) => ({ role: 'assistant', content: [{ type: 'thinking', thinking: 'x' }, { type: 'text', text }] })
const call = (name = 'Read', id = 't1') => ({ role: 'assistant', content: [{ type: 'text', text: 'Reading.' }, { type: 'tool_use', id, name, input: {} }] })
const res = (content: any = 'x', id = 't1') => ({ role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] })
const waitsTable = '| # | Task | State | Time left (reasoned) |\n|---|---|---|---|\n| 1 | Print | in progress, waits on your print | 5 min |'
const openTable = '| # | Task | State | Time left (reasoned) |\n|---|---|---|---|\n| 1 | A | done | — |\n| 2 | B | next | 5 min |'
const peerText = 'Another Claude session sent a message:\n<cross-session-message from="x">main moved</cross-session-message>'
const notice = '<system-reminder>\n[SYSTEM NOTIFICATION - NOT USER INPUT]\nx\n</system-reminder>'
// What a /restart leaves after the last reply, as the engine lists it: one message, a text for each row
const restarted = ['<local-command-caveat>Caveat</local-command-caveat>', '<command-name>/restart</command-name>', '<local-command-stdout>Session resumed</local-command-stdout>']
const noReply = a('No response requested.')
const none = { handoff: false, paused: false, done: false, your_turn: false }
const isDone = { ...none, done: true }
const isPaused = { ...none, paused: true }
const isTurn = { ...none, paused: true, your_turn: true }

test('standingOf: the last reply decides, what a /restart leaves after it changes nothing', () => {
  expect(standingOf([u('Go'), a('Outcome: done.'), u(...restarted)])).toEqual(isDone)
  expect(standingOf([u('Go'), a(waitsTable), u(...restarted)])).toEqual(isTurn)
  expect(standingOf([u('Go'), a(openTable)])).toEqual(isPaused)
  expect(standingOf([u('Go'), a('Start a new session with:\n\n```\nDo it\n```\n')])).toEqual({ ...none, handoff: true })
  expect(standingOf([u('Go'), a('Outcome: done.'), u('And why?'), a('Because.')])).toEqual(none)
  // the engine's own reminders are no request
  expect(standingOf([u('Go', '<system-reminder>Today is Thursday</system-reminder>'), a('Outcome: done.'), u('<system-reminder>A hook said x</system-reminder>')])).toEqual(isDone)
  // the command as typed is no request, a path is one
  expect(standingOf([u('Go'), a('Outcome: done.'), u('/restart')])).toEqual(isDone)
  expect(standingOf([u('Go'), a('Outcome: done.'), u('/etc/hosts is wrong')])).toEqual(isPaused)
  // a reply to a `!` line is his turn, after a turn not his too; a line with no reply changes nothing
  const bang = u('<bash-input>ls</bash-input>', '<bash-stdout>x</bash-stdout><bash-stderr></bash-stderr>')
  expect(standingOf([u('Go'), a('Outcome: done.'), u(notice), a('It ended.'), bang, a('One file.')])).toEqual(none)
  expect(standingOf([u('Go'), a('Outcome: done.'), u(notice), a('It ended.'), bang])).toEqual(isDone)
  // a skill he runs is a turn of his, after a turn not his too
  expect(standingOf([u('Go'), a('Outcome: done.'), u(notice), a('It ended.'), u('<command-message>rev</command-message>\n<command-name>/rev</command-name>', 'Base directory for this skill: x'), a('Reviewed.')])).toEqual(none)
})

test('standingOf: what no one typed is no request: /context, an image\'s size, the notes of /usage-feed-tasks', () => {
  const context = ['<command-name>/context</command-name>', '<local-command-stdout>x</local-command-stdout>', '## Context Usage\n**Tokens:** 1k']
  for (const t of [context, ['## Context Usage\nx'], ['<command-name>/usage-feed-tasks</command-name>', TASKS_ON_NOTE, `${WHERE_ARE_YOU_PROMPT}\n`], [TASKS_OFF_NOTE]]) {
    expect(standingOf([u('Go'), a('Outcome: done.'), u(...t, ...restarted)])).toEqual(isDone)
    expect(standingOf([u('Go'), a('Outcome: done.'), u(...t), noReply])).toEqual(isDone)
    expect(standingOf([u(...t)])).toBe(null)
    // what he typed after it still is
    expect(standingOf([u('Go'), a('Outcome: done.'), u(...t, 'More'), noReply])).toEqual(isPaused)
  }
  const image = { ...res(), content: [...res().content, { type: 'text', text: '[Image: original 3024x80, displayed at 2000x53.]' }] }
  expect(standingOf([u('Go'), a('Outcome: done.'), u(peerText), call(), image, a('Noted.')])).toEqual(isDone)
  // what the engine asks after a reply with no text does not make another session's turn his
  expect(standingOf([u('Go'), a('Outcome: done.'), u(peerText), u('[Your previous response had no visible output. Please continue]'), a('Noted.')])).toEqual(isDone)
})

test('standingOf: no request, or a conversation that cannot be read, is no state', () => {
  expect(standingOf([])).toBe(null)
  expect(standingOf([u(...restarted)])).toBe(null)
  expect(standingOf({ deny: 'unread' })).toBe(null)
})

test('standingOf: a turn another session, a subagent or a task began keeps what stood, unless its reply says otherwise', () => {
  for (const text of [peerText, notice, '<task-notification>x</task-notification>', '<system-reminder id="1">\nAnother Claude session sent a message while you were working:\nx</system-reminder>', '<agent-message from="x">x</agent-message>']) {
    expect(standingOf([u('Go'), a(waitsTable), u(text), a('Noted.'), u(text), a('Noted.'), u(...restarted)])).toEqual(isTurn)
    expect(standingOf([u('Go'), a('Outcome: done.'), u(text), call(), res(), a('Noted.')])).toEqual(isDone)
    // one that nothing answered, or that Claude answered with these words, is no change
    expect(standingOf([u('Go'), a('Outcome: done.'), u(text, ...restarted)])).toEqual(isDone)
    expect(standingOf([u('Go'), a('Outcome: done.'), u(text), noReply])).toEqual(isDone)
  }
  expect(standingOf([u('Go'), a(waitsTable), u(peerText), a('Outcome: done.')])).toEqual(isDone)
  // his own text in that turn makes it his
  expect(standingOf([u('Go'), a(waitsTable), u(peerText, 'What is it?'), a('A note.')])).toEqual(none)
  expect(standingOf([u('Go'), a(waitsTable), u(peerText), call(), { ...res(), content: [...res().content, { type: 'text', text: '<system-reminder>\nThe user sent a new message while you were working:\nStop that</system-reminder>' }] }, a('Fine.')])).toEqual(none)
})

test('standingOf: a turn cut before its reply is paused, with the words the engine then puts there or without', () => {
  for (const tail of [[], [noReply], [noReply, u(...restarted)]]) {
    expect(standingOf([u('Go'), a('Outcome: done.'), u('More'), ...tail])).toEqual(isPaused)
    expect(standingOf([u('Go'), call(), ...tail])).toEqual(isPaused)
    expect(standingOf([u('Go'), call(), res(), ...tail])).toEqual(isPaused)
    expect(standingOf([u('Go'), call(), { ...res(), content: [...res().content, { type: 'text', text: '[Request interrupted by user]' }] }, ...tail])).toEqual(isPaused)
  }
  expect(standingOf([u('Go'), call(), res(), a('Outcome: done.')])).toEqual(isDone)
  // a turn a notice began, cut after a tool call
  expect(standingOf([u('Go'), a('Outcome: done.'), u(notice), call(), res(), noReply])).toEqual(isPaused)
  // an Esc in a turn a notice began ends a handoff that stood
  expect(standingOf([u('Go'), a('Start a new session with:\n\n```\nDo it\n```\n'), u(notice), call(), res(), u('[Request interrupted by user]')])).toEqual(isPaused)
})

test('standingOf: the prompts the phone sends: a stop is paused, the two on alerts keep what stood, continue is his', () => {
  expect(standingOf([u('Go'), u(STOP_TEXT), a('Stopped.')])).toEqual(isPaused)
  expect(standingOf([u('Go'), a('Outcome: done.'), u(QUIET_TEXT), a('I will not.')])).toEqual(isDone)
  expect(standingOf([u('Go'), a('Outcome: done.'), u(NOTIFY_TEXT), a('I will.')])).toEqual(isDone)
  expect(standingOf([u('Go'), a('Outcome: done.'), u('continue'), a('There is nothing left.')])).toEqual(none)
})

test('standingOf: a compaction\'s summary is idle until a later reply', () => {
  const summary = 'This session is being continued from a previous conversation that ran out of context. Outcome: done.'
  expect(standingOf([u(summary)])).toEqual(none)
  expect(standingOf([u(summary, ...restarted)])).toEqual(none)
  expect(standingOf([u(summary), a('Outcome: done.')])).toEqual(isDone)
  expect(standingOf([u(summary, 'Go'), a('Outcome: done.')])).toEqual(isDone)
})

test('standingOf: `/clear` then `go` is a handoff only after the hook\'s line for this terminal, `claude go` after either line', () => {
  const go = a('Type `/clear`, then type `go`.')
  const claudeGo = a('In a new terminal, type `claude go`.')
  const elsewhere = 'queued /x/a.md (12 characters)'
  expect(standingOf([u('Go'), go])?.handoff).toBe(false)
  expect(standingOf([u('Go'), call('Bash'), res(HANDOFF_LINE), go])?.handoff).toBe(true)
  expect(standingOf([u('Go'), call('Bash'), res([{ type: 'text', text: `ok\n${HANDOFF_LINE}\n` }]), go])?.handoff).toBe(true)
  expect(standingOf([u('Go'), call('Read'), res(HANDOFF_LINE), go])?.handoff).toBe(false)
  expect(standingOf([u('Go'), call('Bash'), res(elsewhere), go])?.handoff).toBe(false)
  expect(standingOf([u('Go'), call('Bash'), res(elsewhere), claudeGo])?.handoff).toBe(true)
  expect(standingOf([u('Go'), claudeGo])?.handoff).toBe(false)
  // for another folder it counts until his next request, as at a Stop; for this terminal it stays
  const again = a('Outcome: partly done. Already queued: run `claude go` in `/x`.')
  const queuedOther = [u('Go'), call('Bash'), res(elsewhere), claudeGo]
  expect(standingOf([...queuedOther, u('More'), again])?.handoff).toBe(false)
  // what a finished reply hands on is a new task, wherever it is queued; the reminder after a notice leaves it done
  const doneGo = a('Outcome: done. The next task is queued: type `/clear`, then `go`, or run `claude go`.')
  for (const line of [HANDOFF_LINE, elsewhere]) {
    const finished = [u('Go'), call('Bash'), res(line), doneGo]
    expect(standingOf(finished)).toEqual(isDone)
    expect(standingOf([...finished, u(notice), a('Nothing changed. Type `/clear`, then `go`, or run `claude go`.')])).toEqual(isDone)
    expect(standingOf([...finished, u('More'), call('Bash'), res(line), again])?.handoff).toBe(true)
  }
  // one he asked for, his task unfinished, stays a handoff until his next request; one a done session then queues is none
  const asked = [u('Go'), a('Outcome: partly done.'), u('prep handoff'), call('Bash'), res(HANDOFF_LINE), doneGo]
  expect(standingOf(asked)).toEqual({ ...isDone, handoff: true })
  expect(standingOf([...asked, u(notice), a('Outcome: done. The handoff is ready.')])?.handoff).toBe(true)
  expect(standingOf([...asked, u('More'), doneGo])).toEqual(isDone)
  expect(standingOf([u('Go'), a('Outcome: done.'), u(notice), call('Bash'), res(HANDOFF_LINE), go])).toEqual(isDone)
  expect(standingOf([u('Go'), a('Outcome: done.'), u('prep handoff'), call('Bash'), res(HANDOFF_LINE), doneGo])).toEqual(isDone)
  expect(standingOf([u('Go'), a('Outcome: done. Start the next session with:\n\n```\nDo b_task.\n```')])).toEqual(isDone)
  const block = a('Outcome: partly done. In a new terminal in `/x`, start the session with:\n\n```\nclaude go\n```')
  expect(standingOf([...queuedOther, block])?.handoff).toBe(true)
  expect(standingOf([...queuedOther, u('More'), block])?.handoff).toBe(false)
  expect(standingOf([...queuedOther, u('More'), call('Bash'), res(elsewhere), block])?.handoff).toBe(true)
  expect(standingOf([...queuedOther, u(notice), again])?.handoff).toBe(true)
  expect(standingOf([...queuedOther, u(notice), again, u('More'), again])?.handoff).toBe(false)
  expect(standingOf([...queuedOther, u('More'), u('[Request interrupted by user]'), u(notice), again])?.handoff).toBe(false)
  expect(standingOf([...queuedOther, u('More'), call('Bash'), res(elsewhere), claudeGo])?.handoff).toBe(true)
  expect(standingOf([u('Go'), call('Bash'), res(HANDOFF_LINE), go, u('More'), again])?.handoff).toBe(true)
})

test('hook: a session started from a conversation sends the state it was left in before any prompt; the next prompt is busy and its end decides again', async ($, on) => {
  const w = wire(on)
  const reads: any[] = []
  on('session.messages', (_: any, e: any) => {
    reads.push(e)
    return { value: [u('Go'), a(waitsTable), u(...restarted)] }
  })
  await start($)
  await w.clock.settle()
  expect(reads).toEqual([{ as: 'api', last: STAND_ROWS }])
  expect(w.saved).toMatchObject({ main: `idle ${NOW / 1000}`, paused: true, your_turn: true, done: false, handoff: false })
  expect((await body($, w)).state).toMatchObject({ main: `idle ${NOW / 1000}`, your_turn: true })
  await ($ as any).classic.UserPromptSubmit({ prompt: 'It fits', session_id: 'sess-1' })
  await w.clock.settle()
  expect(w.saved.main).toMatch(/^busy /)
  await ($ as any).classic.Stop({ last_assistant_message: 'Outcome: done.', session_id: 'sess-1' })
  await w.clock.settle()
  expect(w.saved).toMatchObject({ done: true, paused: false, your_turn: false })
})

test('hook: a new session, a -p run, rows that are refused and a session that has a word already get nothing put back', async ($, on) => {
  const w = wire(on)
  let rows: any = []
  on('session.messages', () => {
    if (rows === null) throw new Error('no session is bound')
    return { value: rows }
  })
  await start($)
  await w.clock.settle()
  expect(w.saved.main).toBe(null)
  rows = null
  await start($)
  await w.clock.settle()
  expect(w.saved.main).toBe(null)
  rows = [u('Go'), a('Outcome: done.')]
  await start($, false)
  await w.clock.settle()
  expect(w.saved.main).toBe(null)
  await ($ as any).classic.UserPromptSubmit({ prompt: 'x', session_id: 'sess-1' })
  await start($)
  await w.clock.settle()
  expect(w.saved.main).toMatch(/^busy /)
  expect(w.saved.done).not.toBe(true)
})

test('hook: a /resume typed in a running session reads the new conversation once the session has its id, never the old one\'s rows; a clear reads nothing', async ($, on) => {
  const w = wire(on)
  const reads: any[] = []
  on('session.messages', (_: any, e: any) => {
    reads.push(e)
    return { value: w.sessionId === 'sess-2' ? [u('Go'), a('Outcome: done.')] : [u('Go'), a(waitsTable)] }
  })
  await start($)
  await w.clock.settle()
  expect(w.saved.your_turn).toBe(true)
  await ($ as any).session.end({ sessionId: 'sess-1', reason: 'resume', resume: { id: 'sess-1' } })
  await ($ as any).classic.SessionStart({ source: 'resume', session_id: 'sess-2' })
  await w.clock.advance(RESUME_WAIT_MS)
  expect(reads).toHaveLength(1)
  expect(w.saved).toMatchObject({ your_turn: false, done: false, main: expect.stringMatching(/^idle /) })
  w.sessionId = 'sess-2'
  await w.clock.advance(RESUME_WAIT_MS)
  await w.clock.settle()
  expect(reads).toHaveLength(2)
  expect(w.saved).toMatchObject({ done: true, your_turn: false, paused: false })
  await ($ as any).session.end({ sessionId: 'sess-2', reason: 'clear', resume: { id: 'sess-2' } })
  w.sessionId = 'sess-3'
  await w.clock.advance(5 * RESUME_WAIT_MS)
  expect(reads).toHaveLength(2)
  expect(w.saved).toMatchObject({ done: false, main: expect.stringMatching(/^idle /) })
})
