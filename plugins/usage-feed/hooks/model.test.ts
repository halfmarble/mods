import { expect, mock, test } from 'claude-code/testing'
import {
  AGENT_BUSY_MAX_AGE_S,
  ANSWER_FETCH_TIMEOUT_MS,
  ANSWER_WAIT_MAX_MS,
  CC_MIN_ANSWER_VERSION,
  WIRE_ANSWERS,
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
  MOD_VERSION,
  WIRE_FULL,
  WIRE_LEGACY,
  hasLongQuestion,
  askKey,
  askOf,
  asksToSend,
  cutText,
  pruneAsks,
  surfaceOf,
  type Ask,
  afterClear,
  applyBackground,
  applyHandoff,
  agentKey,
  agentsToSend,
  applyWord,
  buildEnd,
  buildRecord,
  buildUpdate,
  candidateIds,
  classifyExit,
  classifyReject,
  emptySnap,
  hasBackground,
  isHandoff,
  keepMonitorId,
  monitorTaskId,
  MONITOR_IDS_MAX,
  fnv1a64,
  lastPart,
  nextTabs,
  marketplaceFailure,
  parseReply,
  parseTitle,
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
  TTY_SCRIPT,
  WAIT_RACE_MS,
  UPDATE_MARKETPLACE_ARGV,
  UPDATE_PLUGIN_ARGV,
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
}

// The engine beneath the mod: every call the mod makes is answered here; bodies POSTed are collected in `sent`
const wire = (on: any, o: Opts = {}) => {
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, o.home ?? { HOME: '/home/t' })
  const w = {
    clock,
    sent: [] as Sent[],
    sessionId: 'sess-1',
    saved: undefined as any,
    runs: [] as any[],
    promptResult: {} as Record<string, unknown>,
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
  on('state.get', (_: any, e: any, next: any) => (seed !== undefined && e.key === 'snap' ? { value: { value: seed, version: 1 } } : next(e)))
  on('state.set', (_: any, e: any, next: any) => {
    if (e.key === 'snap') {
      seed = undefined
      w.saved = e.value
    }
    return next(e)
  })
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  on('classic.SessionStart', () => ({}))
  on('classic.UserPromptSubmit', () => w.promptResult)
  for (const n of ['PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'PermissionRequest', 'Stop', 'StopFailure', 'SubagentStart', 'SubagentStop'])
    on(`classic.${n}`, () => (n === 'PermissionRequest' && o.permission ? o.permission() : {}))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('session.id', () => ({ value: w.sessionId }))
  on('session.root', () => ({ value: '/work/proj/' }))
  on('session.model', () => ({ value: 'claude-test' }))
  on('session.version', () => ({ value: { version: '9.9.9' } }))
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
  expect(cleared).toEqual({ seq: 4, main: 'idle 50', agents: {}, effort: 'max', title: null, interactive: true, handoff: false, background: false })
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
  expect(buildEnd(3, 'sid')).toEqual({ v: 1, kind: 'end', seq: 3, mod: '1.8.0', session_id: 'sid' })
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
  expect(Object.keys(s.body)).toEqual(['v', 'kind', 'seq', 'mod', 'reads_tabs', 'can_update', 'interactive', 'record', 'state'])
  expect(s.body).toMatchObject({ v: 1, kind: 'update', seq: 1, mod: '1.8.0', interactive: true, state: { main: null, agents: {} } })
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

test('a busy agent 2 h 1 min old is dropped from the message', async ($, on) => {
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

test('tabs pure: the cadence is slow after a refusal or a timeout until a read succeeds', () => {
  expect(slowAfter({ kind: 'refused', word: 'automation' }, false)).toBe(true)
  expect(slowAfter({ kind: 'timeout' }, false)).toBe(true)
  expect(slowAfter({ kind: 'ok', stdout: '' }, true)).toBe(false)
  expect(slowAfter({ kind: 'error' }, true)).toBe(true)
  expect(slowAfter({ kind: 'error' }, false)).toBe(false)
})

test('tabs pure: the reply is a JSON object whose tabs is true, in at most 64 bytes', () => {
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
  expect(tabs(`{"tabs":true,"x":"${'y'.repeat(60)}"}`)).toBe(false)
})

const TOKEN = '0123456789abcdef'
const TOKEN2 = 'fedcba9876543210'

test('update pure: the reply carries a token of 16 lowercase hex digits, with or without tabs', () => {
  expect(parseReply('{}')).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false })
  expect(parseReply('{"tabs":true}')).toEqual({ tabs: true, wait: false, update: null, asks: false, answers: false })
  expect(parseReply(`{"update":"${TOKEN}"}`)).toEqual({ tabs: false, wait: false, update: TOKEN, asks: false, answers: false })
  expect(parseReply(`{"tabs":true,"update":"${TOKEN}"}`)).toEqual({ tabs: true, wait: false, update: TOKEN, asks: false, answers: false })
  for (const bad of ['0123456789ABCDEF', '0123456789abcde', '0123456789abcdef0', '0123456789abcdeg', '', ' 0123456789abcdef'])
    expect(parseReply(`{"update":"${bad}"}`).update).toBe(null)
  expect(parseReply('{"update":1234567890123456}').update).toBe(null)
  expect(parseReply('{"update":null}').update).toBe(null)
  expect(parseReply('["update"]').update).toBe(null)
  // 65 bytes: refused whole, the token with it
  const long = `{"update":"${TOKEN}","x":"${'y'.repeat(29)}"}`
  expect(long.length).toBe(65)
  expect(parseReply(long)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false })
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
  expect(small).toMatchObject({ mod: '1.8.0', reads_tabs: true, tabs: { read_at: 5, ...TABS } })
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
  await $.session.end({ reason: 'exit', sessionId: 'sess-1' })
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
  await $.session.end({ reason: 'exit', sessionId: 'sess-1' })
  sessionOver = true
  await w.clock.advance(20_000)
  expect(updateRuns(w).length).toBe(0)
})

test('wait pure: the reply says wait true only as the boolean, and the longest reply fits 64 bytes', () => {
  expect(parseReply('{"wait":true}')).toEqual({ tabs: false, wait: true, update: null, asks: false, answers: false })
  expect(parseReply('{"wait":false}').wait).toBe(false)
  expect(parseReply('{"tabs":true}').wait).toBe(false)
  expect(parseReply('{"wait":1}').wait).toBe(false)
  expect(parseReply('{"wait":"true"}').wait).toBe(false)
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}"}`
  expect(longest.length).toBe(53)
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: false, answers: false })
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
  expect(parseReply(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: false })
  // 65 bytes: refused whole, asks with it
  const over = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":2,"x":1}`
  expect(over.length).toBeGreaterThan(64)
  expect(parseReply(over)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false })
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
  expect([BODY_MAX_BYTES_LEGACY, BODY_MAX_BYTES_FULL, MOD_VERSION]).toEqual([16_000, 64_000, '1.8.0'])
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

