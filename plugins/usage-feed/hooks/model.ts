// The pure part of usage-feed: events to a session's state, and state plus usage to the message the sender posts.
// Nothing here calls the engine, so claude plugin test checks it by plain calls.
import type { UsageFeedSnap } from '../types'

export const RELEASE_BUNDLE_ID = 'com.halfmarblellc.upmonitor'
// Keep equal to "version" in .claude-plugin/plugin.json
export const MOD_VERSION = '1.8.0'
export const WIRE_VERSION = 1
export const HEARTBEAT_MS = 10000
export const SEND_TIMEOUT_MS = 2000
// A busy subagent whose state is older than this is no longer sent
export const AGENT_BUSY_MAX_AGE_S = 7200
export const AGENTS_MAX = 64
export const EXTRA_IDS_MAX = 4
// Reading Terminal's tab bar, only while devTopBars asks
export const TABS_MS = 2000
export const TABS_SLOW_MS = 30000
export const TABS_READ_TIMEOUT_MS = 1500
export const TABS_WINDOWS_MAX = 16
export const TABS_TABS_MAX = 48
// n and f are cut to this many UTF-16 code units (JavaScript's string length)
export const TAB_TEXT_MAX = 80
export const ASK_TEXT_MAX_BYTES = 64
// Waiting for a click on this session's row in devTopBars' panel: the app holds a GET up to 25 s, so the fetch is raced
// against a little more; selecting the session's Terminal tab, and the one read of its tty
export const WAIT_RACE_MS = 28000
export const SELECT_TIMEOUT_MS = 3000
export const TTY_READ_TIMEOUT_MS = 1500
// The child's parent is the claude process: its TERM_PROGRAM and the tty it runs on, as "Apple_Terminal ttys007"
export const TTY_SCRIPT = ['/bin/sh', '-c', 'printf "%s %s\\n" "$TERM_PROGRAM" "$(ps -o tty= -p $PPID)"']
// The marketplace first (a plugin update alone does not fetch), then the plugin; each may take this long
export const UPDATE_TIMEOUT_MS = 120000
export const UPDATE_MARKETPLACE_ARGV = ['claude', 'plugin', 'marketplace', 'update', 'halfmarble', '--json']
export const UPDATE_PLUGIN_ARGV = ['claude', 'plugin', 'update', 'usage-feed@halfmarble', '--json']
export const VERSION_MAX_BYTES = 32
export const FAILURE_CODE_MAX_BYTES = 32
// The most bytes of one update: 16,000 for an app that has not said it takes full question text (it refuses a body past
// 16,384), 64,000 for one that has (its limit is 65,536). A body over it is sent without tabs, then with the subagents'
// asks cut, then without them, then with the main thread's questions cut shorter, then without the questions' text.
export const BODY_MAX_BYTES_LEGACY = 16000
export const BODY_MAX_BYTES_FULL = 64000
// A waiting question or permission (`ask`): at most 4 questions of 4 options each, a question kept to 2,000 UTF-16 units
// (cut to 300 for an app that has not said it takes more), an option's label and a tool's name to 80, each cut ending in
// "…"; at most 8 subagents' asks in one update
export const ASK_QUESTIONS_MAX = 4
export const ASK_OPTIONS_MAX = 4
export const ASK_QUESTION_MAX = 2000
export const ASK_QUESTION_LEGACY_MAX = 300
export const ASK_LABEL_MAX = 80
export const ASK_AGENTS_MAX = 8
// Answering a question from the phone: the oldest Claude Code that was measured to take a PermissionRequest hook's answer
// to AskUserQuestion while the terminal's dialog stays up; the app holds each GET /v1/answer/<id> up to 25 s, so the
// fetch may wait 30 s; the whole wait for one question ends after two hours
export const CC_MIN_ANSWER_VERSION = '2.1.337'
export const ANSWER_FETCH_TIMEOUT_MS = 30000
export const ANSWER_WAIT_MAX_MS = 7200000
// Claude Code's status marks in a tab title, each followed by a space
export const TAB_MARKS = ['\u2733', '\u25d0', '\u25d1']
// Each window's tab titles joined by the unit separator, one window to a line; a window with no tab group (one tab)
// gives its own title
export const TABS_SCRIPT = [
  "set AppleScript's text item delimiters to (character id 31)",
  'set out to ""',
  'tell application "System Events" to tell process "Terminal"',
  '  repeat with w in windows',
  '    try',
  '      set ts to title of every radio button of tab group 1 of w',
  '      set out to out & (ts as text) & linefeed',
  '    on error',
  '      try',
  '        set out to out & (name of w) & linefeed',
  '      end try',
  '    end try',
  '  end repeat',
  'end tell',
  'return out',
  '',
].join('\n')

export type Word = 'busy' | 'waiting' | 'idle'

export const emptySnap = (): UsageFeedSnap => ({ seq: 0, main: null, agents: {}, effort: null, title: null, interactive: null, handoff: false, background: false })

// "<word> <epoch seconds>"
export const wordOf = (line: string | null | undefined): string | undefined => line?.split(' ')[0]
const epochOf = (line: string): number => {
  const n = Number(line.split(' ')[1])
  return Number.isFinite(n) ? n : 0
}

// The UTF-8 bytes of a string, without TextEncoder
const utf8 = (s: string): number[] => {
  const out: number[] = []
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0
    if (c < 0x80) out.push(c)
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
  }
  return out
}

// FNV-1a, 64 bits, as 16 hex digits
export const fnv1a64 = (s: string): string => {
  let h = 0xcbf29ce484222325n
  for (const b of utf8(s)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n)
  return h.toString(16).padStart(16, '0')
}

// An agent id the app takes as it is stays; any other (a teammate's "name@team") is sent as "h" and its hash
export const agentKey = (id: string): string => (/^[A-Za-z0-9]{1,64}$/.test(id) ? id : `h${fnv1a64(id)}`)

// The snapshot after one state change, or null when it changes nothing. word null removes an agent; for the main
// thread a null word changes nothing.
export const applyWord = (snap: UsageFeedSnap, agentId: string | undefined, word: Word | null, nowS: number): UsageFeedSnap | null => {
  const line = word === null ? null : `${word} ${nowS}`
  if (agentId === undefined || agentId === '') {
    if (line === null) return null
    // A new turn (busy) or a question (waiting) ends the handoff and the background flag; idle leaves both as the Stop
    // step set them
    const handoff = word === 'idle' ? (snap.handoff ?? false) : false
    const background = word === 'idle' ? (snap.background ?? false) : false
    const same = (snap.handoff ?? false) === handoff && (snap.background ?? false) === background
    if (wordOf(snap.main) === word) return same ? null : { ...snap, handoff, background }
    return { ...snap, main: line, handoff, background }
  }
  const key = agentKey(agentId)
  const agents = { ...snap.agents }
  if (line === null) {
    if (!(key in agents)) return null
    delete agents[key]
  } else {
    if (wordOf(agents[key]) === word) return null
    agents[key] = line
  }
  return { ...snap, agents }
}

// The snapshot with the handoff flag set, or null when it already holds that value
export const applyHandoff = (snap: UsageFeedSnap, handoff: boolean): UsageFeedSnap | null => ((snap.handoff ?? false) === handoff ? null : { ...snap, handoff })

// The snapshot with the background flag set, or null when it already holds that value
export const applyBackground = (snap: UsageFeedSnap, background: boolean): UsageFeedSnap | null => ((snap.background ?? false) === background ? null : { ...snap, background })

// The background_tasks types whose end wakes the session. 'monitor', 'dream', 'auto-mode scan', 'memory import', 'MCP
// task' and 'teammate' are not counted; a task the Monitor tool started is counted by its id (monitorTaskId), whatever
// its type: Claude Code 2.1.325 listed it as 'shell', 2.1.329 as 'monitor' (both measured), the type 2.1.329 gives a
// plugin's own monitors too (read in its code, not seen in a Stop)
export const WAKING_TASK_TYPES: readonly string[] = ['shell', 'subagent', 'workflow', 'cloud session']

// The most Monitor tool task ids a session keeps; past it the oldest is forgotten
export const MONITOR_IDS_MAX = 256

// The task id a Monitor tool call returned, from its PostToolUse: tool_response.taskId, the id the Stop's
// background_tasks entry for that task carries (measured on Claude Code 2.1.329, 2026-11-20: a command Monitor in a
// command hook and in a hooks module's classic.PostToolUse, a WebSocket Monitor, listed with no command, in a command
// hook). null for any other tool, or an id outside [A-Za-z0-9_-]{1,64}.
export const monitorTaskId = (e: unknown): string | null => {
  if (typeof e !== 'object' || e === null) return null
  const { tool_name, tool_response } = e as { tool_name?: unknown; tool_response?: unknown }
  if (tool_name !== 'Monitor' || typeof tool_response !== 'object' || tool_response === null) return null
  const id = (tool_response as { taskId?: unknown }).taskId
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null
}

// Keep a Monitor task id, newest last, at most MONITOR_IDS_MAX; changes `ids` in place
export const keepMonitorId = (ids: Set<string>, id: string): void => {
  ids.delete(id)
  ids.add(id)
  while (ids.size > MONITOR_IDS_MAX) ids.delete(ids.values().next().value as string)
}

// Whether a Stop lists background work that will wake the session, or a scheduled wake-up: a background_tasks entry of a
// WAKING_TASK_TYPES type or whose id is one of this session's Monitor tool tasks (`monitorIds`), or a non-empty
// session_crons array. Only this yes or no is kept; of an entry only its type and id are read, the id only to look it up
// in `monitorIds`, and no command, description or cron text is read.
export const hasBackground = (e: unknown, monitorIds: ReadonlySet<string> = new Set()): boolean => {
  if (typeof e !== 'object' || e === null) return false
  const { background_tasks, session_crons } = e as { background_tasks?: unknown; session_crons?: unknown }
  const waking =
    Array.isArray(background_tasks) &&
    background_tasks.some((t) => {
      if (typeof t !== 'object' || t === null) return false
      const task = t as { type?: unknown; id?: unknown }
      return WAKING_TASK_TYPES.includes(task.type as string) || (typeof task.id === 'string' && monitorIds.has(task.id))
    })
  return waking || (Array.isArray(session_crons) && session_crons.length > 0)
}