// The 1.6.0 output for the same input, captured from 1.6.0's own code before 1.7.0 was written (node, 2026-12-05); only
// the mod's version differs. A: a 305-unit question, a 90-unit label, a subagent's permission and tabs, whole. B: CJK
// questions cut to 300 and tabs over the limit, tabs dropped. C: eight subagents' asks over the limit, dropped. D: an
// emoji pair across the cut at 300 and a lone surrogate half.
const V160 = (text: string) => text.replace('"mod":"1.8.0"', '"mod":"1.6.0"')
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
  expect(bytes(a.text)).toBe(1109)
  const b = legacyCase('B')
  expect(b.droppedTabs).toBe(true)
  expect([bytes(b.text), fnv1a64(V160(b.text))]).toEqual([8140, '3afd1b50231ea40f'])
  const c = legacyCase('C')
  expect(c.droppedTabs).toBe(false)
  expect([bytes(c.text), fnv1a64(V160(c.text))]).toEqual([520, '8058b79d07f339b1'])
  expect(JSON.parse(c.text).state).not.toHaveProperty('agent_asks')
  const d = legacyCase('D')
  expect(d.droppedTabs).toBe(false)
  expect([bytes(d.text), fnv1a64(V160(d.text))]).toEqual([1146, 'e4f283074333949d'])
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

test('wire property: a legacy candidate never gets a question over 300 units or a body over 16,000 bytes; a full one never over 2,000 or 64,000', () => {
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
    ['PostToolUse', () => tool($)],
    ['PostToolUseFailure', () => toolFail($)],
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

test('ask: a subagent\'s ask is sent under its key, and cleared by each event that moves it or ends it', async ($, on) => {
  const w = wire(on)
  await start($)
  const clears: [string, () => Promise<unknown>][] = [
    ['PostToolUse', () => tool($, { agent_id: 'ag1' })],
    ['PostToolUseFailure', () => toolFail($, { agent_id: 'ag1' })],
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
  await $.session.end({ reason: 'exit', sessionId: 'sess-1' })
  await w.clock.settle()
  expect(w.sent.slice(n).map(s => s.body.kind)).toEqual(['end'])
})

test('surface: desktop, terminal or absent, from CLAUDE_CODE_ENTRYPOINT; interactive is unchanged', async ($, on) => {
  const w = wire(on, { home: { HOME: '/home/t', CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' } })
  await start($, false)
  await w.clock.settle()
  expect(last(w).surface).toBe('desktop')
  expect(last(w).interactive).toBe(false)
  expect(Object.keys(last(w))).toEqual(['v', 'kind', 'seq', 'mod', 'reads_tabs', 'can_update', 'interactive', 'surface', 'record', 'state'])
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
  expect(Object.keys(last(w))).toEqual(['v', 'kind', 'seq', 'mod', 'reads_tabs', 'can_update', 'interactive', 'surface', 'record', 'state'])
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
  // 63 and 65 bytes: a reply is used whole up to 64 bytes and refused whole past it
  const pad = (n: number) => `{"asks":3,"x":"${'y'.repeat(n)}"}`
  const at63 = pad(63 - pad(0).length)
  const at64 = pad(64 - pad(0).length)
  const at65 = pad(65 - pad(0).length)
  expect([at63.length, at64.length, at65.length]).toEqual([63, 64, 65])
  expect(r(at63).answers).toBe(true)
  expect(r(at64).answers).toBe(true)
  expect(r(at65)).toEqual({ tabs: false, wait: false, update: null, asks: false, answers: false })
  // the longest reply the app sends, asks 3 in the place of asks 2, is still 62 bytes
  const longest = `{"tabs":true,"wait":true,"update":"${TOKEN}","asks":3}`
  expect(longest.length).toBe(62)
  expect(r(longest)).toEqual({ tabs: true, wait: true, update: TOKEN, asks: true, answers: true })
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
  // an app that does not serve answers gets the bytes 1.7.0 sent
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
  ['the session ending', ($: any) => $.session.end({ reason: 'exit', sessionId: 'sess-1' })],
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