// A line that ends "with" and says start, session or fresh ("Start the next session in `~/work` with:")
const WITH_START = (line: string): boolean => /\bwith$/i.test(line) && /\b(?:start|session|fresh)/i.test(line)
// A line that names a session to start or the prompt to start one, by any of these. The whole line is read: a line is
// often a paragraph whose session words come a sentence or two before the colon ("This session is large, so start a
// fresh one. Everything is committed. To continue:"); "in one sentence" means with no . ; : ! or ? between the words.
const NAMES_SESSION = new RegExp(
  [
    /\b(?:new|fresh|next)\b[^\n]*\bsession\b/, // "Prompt for the next session"
    /\b(?:new|fresh|next)\s+sessions\b(?!['’])/, // "Prompts for the fresh sessions", not "the new sessions' rows"
    /\bsession\b[^\n]*\b(?:new|fresh|next)\b/, // "This session is large, so start a fresh one"
    /\b(?:a|new)\s+session\s+started\s+(?:in|from)\b/, // "For a session started in the docs folder"
    /\bsession\s+\d+\b[^.;:!?\n]*\bstarted\s+(?:in|from)\b/, // "**Session 2**, started in `~/x`"
    /\bstart\b[^\n]*\b(?:in|from)\s+[`~/]/, // "Start in `~/work/beta`"
    // "Open Claude Code in `~/x`", "Run `claude` in `~/x`"
    /\b(?:open|launch|run|start)\s+(?:claude(?:\s+code)?|`claude`)\s+(?:in|from)\s+[`~/]/,
    /\bin\s+[`~/][^\n]*\brun\s+`claude`/, // "Open a terminal in `~/x`, run `claude`"
    /\b(?:start|starting|suggested(?:\s+next)?)\s+prompt\b/, // "Starting prompt", "Suggested next prompt"
    /\bprompt\s+(?:for|to\s+start|to\s+use)\b/, // "Prompt to use once the merge is in"
    /\bhere(?:\s+is|'s)\s+the\s+prompt\s*$/, // "here is the prompt", not "Here is the prompt the reviewer got"
    /\bstart(?:ing)?\s+fresh\b/, // "To go on, start fresh"
    // "use this prompt", "paste the start prompt", not "Use the following system prompt"
    /\b(?:use|paste|copy)\b[^\n]*\b(?:this|that|these|the(?:\s+following)?)\s+(?:(?!system\b)\w+\s+){0,2}prompts?\b/,
    /\b(?:use|paste|copy)\b[^\n]*\bprompts?\s+(?:below|above)\b/, // "Paste one of two prompts below"
    // "The same prompt, if you'd rather paste it", not "If the prompt asks for a key, paste"
    /\b(?:this|that|the|same|queued)\s+prompt\b[^\n]*\bpaste\s+(?:it|this|that)\s*$/,
    /\bprompt\b[^\n]*\bqueued\b/, // "The prompt is queued there"
    /\bqueued\b[^\n]*\bprompt\b/, // "That loads the queued prompt"
  ]
    .map((r) => r.source)
    .join('|'),
  'i',
)
// "To start the build session that makes the change", in one sentence; not "Start-up took 3 s. The session list" nor
// "start, type this in session A". Its letters are spelled in both cases rather than given the i flag, so that a
// session's label ("session A", "session 2") is a capital letter or a digit, case-sensitively: "start the session a
// second time" is a start
const START_SESSION = /\b[Ss][Tt][Aa][Rr][Tt]\b(?!-)[^.;:!?\n]*\b[Ss][Ee][Ss][Ss][Ii][Oo][Nn]\b(?!\s+[A-Z0-9]\b)/
// Claude Code's own input prompt, where a command is typed, names no session to start ("Paste this at the prompt:",
// "Copy it into the prompt:", "At the prompt, paste:"): every such phrase is left out of the line before NAMES_SESSION
// reads it
const AT_PROMPT = /\b(?:at|into|in|to)\s+(?:the|your|its|claude(?:\s+code)?'s)\s+(?:input\s+)?prompt\b/gi
// Steps of a test in other tabs, and a command typed here without a new session, are not a handoff. A line with a
// Terminal tab is one only when it starts a new, fresh or next session in a folder ("In a new Terminal tab, start a new
// Claude Code session in `~/x`:"); "without ... session" vetoes only within one sentence
const NOT_HANDOFF = (line: string): boolean =>
  (/\bterminal tabs?\b/i.test(line) &&
    !/\b(?:new|fresh|next)\s+(?:\w+\s+){0,3}session\s+(?:in|from)\s+[`~/]/i.test(line)) ||
  /\bwithout\b[^.;:!?\n]*\bsession\b/i.test(line)

// A reply that hands off to a new session: a line ending in ":" right before a plain or text code block, the prompt to
// start it with, that is WITH_START, or NAMES_SESSION or START_SESSION and not NOT_HANDOFF. A block in another language
// ("Run it with:" before a bash block), or a line that names no new session ("It failed with:"), is not one.
export const isHandoff = (text: unknown): boolean => {
  if (typeof text !== 'string') return false
  const re = /^([^\n]*):[ \t]*\n(?:[ \t]*\n)*[ \t]*```(?:text|txt|plaintext)?[ \t]*\n/gim
  for (const m of text.matchAll(re)) {
    const line = m[1] ?? ''
    const read = line.replace(AT_PROMPT, ' ')
    if (WITH_START(line) || ((NAMES_SESSION.test(read) || START_SESSION.test(read)) && !NOT_HANDOFF(line))) return true
  }
  return false
}

// The agents a message carries: no busy one older than two hours, and the 64 with the latest epochs
export const agentsToSend = (agents: Record<string, string>, nowS: number): Record<string, string> => {
  const live = Object.entries(agents).filter(([, line]) => !(wordOf(line) === 'busy' && nowS - epochOf(line) > AGENT_BUSY_MAX_AGE_S))
  live.sort((a, b) => epochOf(b[1]) - epochOf(a[1]) || (a[0] < b[0] ? -1 : 1))
  return Object.fromEntries(live.slice(0, AGENTS_MAX))
}

// The bundle IDs to feed: the release ID, then the valid ones of the option (comma-separated, four at most)
export const candidateIds = (extra: unknown): string[] => {
  const ids = [RELEASE_BUNDLE_ID]
  if (typeof extra !== 'string') return ids
  let n = 0
  for (const part of extra.split(',')) {
    const id = part.trim()
    if (!/^[A-Za-z0-9.-]{1,64}$/.test(id) || ids.includes(id)) continue
    if (n >= EXTRA_IDS_MAX) break
    ids.push(id)
    n += 1
  }
  return ids
}

export const socketPath = (home: string, bundleId: string): string => `${home}/Library/Containers/${bundleId}/Data/m.sock`

export const lastPart = (path: string): string | null => path.split('/').filter(p => p !== '').pop() ?? null

export type UsageIn = {
  startedAt: number
  context: { tokens?: number; window: number; percent?: number }
  rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[]
  cost?: { usd: number }
}

export type RecordIn = {
  nowMs: number
  sessionId: string
  root: string
  model: string
  version: string
  usage: UsageIn
  title: string | null
  effort: string | null
}

// the v1 record, in the fields the app reads
export const buildRecord = (r: RecordIn) => {
  const limits: Record<string, { used_percentage: number; resets_at: number | null }> = {}
  for (const l of r.usage.rateLimits) {
    if (l.kind !== 'five_hour' && l.kind !== 'seven_day') continue
    const at = l.resetsAt === undefined ? Number.NaN : Date.parse(l.resetsAt)
    limits[l.kind] = { used_percentage: l.percentUsed, resets_at: Number.isFinite(at) ? Math.floor(at / 1000) : null }
  }
  return {
    v: WIRE_VERSION,
    written_at: Math.floor(r.nowMs / 1000),
    session_id: r.sessionId,
    session_name: r.title,
    project: lastPart(r.root),
    model: { id: r.model },
    effort: { level: r.effort },
    context_window: {
      used_percentage: r.usage.context.percent ?? null,
      context_window_size: r.usage.context.window,
      used_tokens: r.usage.context.tokens ?? null,
    },
    cost: { total_cost_usd: r.usage.cost?.usd ?? null, total_duration_ms: r.nowMs - r.usage.startedAt },
    ...(Object.keys(limits).length > 0 ? { rate_limits: limits } : {}),
    version: r.version,
  }
}

// readsTabs: this mod can be asked to read Terminal's tab bar (true in every update). tabs: the reader's latest reading,
// none for a non-reader. can_update: this mod can run an update when devTopBars sends a token (every update). updateResult:
// the outcome of the run that token started, kept in every update after it. extra.surface: where the session runs, sent
// only when known. extra.asks: state.ask, the main thread's ask or null in every update, and state.agent_asks, only when
// a subagent has one.
export const buildUpdate = (
  snap: UsageFeedSnap,
  interactive: boolean,
  record: ReturnType<typeof buildRecord>,
  nowS: number,
  readsTabs = false,
  tabs: Tabs | null = null,
  updateResult: UpdateResult | null = null,
  extra: { asks?: SentAsks; surface?: Surface | null } = {},
) => ({
  v: WIRE_VERSION,
  kind: 'update' as const,
  seq: snap.seq,
  mod: MOD_VERSION,
  ...(readsTabs ? { reads_tabs: true as const } : {}),
  can_update: true as const,
  interactive,
  ...(extra.surface != null ? { surface: extra.surface } : {}),
  record,
  state: {
    main: snap.main,
    agents: agentsToSend(snap.agents, nowS),
    ask: extra.asks?.main ?? null,
    ...(extra.asks !== undefined && Object.keys(extra.asks.agents).length > 0 ? { agent_asks: extra.asks.agents } : {}),
    ...(snap.handoff === true ? { handoff: true as const } : {}),
    ...(snap.background === true ? { background: true as const } : {}),
  },
  ...(tabs !== null ? { tabs } : {}),
  ...(updateResult !== null ? { update_result: updateResult } : {}),
})

export type Update = ReturnType<typeof buildUpdate>

// What one app takes: how many UTF-16 units of a question and how many bytes of body. An app says it takes full text
// with "asks":2 in its 200 reply (parseReply); until it does, and after any reply without it, it gets the legacy wire.
// ids: the main thread's answerable question carries its id; an app says so with "asks":3
export type AskWire = { questionMax: number; bodyMax: number; ids?: boolean }
export const WIRE_LEGACY: AskWire = { questionMax: ASK_QUESTION_LEGACY_MAX, bodyMax: BODY_MAX_BYTES_LEGACY }
export const WIRE_FULL: AskWire = { questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL }
export const WIRE_ANSWERS: AskWire = { questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL, ids: true }

// The ask with each question cut to max UTF-16 units; the same object when none is longer. cutText(cutText(s, 2000), 300)
// is cutText(s, 300), so an ask kept at 2,000 and cut here is the ask cut at 300 when it was read.
const cutQuestions = (a: Ask | null, max: number): Ask | null => {
  if (a === null || a.kind !== 'question' || a.questions.every(x => x.question.length <= max)) return a
  return { ...a, questions: a.questions.map(x => (x.question.length <= max ? x : { ...x, question: cutText(x.question, max) })) }
}

// The update with the subagents' questions cut to max; the same object when none is longer
const cutAgentAsks = (u: Update, max: number): Update => {
  const was = u.state.agent_asks
  if (was === undefined) return u
  const entries = Object.entries(was)
  const cut = entries.map(([k, a]) => [k, cutQuestions(a, max) as Ask] as const)
  if (cut.every(([k, a], i) => a === entries[i]![1] && k === entries[i]![0])) return u
  return { ...u, state: { ...u.state, agent_asks: Object.fromEntries(cut) } }
}

// The update with the main thread's and the subagents' questions cut to max; the same object when none is longer
const cutAsks = (u: Update, max: number): Update => {
  const ask = cutQuestions(u.state.ask, max)
  const main = ask === u.state.ask ? u : { ...u, state: { ...u.state, ask } }
  return cutAgentAsks(main, max)
}

// Whether an ask of the update has a question over the legacy cut
export const hasLongQuestion = (asks: SentAsks): boolean =>
  [asks.main, ...Object.values(asks.agents)].some(a => a?.kind === 'question' && a.questions.some(x => x.question.length > ASK_QUESTION_LEGACY_MAX))

// The update with the main thread's ask stripped of its id
const withoutAskId = (u: Update): Update => {
  const { id: _id, ...ask } = u.state.ask as Ask & { kind: 'question' }
  return { ...u, state: { ...u.state, ask } }
}

// The text to post, cut to the wire's question length. Past its body limit, in this order: without tabs (counted by the
// caller); the subagents' questions cut to 300 units; without the subagents' asks; the main thread's questions cut to one
// length, the longest that fits (found by halving), none shorter than a cut ending in "…"; last, the main thread's question
// sent with no questions. A permission's tool name stays.
export const updateText = (u1: Update, wire: AskWire = WIRE_LEGACY): { text: string; droppedTabs: boolean } => {
  const fits = (t: string): boolean => utf8(t).length <= wire.bodyMax
  // An app that has not said it serves answers never sees an id (only the main thread's ask can carry one)
  const u0 = wire.ids !== true && u1.state.ask?.kind === 'question' && u1.state.ask.id !== undefined ? withoutAskId(u1) : u1
  const u = cutAsks(u0, wire.questionMax)
  const text = JSON.stringify(u)
  if (fits(text)) return { text, droppedTabs: false }
  const { tabs: _t, ...rest } = u
  const droppedTabs = u.tabs !== undefined
  const noTabs = JSON.stringify(rest)
  if (fits(noTabs)) return { text: noTabs, droppedTabs }
  const restUpdate = rest as Update
  const agentsCut = cutAgentAsks(restUpdate, ASK_QUESTION_LEGACY_MAX)
  if (agentsCut !== restUpdate) {
    const shorter = JSON.stringify(agentsCut)
    if (fits(shorter)) return { text: shorter, droppedTabs }
  }
  const { agent_asks: _a, ...state } = rest.state
  const noAgentAsks = { ...rest, state }
  const fewer = JSON.stringify(noAgentAsks)
  if (fits(fewer)) return { text: fewer, droppedTabs }
  const main = state.ask
  if (main?.kind === 'question' && main.questions.length > 0) {
    const withCap = (cap: number): string => JSON.stringify({ ...noAgentAsks, state: { ...state, ask: cutQuestions(main, cap) } })
    if (fits(withCap(1))) {
      let lo = 1
      let hi = wire.questionMax
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        if (fits(withCap(mid))) lo = mid
        else hi = mid - 1
      }
      return { text: withCap(lo), droppedTabs }
    }
  }
  const ask: Ask | null = state.ask?.kind === 'question' ? { kind: 'question', questions: [] } : state.ask
  return { text: JSON.stringify({ ...noAgentAsks, state: { ...state, ask } }), droppedTabs }
}

export const buildEnd = (seq: number, sessionId: string) => ({ v: WIRE_VERSION, kind: 'end' as const, seq, mod: MOD_VERSION, session_id: sessionId })

// The session's snapshot after /clear or a resume: the same process under a new id, main idle, no agents, no name
export const afterClear = (snap: UsageFeedSnap, nowS: number): UsageFeedSnap => ({ ...snap, main: `idle ${nowS}`, agents: {}, title: null, handoff: false, background: false })

// ---------------------------------------------------------------- what a waiting session asks, and where it runs

export type AskQuestion = { question: string; options: string[]; multi: boolean }
// A question (AskUserQuestion: its questions, their options' labels and whether each takes several answers; headers and
// descriptions left out) or a permission (the tool's name only: no command and nothing else of the tool's input)
// id: 16 lowercase hex digits, on the main thread's answerable question only (askIdOf); sent only to an app that said it
// serves answers (WIRE_ANSWERS)
export type Ask = { kind: 'question'; questions: AskQuestion[]; id?: string } | { kind: 'permission'; tool: string }
// The asks an update carries: the main thread's, and waiting subagents' by agentKey
export type SentAsks = { main: Ask | null; agents: Record<string, Ask> }
export type Surface = 'terminal' | 'desktop' | 'daemon'

// A lone surrogate half would be sent as "\ud83d", which the app's JSON parser refuses, and with it the whole update:
// each becomes U+FFFD
const wellFormed = (s: string): string => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '�')

// At most max UTF-16 units; a longer text is cut, never through a surrogate pair, and ends in "…"
export const cutText = (s: string, max: number): string => {
  const w = wellFormed(s)
  if (w.length <= max) return w
  let end = max - 1
  const c = w.charCodeAt(end - 1)
  if (c >= 0xd800 && c <= 0xdbff) end -= 1
  return `${w.slice(0, end)}…`
}

// The ask of a classic.PermissionRequest event, bounded; null when it names no tool. Only these fields are read.
export const askOf = (e: unknown): Ask | null => {
  if (typeof e !== 'object' || e === null) return null
  const { tool_name, tool_input } = e as { tool_name?: unknown; tool_input?: unknown }
  if (typeof tool_name !== 'string' || tool_name === '') return null
  if (tool_name !== 'AskUserQuestion') return { kind: 'permission', tool: cutText(tool_name, ASK_LABEL_MAX) }
  const all = typeof tool_input === 'object' && tool_input !== null ? (tool_input as { questions?: unknown }).questions : undefined
  const questions: AskQuestion[] = []
  if (Array.isArray(all)) {
    for (const q of all) {
      if (questions.length >= ASK_QUESTIONS_MAX) break
      if (typeof q !== 'object' || q === null) continue
      const { question, options, multiSelect } = q as { question?: unknown; options?: unknown; multiSelect?: unknown }
      if (typeof question !== 'string') continue
      const labels: string[] = []
      if (Array.isArray(options)) {
        for (const o of options) {
          if (labels.length >= ASK_OPTIONS_MAX) break
          const label = typeof o === 'object' && o !== null ? (o as { label?: unknown }).label : undefined
          if (typeof label === 'string') labels.push(cutText(label, ASK_LABEL_MAX))
        }
      }
      questions.push({ question: cutText(question, ASK_QUESTION_MAX), options: labels, multi: multiSelect === true })
    }
  }
  return { kind: 'question', questions }
}

// ---------------------------------------------------------------- answering a question from the phone

// A question's id: 16 lowercase hex digits, FNV-1a 64 of the session, the ask's key, the time, a per-process counter and
// the questions as they came. Made once per answerable question and kept in memory only.
export const askIdOf = (p: { sessionId: string; askKey: string; nowMs: number; counter: number; questions: unknown }): string =>
  fnv1a64([p.sessionId, p.askKey, String(p.nowMs), String(p.counter), JSON.stringify(p.questions) ?? ''].join('\x1f'))

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

// The questions of an AskUserQuestion's tool_input that the phone may answer by option numbers, or null: 1 to 4 questions,
// each with a non-empty string question and 1 to 4 options that each have a non-empty string label (the phone's parser drops an empty one; so that an option's number is its place
// in tool_input's own list), multiSelect absent or a boolean, no two questions with the same text (the answers are keyed
// by it), and no label holding ", " in a multiSelect question (its answer is the labels joined with ", ")
const answerQuestions = (toolInput: unknown): { question: string; labels: string[]; multi: boolean }[] | null => {
  if (!isObj(toolInput)) return null
  const all = toolInput.questions
  if (!Array.isArray(all) || all.length < 1 || all.length > ASK_QUESTIONS_MAX) return null
  const out: { question: string; labels: string[]; multi: boolean }[] = []
  for (const q of all) {
    if (!isObj(q) || typeof q.question !== 'string' || q.question === '') return null
    const { options, multiSelect } = q
    if (!Array.isArray(options) || options.length < 1 || options.length > ASK_OPTIONS_MAX) return null
    if (multiSelect !== undefined && typeof multiSelect !== 'boolean') return null
    const labels: string[] = []
    for (const o of options) {
      if (!isObj(o) || typeof o.label !== 'string' || o.label === '') return null
      labels.push(o.label)
    }
    const multi = multiSelect === true
    if (multi && labels.some(l => l.includes(', '))) return null
    if (out.some(x => x.question === q.question)) return null
    out.push({ question: q.question, labels, multi })
  }
  return out
}

export const answerableAsk = (toolInput: unknown): boolean => answerQuestions(toolInput) !== null

// The answers for a pick, or null: pick has one entry per question, in order; each entry is an ascending list of distinct
// whole numbers, each an index into that question's options, one for a single choice and one or more for a multiSelect.
// answers[question] is the label (the original, not a cut one) or, for several, the labels in option order joined with ", ".
export const answersFrom = (toolInput: unknown, pick: unknown): Record<string, string> | null => {
  const qs = answerQuestions(toolInput)
  if (qs === null || !Array.isArray(pick) || pick.length !== qs.length) return null
  const answers: Record<string, string> = {}
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i]!
    const chosen: unknown = pick[i]
    if (!Array.isArray(chosen) || chosen.length < 1 || (!q.multi && chosen.length !== 1)) return null
    let prev = -1
    const picked: string[] = []
    for (const n of chosen) {
      if (typeof n !== 'number' || !Number.isInteger(n) || n <= prev || n >= q.labels.length) return null
      prev = n
      picked.push(q.labels[n]!)
    }
    answers[q.question] = picked.join(', ')
  }
  return answers
}

// Whether the wait for one question, begun at startMs, has lasted ANSWER_WAIT_MAX_MS by nowMs
export const answerWaitOver = (startMs: number, nowMs: number): boolean => !(nowMs - startMs < ANSWER_WAIT_MAX_MS)

// Whether a Claude Code version ("2.1.337", a suffix after the third number allowed) is at least min, part by part
export const versionAtLeast = (version: unknown, min: string = CC_MIN_ANSWER_VERSION): boolean => {
  const parse = (v: unknown): number[] | null => {
    const m = typeof v === 'string' ? /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:[-+].*)?$/.exec(v) : null
    return m === null ? null : [Number(m[1]), Number(m[2]), Number(m[3])]
  }
  const a = parse(version)
  const b = parse(min)
  if (a === null || b === null) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!
  return true
}

// The key an ask is kept under: '' for the main thread (agentKey never gives ''), else the agent's key
export const askKey = (agentId: string | undefined): string => (agentId === undefined || agentId === '' ? '' : agentKey(agentId))

// Forget, in place, every ask whose agent no longer waits in this snapshot: an ask is cleared by whatever moves its
// agent's word away from waiting, or removes the agent
export const pruneAsks = (asks: Map<string, Ask>, snap: UsageFeedSnap): void => {
  for (const k of [...asks.keys()]) {
    if (wordOf(k === '' ? snap.main : snap.agents[k]) !== 'waiting') asks.delete(k)
  }
}

// The asks an update carries: the main thread's while it waits, and those of at most 8 waiting subagents among the
// agents the update sends, latest first
export const asksToSend = (asks: ReadonlyMap<string, Ask>, snap: UsageFeedSnap, nowS: number): SentAsks => {
  const main = wordOf(snap.main) === 'waiting' ? (asks.get('') ?? null) : null
  const agents: Record<string, Ask> = {}
  let n = 0
  for (const [key, line] of Object.entries(agentsToSend(snap.agents, nowS))) {
    if (n >= ASK_AGENTS_MAX) break
    const a = asks.get(key)
    if (wordOf(line) !== 'waiting' || a === undefined) continue
    agents[key] = a
    n += 1
  }
  return { main, agents }
}

// Where the session runs: from CLAUDE_CODE_ENTRYPOINT ('claude-desktop' in the desktop app, 'cli' in a terminal,
// 'sdk-cli' for claude -p: measured on Claude Code 2.1.334 and 2.1.335), else from the session's surfaces; 'daemon' for a
// background session that Claude Code's daemon runs (CLAUDE_CODE_SESSION_KIND bg), whatever the entry point; none for any
// other kind
export const surfaceOf = (entrypoint: unknown, surfaces: readonly unknown[], background: boolean): Surface | null => {
  if (background) return 'daemon'
  if (entrypoint === 'claude-desktop') return 'desktop'
  if (entrypoint === 'cli') return 'terminal'
  if (surfaces.includes('desktop')) return 'desktop'
  if (surfaces.includes('terminal')) return 'terminal'
  return null
}

// ---------------------------------------------------------------- Terminal's tab bar

export type Tab = { n: string; f?: string }
export type Tabs = {
  read_at: number
  windows?: Tab[][]
  refused?: 'accessibility' | 'automation'
  failed?: 'timeout' | 'error'
  stalled?: 'timeout'
}
export type ReadOutcome = { kind: 'ok'; stdout: string } | { kind: 'refused'; word: 'accessibility' | 'automation' } | { kind: 'timeout' } | { kind: 'error' }

// Cut to TAB_TEXT_MAX UTF-16 units, never through the middle of a surrogate pair: a lone half would be sent as "\ud83d",
// which the app's JSON parser refuses, and with it the whole update
const cutUnits = (s: string): string => {
  if (s.length <= TAB_TEXT_MAX) return s
  const last = s.charCodeAt(TAB_TEXT_MAX - 1)
  return s.slice(0, last >= 0xd800 && last <= 0xdbff ? TAB_TEXT_MAX - 1 : TAB_TEXT_MAX)
}

// A tab's title to the session name and folder it shows; null when it is not a Claude Code tab. A last segment that is
// a window's size ("80×24") goes first; segments are split on " — ". The name is what follows a status mark in the
// first segment after the first that starts with one. The folder is the last part of the first segment when it is a
// path, or that segment when it has no "/".
export const parseTitle = (title: string): Tab | null => {
  let segs = title.split(' \u2014 ')
  if (segs.length > 1 && /^\d+\u00d7\d+$/.test(segs[segs.length - 1])) segs = segs.slice(0, -1)
  const i = segs.findIndex((s, k) => k > 0 && TAB_MARKS.some(m => s.startsWith(`${m} `)))
  if (i < 0) return null
  const n = cutUnits(segs[i].slice(2).trim())
  const s0 = segs[0]
  const f = s0.startsWith('~') || s0.startsWith('/') ? s0.split('/').pop() : !s0.includes('/') ? s0 : undefined
  return f !== undefined && f !== '' ? { n, f: cutUnits(f) } : { n }
}

// The read's stdout to windows: a window with no Claude Code tab is left out; at most 16 windows and 48 tabs
export const parseWindows = (stdout: string): Tab[][] => {
  const windows: Tab[][] = []
  let count = 0
  for (const line of stdout.split('\n')) {
    if (line === '') continue
    if (windows.length >= TABS_WINDOWS_MAX || count >= TABS_TABS_MAX) break
    const tabs: Tab[] = []
    for (const t of line.split('\u001f')) {
      if (count + tabs.length >= TABS_TABS_MAX) break
      const tab = parseTitle(t)
      if (tab !== null) tabs.push(tab)
    }
    if (tabs.length > 0) {
      windows.push(tabs)
      count += tabs.length
    }
  }
  return windows
}

// A run that ended with an exit status other than 0
export const classifyExit = (stderr: string): ReadOutcome => {
  if (/-25211|assistive access/i.test(stderr)) return { kind: 'refused', word: 'accessibility' }
  if (/-1743|Not authorized to send Apple events/i.test(stderr)) return { kind: 'refused', word: 'automation' }
  return { kind: 'error' }
}

// A run the engine rejected: a timeout when the message says so or the call took the whole time allowed
export const classifyReject = (message: string, elapsedMs: number): ReadOutcome =>
  /time(d)?[ -]?out|still running after/i.test(message) || elapsedMs >= TABS_READ_TIMEOUT_MS ? { kind: 'timeout' } : { kind: 'error' }

// A read with no window at all (Terminal off the current Space, or none open) writes no line
const hasWindow = (stdout: string): boolean => stdout.split('\n').some(l => l !== '')

// The reader's tabs after one read; prev is null before any
export const nextTabs = (prev: Tabs | null, o: ReadOutcome, nowS: number): Tabs | null => {
  const good = prev?.windows !== undefined
  switch (o.kind) {
    case 'ok': {
      if (hasWindow(o.stdout)) return { read_at: nowS, windows: parseWindows(o.stdout) }
      // no window: the last reading stays, a stall gone
      if (good && prev !== null) {
        const { stalled: _s, ...rest } = prev
        return rest
      }
      return { read_at: nowS, windows: [] }
    }
    case 'refused':
      return { read_at: nowS, refused: o.word }
    case 'timeout':
      return good && prev !== null ? { ...prev, stalled: 'timeout' } : { read_at: nowS, failed: 'timeout' }
    case 'error':
      return good ? prev : { read_at: nowS, failed: 'error' }
  }
}

// What makes the reader send at once: the windows, the refusal, the failure or the stall changed (read_at does not)
export const tabsKey = (t: Tabs | null): string => (t === null ? '' : JSON.stringify([t.windows, t.refused, t.failed, t.stalled]))

// The cadence after a read: slow after a refusal or a timeout until a read succeeds; an error leaves it as it was
export const slowAfter = (o: ReadOutcome, wasSlow: boolean): boolean => (o.kind === 'ok' ? false : o.kind === 'error' ? wasSlow : true)

// An app's reply body: a JSON object, at most 64 bytes of text used. tabs: its "tabs" is true. update: its "update" is
// a token, 16 lowercase hex digits; any other value is no token.
// wait: its "wait" is true, so a GET /v1/wait may follow.
// asks: its "asks" is an integer of 2 or more, so the app takes a question of 2,000 units and a body of 64,000 bytes; an
// absent "asks", and any other value (1, "2", 2.5, null), mean the app takes only what 1.6.0 sent.
// answers: its "asks" is an integer of 3 or more: it also serves GET /v1/answer/<id> and takes the id of a question.
export type Reply = { tabs: boolean; wait: boolean; update: string | null; asks: boolean; answers: boolean }
export const parseReply = (text: unknown): Reply => {
  const none: Reply = { tabs: false, wait: false, update: null, asks: false, answers: false }
  if (typeof text !== 'string' || utf8(text).length > ASK_TEXT_MAX_BYTES) return none
  try {
    const v: unknown = JSON.parse(text)
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return none
    const o = v as { tabs?: unknown; wait?: unknown; update?: unknown; asks?: unknown }
    return {
      tabs: o.tabs === true,
      wait: o.wait === true,
      update: typeof o.update === 'string' && /^[0-9a-f]{16}$/.test(o.update) ? o.update : null,
      asks: typeof o.asks === 'number' && Number.isInteger(o.asks) && o.asks >= 2,
      answers: typeof o.asks === 'number' && Number.isInteger(o.asks) && o.asks >= 3,
    }
  } catch {
    return none
  }
}

// ---------------------------------------------------------------- the click on a session's row

// The answer to GET /v1/wait: {"select":true} after a click on this session's row, {} when the app's hold ran out; any
// other text, or one over 64 bytes, is bad
export const parseWaitReply = (text: unknown): 'select' | 'none' | 'bad' => {
  if (typeof text !== 'string' || utf8(text).length > ASK_TEXT_MAX_BYTES) return 'bad'
  try {
    const v: unknown = JSON.parse(text)
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'bad'
    const keys = Object.keys(v)
    if (keys.length === 0) return 'none'
    return keys.length === 1 && (v as { select?: unknown }).select === true ? 'select' : 'bad'
  } catch {
    return 'bad'
  }
}

// The answer to GET /v1/answer/<id>, at most 64 bytes: {} when the app's hold ran out (none), {"gone":true} when the app
// no longer takes an answer for that id (gone), {"pick":[[0],[1,2]]} (only that key: 1 to 4 lists of 1 to 4 whole numbers
// from 0 to 3) for a pick, anything else bad. The longest pick, four lists of four, is 50 bytes.
export type AnswerReply = { kind: 'none' } | { kind: 'gone' } | { kind: 'bad' } | { kind: 'pick'; pick: number[][] }
export const parseAnswerReply = (text: unknown): AnswerReply => {
  const bad: AnswerReply = { kind: 'bad' }
  if (typeof text !== 'string' || utf8(text).length > ASK_TEXT_MAX_BYTES) return bad
  try {
    const v: unknown = JSON.parse(text)
    if (!isObj(v)) return bad
    const keys = Object.keys(v)
    if (keys.length === 0) return { kind: 'none' }
    if (keys.length !== 1) return bad
    if (keys[0] === 'gone') return v.gone === true ? { kind: 'gone' } : bad
    if (keys[0] !== 'pick') return bad
    const pick = v.pick
    if (!Array.isArray(pick) || pick.length < 1 || pick.length > ASK_QUESTIONS_MAX) return bad
    for (const l of pick) {
      if (!Array.isArray(l) || l.length < 1 || l.length > ASK_OPTIONS_MAX) return bad
      if (!l.every(n => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < ASK_OPTIONS_MAX)) return bad
    }
    return { kind: 'pick', pick: pick as number[][] }
  } catch {
    return bad
  }
}

// TTY_SCRIPT's output: the tty's device path, only when the program is exactly Apple_Terminal and the tty is ttys and
// 1 to 4 digits, so that what goes into the select script is digits only
export const parseTtyLine = (stdout: unknown): string | null => {
  if (typeof stdout !== 'string') return null
  const m = /^(\S+) (ttys\d{1,4})\s*$/.exec(stdout)
  return m !== null && m[1] === 'Apple_Terminal' ? `/dev/${m[2]}` : null
}

// Terminal lists each native tab as a window of one tab; bring the window whose tab has this tty to the front. The tty is
// a parseTtyLine result: the only input of the script. The argv after /usr/bin/osascript.
export const selectScript = (tty: string): string[] => [
  '-e', 'tell application "Terminal"',
  '-e', 'repeat with w in windows',
  '-e', `if tty of tab 1 of w is "${tty}" then`,
  '-e', 'set index of w to 1',
  '-e', 'activate',
  '-e', 'return "ok"',
  '-e', 'end if',
  '-e', 'end repeat',
  '-e', 'return "none"',
  '-e', 'end tell',
]

// ---------------------------------------------------------------- the update devTopBars asks for

export type UpdateResult = {
  token: string
  outcome: 'updated' | 'up_to_date' | 'failed'
  old_version?: string
  new_version?: string
  failure_code?: string
}

const isVersion = (v: unknown): v is string => typeof v === 'string' && v.length <= VERSION_MAX_BYTES && /^\d+\.\d+\.\d+$/.test(v)
const isCode = (v: unknown): v is string => typeof v === 'string' && v.length <= FAILURE_CODE_MAX_BYTES && /^[a-z_]+$/.test(v)

// The last line of a command's stdout that is a JSON object for that command; the CLI may print a plain line after it
const lastJson = (stdout: string, command: string): Record<string, unknown> | null => {
  const lines = stdout.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const v: unknown = JSON.parse(lines[i])
      if (typeof v === 'object' && v !== null && !Array.isArray(v) && (v as { command?: unknown }).command === command) return v as Record<string, unknown>
    } catch {
      // not a JSON line
    }
  }
  return null
}

// What `claude plugin update --json` said; nothing else of its output is kept
export const parseUpdateJson = (stdout: string, exitCode: number): Omit<UpdateResult, 'token'> => {
  const j = lastJson(stdout, 'update')
  if (j === null) return { outcome: 'failed', failure_code: 'unreadable' }
  if (j.outcome === 'failed') return { outcome: 'failed', failure_code: isCode(j.failureCode) ? j.failureCode : 'failed' }
  if (j.outcome !== 'ok' || exitCode !== 0 || (j.updateOutcome !== 'updated' && j.updateOutcome !== 'up_to_date')) return { outcome: 'failed', failure_code: 'unreadable' }
  return {
    outcome: j.updateOutcome,
    ...(isVersion(j.oldVersion) ? { old_version: j.oldVersion } : {}),
    ...(isVersion(j.newVersion) ? { new_version: j.newVersion } : {}),
  }
}

// The failure code of `claude plugin marketplace update --json`, or null when it worked. An install from another
// marketplace has no "halfmarble" to update and ends here, with the CLI's own code after the prefix.
export const marketplaceFailure = (stdout: string, exitCode: number): string | null => {
  const j = lastJson(stdout, 'marketplace-update')
  if (j?.outcome !== 'failed' && exitCode === 0) return null
  const code = j?.failureCode
  return `marketplace_${isCode(code) ? code : 'failed'}`.slice(0, FAILURE_CODE_MAX_BYTES)
}

// A run the engine rejected: a timeout when the message says so or the call took the whole time allowed, else it did
// not start
export const updateRejectCode = (message: string, elapsedMs: number): 'timeout' | 'not_started' =>
  /time(d)?[ -]?out|still running after/i.test(message) || elapsedMs >= UPDATE_TIMEOUT_MS ? 'timeout' : 'not_started'
