// The pure part of usage-feed: events to a session's state, and state plus usage to the message the sender posts.
// Nothing here calls the engine, so claude plugin test checks it by plain calls.
import type { Readings, UsageFeedSnap } from '../types'

export const RELEASE_BUNDLE_ID = 'com.halfmarblellc.upmonitor'
// Keep equal to "version" in .claude-plugin/plugin.json
export const MOD_VERSION = '1.31.0'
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
// The longest reply to a POST /v1/session that parseReply reads (64 until 1.10.0). Every update says it, as "reply_max", so
// that an app writes a longer reply (one with "steps") only to a mod that reads it; the replies to GET /v1/wait and
// GET /v1/answer/<id> stay at ASK_TEXT_MAX_BYTES.
export const REPLY_MAX_BYTES = 128
// Waiting for a click on this session's row in devTopBars' panel: the app holds a GET up to 25 s, so the fetch is raced
// against a little more; selecting the session's Terminal tab, and the one read of its tty
export const WAIT_RACE_MS = 28000
export const SELECT_TIMEOUT_MS = 3000
export const TTY_READ_TIMEOUT_MS = 1500
// The child's parent is the claude process: its TERM_PROGRAM and the tty it runs on, as "Apple_Terminal ttys007"
// The one read of which Terminal tab is in front: the answer is read by parseFrontLine, as "true, /dev/ttys003"
export const FRONT_ARGV = ['/usr/bin/osascript', '-e', 'tell application "Terminal" to get {frontmost, tty of selected tab of front window}']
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
// A handoff started from the phone: the oldest Claude Code measured to take the mod's own clear and `go`; the one word the
// mod ever submits (a constant: nothing from the app, the network or a reply is submitted); the one line of a Bash call's
// output that says a handoff was queued for this terminal; and the name the mod's own rows carry as their origin
export const CC_MIN_HANDOFF_VERSION = '2.1.339'
export const HANDOFF_GO_TEXT = 'go'
export const HANDOFF_LINE = 'To load it in this terminal: `/clear`, then `go`.'
export const MOD_NAME = 'usage-feed'
// Allowing or denying a tool from the phone (a permit). The tools whose requests may be answered there: those measured to
// take a PermissionRequest hook's allow and deny, and whose input is all that an Allow approves. A tool not listed is
// never answerable; the two named in PERMIT_NEVER are never answerable whatever the list holds (their dialog is the call
// itself, and their input does not hold what an Allow would approve).
export const PERMIT_TOOLS: readonly string[] = ['Bash', 'Write', 'Edit']
export const PERMIT_NEVER: readonly string[] = ['ExitPlanMode', 'EnterPlanMode']
// A permit's text is at most this many UTF-16 units and is never cut: a longer one is not answerable. Its folder likewise.
export const PERMIT_TEXT_MAX = 2000
export const PERMIT_CWD_MAX = 300
// What the session is told when the phone denies
export const PERMIT_DENY_MESSAGE = 'Denied from the phone. Do not do this another way; if it is needed, say so.'
// Claude Code's status marks in a tab title, each followed by a space
export const TAB_MARKS = ['\u2733', '\u25d0', '\u25d1']
// Each window's tab titles joined by the unit separator, one window to a line; a window with no tab group (one tab)
// gives its own title. With no window at all while Terminal is the app in front, the record separator alone
// (EMPTY_IN_FRONT)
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
  '  if out is "" and frontmost then set out to character id 30',
  'end tell',
  'return out',
  '',
].join('\n')

export type Word = 'busy' | 'waiting' | 'idle'

export const emptySnap = (): UsageFeedSnap => ({ seq: 0, main: null, agents: {}, effort: null, title: null, interactive: null, handoff: false, background: false, paused: false, done: false, your_turn: false })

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
    // A new turn (busy) or a question (waiting) ends the handoff, the background flag, paused, done and your turn; idle leaves the
    // five as the Stop step set them
    const handoff = word === 'idle' ? (snap.handoff ?? false) : false
    const background = word === 'idle' ? (snap.background ?? false) : false
    const paused = word === 'idle' ? (snap.paused ?? false) : false
    const done = word === 'idle' ? (snap.done ?? false) : false
    const your_turn = word === 'idle' ? (snap.your_turn ?? false) : false
    const same =
      (snap.handoff ?? false) === handoff && (snap.background ?? false) === background && (snap.paused ?? false) === paused && (snap.done ?? false) === done &&
      (snap.your_turn ?? false) === your_turn
    if (wordOf(snap.main) === word) return same ? null : { ...snap, handoff, background, paused, done, your_turn }
    return { ...snap, main: line, handoff, background, paused, done, your_turn }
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

// The snapshot with paused set, or null when it already holds that value
export const applyPaused = (snap: UsageFeedSnap, paused: boolean): UsageFeedSnap | null => ((snap.paused ?? false) === paused ? null : { ...snap, paused })

// The snapshot with done set, or null when it already holds that value
export const applyDone = (snap: UsageFeedSnap, done: boolean): UsageFeedSnap | null => ((snap.done ?? false) === done ? null : { ...snap, done })

// The snapshot with your turn set, or null when it already holds that value
export const applyTurn = (snap: UsageFeedSnap, your_turn: boolean): UsageFeedSnap | null => ((snap.your_turn ?? false) === your_turn ? null : { ...snap, your_turn })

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

// A block's text that is only `claude go` or `claude "go <task>"`, a `cd` before it allowed
const LOAD_ONLY = /^\s*(?:cd\s[^\n;&|]+(?:&&|\n)\s*)?claude\s+(?:go|"go\s[^"\n]+")\s*$/i
// A reply that hands off to a new session: a line ending in ":" right before a plain or text code block, the prompt to
// start it with, that is WITH_START, or NAMES_SESSION or START_SESSION and not NOT_HANDOFF. A block in another language
// ("Run it with:" before a bash block), or a line that names no new session ("It failed with:"), is not one.
// `over` (a handoff for another folder is over, endElsewhere): a block that holds only the command that loads one (LOAD_ONLY) reminds of
// it, and is not one either.
export const isHandoff = (text: unknown, over = false): boolean => {
  if (typeof text !== 'string') return false
  const re = /^([^\n]*):[ \t]*\n(?:[ \t]*\n)*[ \t]*```(?:text|txt|plaintext)?[ \t]*\n/gim
  for (const m of text.matchAll(re)) {
    const line = m[1] ?? ''
    const read = line.replace(AT_PROMPT, ' ')
    if (over && LOAD_ONLY.test(text.slice(m.index + m[0].length).split(/^[ \t]*```/m, 1)[0] ?? '')) continue
    if (WITH_START(line) || ((NAMES_SESSION.test(read) || START_SESSION.test(read)) && !NOT_HANDOFF(line))) return true
  }
  return false
}

// ---------------------------------------------------------------- a handoff started from the phone

// `/clear`, then the word "then", then `go`, each bare or in backticks; "here", "press Enter", a comma or "and" allowed before
// "then", and "type" or "enter" after it ("type `/clear`, press Enter, then type `go`"). Or "`/clear` and `go`", both in backticks.
// `go` stands alone: a code span that holds more than go (`go <task>`, `claude go`) is not it
const CLEAR_THEN_GO =
  /(?<![\w/])(?:`\/clear`|\/clear)(?:\s+here)?(?:\s*,?\s+(?:and\s+)?press\s+(?:enter|return))?(?:\s*,)?(?:\s+and)?\s+then\s+(?:(?:type|enter)\s+)?(?:`go`|go(?![\w`/-]))|`\/clear`\s+and\s+(?:type\s+)?`go`/i
// "not", a word ending in "n't", "no longer", "cannot", "never"
const NEGATED = /\b(?:not|never|cannot)\b|\b\w+n['\u2019]t\b|\bno\s+longer\b/i

// A reply that says how to load a queued handoff: one sentence, on one line, that holds `/clear`, then, `go` (CLEAR_THEN_GO)
// and none of the negations (NEGATED). Two sentences or two lines are not one. The sentence alone makes no offer: the mark
// (sawQueuedLine) must be set too. Bold marks are left out first: they would hide the end of a sentence ("... wait.** Type ...").
// Only this yes or no is kept.
const saysPlainly = (text: unknown, what: RegExp): boolean => {
  if (typeof text !== 'string') return false
  for (const line of text.replace(/\*\*/g, '').split('\n'))
    for (const sentence of line.split(/(?<=[.!?;])\s+/)) if (what.test(sentence) && !NEGATED.test(sentence)) return true
  return false
}
export const isGoHandoff = (text: unknown): boolean => saysPlainly(text, CLEAR_THEN_GO)

// A reply that says how to load a queued handoff in a new terminal: `claude go` or `claude "go <task>"`, in a sentence that is not
// negated. As above it counts only where a handoff was queued; it makes no offer, since `go` in this terminal may load nothing.
const CLAUDE_GO = /(?<![\w/-])claude\s+(?:go(?![\w/-])|"go\s[^"\n]+")/i
export const isClaudeGoHandoff = (text: unknown): boolean => saysPlainly(text, CLAUDE_GO)

// Whether the output of a Bash call holds, as a whole line (spaces at its ends allowed), the line the user's own hook prints
// when this terminal's process has queued a handoff (HANDOFF_LINE). Only this yes or no is kept, never the output.
export const sawQueuedLine = (output: unknown): boolean => typeof output === 'string' && output.split('\n').some(l => l.trim() === HANDOFF_LINE)

// The line the same hook prints for every handoff it queues, for this terminal or for another folder
const QUEUED_ANY = /^\s*queued \/.*\.md \(\d+ characters\)\s*$/m

// What a classic.PostToolUse event of the main thread says of a queued handoff: 'here' for a Bash call whose stdout holds the
// line of this terminal (sawQueuedLine), 'elsewhere' for one that queued a handoff without that line, null for any other
export const queuedMark = (e: unknown): 'here' | 'elsewhere' | null => {
  if (typeof e !== 'object' || e === null) return null
  const { tool_name, tool_response, agent_id } = e as { tool_name?: unknown; tool_response?: unknown; agent_id?: unknown }
  if (typeof agent_id === 'string' && agent_id !== '') return null
  if (tool_name !== 'Bash' || typeof tool_response !== 'object' || tool_response === null) return null
  const { stdout } = tool_response as { stdout?: unknown }
  if (sawQueuedLine(stdout)) return 'here'
  return typeof stdout === 'string' && QUEUED_ANY.test(stdout) ? 'elsewhere' : null
}

// The mark kept. A Claude process queues one handoff at a time, so the last one queued decides: one for another folder ends the
// mark of this terminal, where `go` would then load nothing
export const noteQueued = (h: Hand, mark: 'here' | 'elsewhere' | null): void => {
  if (mark === null) return
  h.queued = mark === 'here'
  h.elsewhere = mark === 'elsewhere'
  h.fresh = true
  h.over = false
}

// A short message of the user's that asks for a handoff ("prep handoff", "how do i continue in new session?"). One that only
// mentions a handoff ("why does it show handoff?"), or a long one, is none. Only this yes or no is kept, never the message
const HANDOFF_ASKED =
  /^\s*hand[\s-]?off\b|\b(?:prep\w*|write|create|make|do|queue|need|want|give|start|continue|open)\b[^.!?\n]*\b(?:hand[\s-]?off|(?:new|fresh|next|another)\s+(?:claude\s+)?(?:session|terminal))\b/i
const ASKED_MAX = 200
export const asksHandoff = (text: string): boolean => text.length <= ASKED_MAX && HANDOFF_ASKED.test(text)

// The end of a main turn, with a Stop or without: a handoff queued for another folder in an earlier turn is over once a request of
// the user's has come since; a turn another session or a task began keeps it, and so do the turn that queued it and a Notify's
// (`quiet`: the mod's own prompt changes alerts, not the request)
const endElsewhere = (h: Hand, quiet: boolean, stoodDone: boolean): void => {
  if (h.elsewhere && h.turn.own && !h.fresh && !quiet) {
    h.elsewhere = false
    h.over = true
  }
  // Whether he asked for the one queued while his task was unfinished: decided in the turn that queues it, over with his next request
  if (h.fresh || (h.turn.own && !quiet)) h.asked = h.fresh && h.turn.asked && !stoodDone
  h.fresh = false
}

// A handoff id: 16 lowercase hex digits, FNV-1a 64 of the session, the time, a per-process counter and the word handoff, as an
// ask's id is made (askIdOf). Made at a Stop and never reused; kept in memory only.
export const handoffIdOf = (p: { sessionId: string; nowS: number; counter: number }): string =>
  fnv1a64([p.sessionId, String(p.nowS), String(p.counter), 'handoff'].join('\x1f'))

// What the mod keeps of a session's handoffs, in module memory only (never in $.state, never sent or logged but the id, in the
// one body that offers it): id the id held; queued the mark (the hook's line was seen); elsewhere that the last handoff queued is for another folder and no later
// request of the user's has ended it (endElsewhere); fresh that one was queued in the turn that runs; asked that he asked for the last one (asksHandoff) in the turn that queued it, his task unfinished; over that such a request, or a finished reply, ended the one queued and none was queued since; stood a note that a handoff stood
// when a turn began, and whether it was a go-handoff; turn what the main thread's rows said since the last Stop (foreign:
// another agent's or session's message or a task's notice began the turn; own: a row of any other kind; asked: one of his asks for a handoff); counter raised for
// every id made; running whether a runHandoff is in progress
export type Hand = {
  id: string | null
  queued: boolean
  elsewhere: boolean
  fresh: boolean
  asked: boolean
  over: boolean
  stood: { go: boolean } | null
  turn: { foreign: boolean; own: boolean; asked: boolean }
  counter: number
  running: boolean
}
export const emptyHand = (): Hand => ({ id: null, queued: false, elsewhere: false, fresh: false, asked: false, over: false, stood: null, turn: { foreign: false, own: false, asked: false }, counter: 0, running: false })

// A clear or the session's end: everything goes but the counter (an id is never reused) and `running` (a handoff's own clear
// ends the old session while runHandoff still runs)
export const clearHand = (h: Hand): void => {
  h.id = null
  h.queued = false
  h.elsewhere = false
  h.fresh = false
  h.asked = false
  h.over = false
  h.stood = null
  h.turn = { foreign: false, own: false, asked: false }
}

// The origin kinds of a row at the door `prompt` that say another agent, session or task began the turn
export const FOREIGN_KINDS: readonly string[] = ['peer', 'peer-send-message', 'task-notification']

// A row of the main thread at the doors `prompt`, `delivery` and `command`: only the door, the kind, the agent id and, of a row
// of his, whether its text asks for a handoff (asksHandoff) are read. A row of one of FOREIGN_KINDS is foreign at `prompt` and is neither foreign nor his at `delivery` (a second notice or message delivered
// into a turn a first one started); a row of any other kind, at either door, is his. At `command` only a
// slash command he typed that runs a turn is (origin composer, as in noteRow)
const rowText = (e: Row): string => {
  const content = isObj(e.message) ? e.message.content : undefined
  if (typeof content === 'string') return content
  return Array.isArray(content) ? content.map(b => (isObj(b) && b.type === 'text' && typeof b.text === 'string' ? b.text : '')).join('') : ''
}
export const noteHandRow = (h: Hand, e: Row): void => {
  if (typeof e.agentId === 'string' && e.agentId !== '') return
  const kind = isObj(e.origin) ? e.origin.kind : undefined
  if (typeof kind !== 'string') return
  if (e.door === 'command' && kind === 'composer') h.turn.own = true
  if (e.door !== 'prompt' && e.door !== 'delivery') return
  if (FOREIGN_KINDS.includes(kind)) {
    if (e.door === 'prompt') h.turn.foreign = true
  } else {
    h.turn.own = true
    if (asksHandoff(rowText(e))) h.turn.asked = true
  }
}

// A main-thread busy or waiting word, read before it clears the flag (handoff: whether the flag is true now). Every such word
// drops the id. A busy word that finds the flag true notes that a handoff stood, and whether it was a go-handoff; one that finds
// it false (a second word inside the turn) changes that note neither way. A question ends the note.
export const noteHandWord = (h: Hand, word: Word, handoff: boolean): void => {
  if (word === 'idle') return
  if (word === 'busy' && handoff) h.stood = { go: h.id !== null }
  if (word === 'waiting') h.stood = null
  h.id = null
}

// The main thread's Stop: the flag's new value. A go-handoff reply (the mark set, isGoHandoff) sets it and makes a new id; a
// reply only isHandoff accepts, or after a handoff was queued only isClaudeGoHandoff, sets it with no id; any other reply leaves it false unless a handoff stood and the turn was not
// his (foreign noted, own not), when it is put back, with a new id where it was a go-handoff and the mark is still set. The
// note of the turn's rows and the note that a handoff stood end here.
// `stoodDone`: whether the session stood done before the turn. What a done session (doneAtStop) hands on is a new task: no handoff,
// now or at a later reminder; only one that carries an unfinished task on is. Not so for one he asked for (asked): that reply's
// "done" is about the handoff. Nor does a Notify's reply (`quiet`) end one that stands.
export const handAtStop = (h: Hand, text: unknown, sessionId: string, nowS: number, quiet = false, stoodDone = false): boolean => {
  const go = h.queued && isGoHandoff(text)
  const notHis = turnNotHis(h)
  const stood = h.stood
  const done = doneAtStop(stoodDone, !notHis && !quiet, finishedOf(text))
  endElsewhere(h, quiet, stoodDone)
  h.turn = { foreign: false, own: false, asked: false }
  h.stood = null
  h.id = null
  if (done && !h.asked && !(quiet && stood !== null)) {
    if (h.queued || h.elsewhere) h.over = true
    h.queued = h.elsewhere = false
    return false
  }
  const newId = (): string => handoffIdOf({ sessionId, nowS, counter: (h.counter += 1) })
  if (go) {
    h.id = newId()
    return true
  }
  if (isHandoff(text, h.over) || ((h.queued || h.elsewhere) && isClaudeGoHandoff(text))) return true
  if (stood !== null && (notHis || quiet)) {
    if (stood.go && h.queued) h.id = newId()
    return true
  }
  return false
}

// Whether the running main turn is not his: a message from another agent or session or a task's notice began it, and no row of
// his came in it. Read before handAtStop or endHandTurn empties the note.
export const turnNotHis = (h: Hand): boolean => h.turn.foreign && !h.turn.own

// A main turn that ended with no Stop (an Esc, an abort): the note that a handoff stood is kept only for a turn that is not his,
// as at a Stop, so a turn of his that he interrupts ends the handoff for good; the note of the turn's rows ends here
export const endHandTurn = (h: Hand, quiet = false): void => {
  if (!turnNotHis(h) && !quiet) h.stood = null
  endElsewhere(h, quiet, false)
  h.turn = { foreign: false, own: false, asked: false }
}

// Whether the id held may be offered: an id is held; the snapshot's flag is true; the main thread is idle; no background work;
// no ask is open; the session is interactive, its surface terminal, Claude Code at least CC_MIN_HANDOFF_VERSION; and a wait loop
// can run for it (its tty is Terminal's)
export type OfferIn = { id: string | null; snap: UsageFeedSnap; asksOpen: boolean; interactive: boolean; surface: string | null; version: unknown; tty: boolean }
export const handoffOffer = (p: OfferIn): boolean =>
  p.id !== null &&
  p.snap.handoff === true &&
  wordOf(p.snap.main) === 'idle' &&
  p.snap.background !== true &&
  !p.asksOpen &&
  p.interactive &&
  p.surface === 'terminal' &&
  versionAtLeast(p.version, CC_MIN_HANDOFF_VERSION) &&
  p.tty


// ---------------------------------------------------------------- paused

// What the mod keeps to tell a session that stopped before its request was done, in module memory only: stood a note that paused
// stood when a turn began (the busy or waiting word that clears the snapshot's flag sets it, the turn's end takes it); stopSeen
// whether the running main turn has had its Stop or StopFailure; notify whether that turn is the mod's own Notify ON or OFF prompt
// doneStood and turnStood are stood's twins for done and your turn.
export type Pause = { stood: boolean; doneStood: boolean; turnStood: boolean; stopSeen: boolean; notify: boolean }
export const emptyPause = (): Pause => ({ stood: false, doneStood: false, turnStood: false, stopSeen: false, notify: false })

// A clear or the session's end
export const clearPause = (p: Pause): void => {
  p.stood = false
  p.doneStood = false
  p.turnStood = false
  p.stopSeen = false
  p.notify = false
}

// A turn.start of the main thread: no Stop seen yet. The turn is a Notify's only when its whole text is one of the two constants: a
// turn that joins one to a prompt of his is his. A subagent's turn touches nothing.
export const notePauseTurn = (p: Pause, e: { agentId?: unknown; text?: unknown }): void => {
  if (typeof e.agentId === 'string' && e.agentId !== '') return
  p.stopSeen = false
  p.notify = typeof e.text === 'string' && (e.text.trim() === QUIET_TEXT || e.text.trim() === NOTIFY_TEXT)
}

// The main thread's busy or waiting word, read before it clears the flags (paused, done, turn: whether each is true now)
export const notePauseWord = (p: Pause, word: Word, paused: boolean, done = false, turn = false): void => {
  if (word !== 'idle' && paused) p.stood = true
  if (word !== 'idle' && done) p.doneStood = true
  if (word !== 'idle' && turn) p.turnStood = true
}

// Whether the last task table of a reply (the shape tasksOf takes) has a row still open: its State starts with "next" or holds
// "in progress", Markdown marks aside. Every row is read, with no limit on their number. Null when the text holds no such table.
// Only this yes, no or none is kept, never a word of the reply.
export const openRowsOf = (text: unknown): boolean | null => lastStates(text)?.some(s => /^[\s*_`]*next\b|in progress/i.test(s)) ?? null

// The State cells of the last task table of a text, null when it holds none
const lastStates = (text: unknown): string[] | null => {
  if (typeof text !== 'string') return null
  const lines = text.split('\n').map(l => l.trim())
  let states: string[] | null = null
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!TASKS_HEADER.test(lines[i]!) || !TASKS_SEPARATOR.test(lines[i + 1]!)) continue
    const rows: string[] = []
    for (let j = i + 2; j < lines.length && lines[j]!.startsWith('|'); j++) rows.push(lines[j]!)
    // A "|" inside a cell is written "\|"; the State is the third cell
    if (rows.length > 0) states = rows.map(r => r.split(/(?<!\\)\|/)[3] ?? '')
  }
  return states
}

// Paused at the main thread's Stop. prev: whether it stood before the turn; own: whether the turn is his; open: openRowsOf the
// reply; stopStands: a stop from the phone stands; finished: finishedOf the reply. A table decides; with none, a reply that says the
// request is finished ends it whoever began the turn, and so does a turn of his; any other keeps it.
export const pausedAtStop = (prev: boolean, own: boolean, open: boolean | null, stopStands: boolean, finished: boolean | null = null): boolean =>
  stopStands || (open ?? (finished === true || own ? false : prev))

// Paused at the end of a main turn that had no Stop: yes (an Esc, a stop from the phone), but for an API error or a refusal, where
// only a phone stop that stands keeps it
export const pausedAtNoStop = (reason: unknown, stopStands: boolean): boolean => stopStands || (reason !== 'error' && reason !== 'refusal')

// ---------------------------------------------------------------- done

// "Outcome: done", "1. **Outcome:** done.", "**1. Outcome: done.**": the words after a line's leading Outcome, Markdown marks aside
const OUTCOME = /^[\s#>*_-]*(?:\d+\.\s*)?outcome\s*:\s*(.*)$/i
// "Progress: 8/8 tasks (100%)", or a percentage first: "100% (8/8 tasks)"
const PROGRESS = /(?:\bprogress:\s*|\b\d+%\s*\()(\d+)\s*\/\s*(\d+)\s+tasks?\b/i

// A text without its fenced code
const unfenced = (text: string): string => text.replace(/```[\s\S]*?(?:```|$)/g, '')

// Whether a reply says its request is finished: true by a mark that says so (an Outcome that begins "done", a last Progress line
// with every task done, or a last task table whose every State begins "done" or "dropped"), false when any mark says something is
// open (an Outcome that begins "partly" or "not", or "done" with an "in part" in its sentence; a Progress short of its total; a row
// in any other State, "next" or "blocked" alike), null with no mark. An "except" or "but" beside "done" is open only when no
// Progress and no table counts the tasks: with every task closed, what is left out is not this session's. Fenced code is not read.
// Only this yes, no or none is kept, never a word of the reply.
export const finishedOf = (text: unknown): boolean | null => {
  if (typeof text !== 'string') return null
  const plain = unfenced(text)
  const states = lastStates(plain)
  const said: boolean[] = states === null ? [] : [states.every(s => /^[\s*_`]*(?:done|dropped)\b/i.test(s) && !/in progress/i.test(s))]
  let progress: boolean | null = null
  let except = false
  for (const line of plain.replace(/\*\*|__/g, '').split('\n')) {
    const o = OUTCOME.exec(line)?.[1] ?? ''
    if (/^(?:all\s+|both\s+)?done\b/i.test(o)) {
      const sentence = o.split(/[.!?]\s/)[0] ?? ''
      said.push(!/\b(?:in part|partly|partially)\b/i.test(sentence))
      if (/\b(?:except|but|apart from|other than)\b/i.test(sentence)) except = true
    } else if (/^(?:part|not\b)/i.test(o)) said.push(false)
    const p = PROGRESS.exec(line)
    if (p !== null && Number(p[2]) > 0) progress = Number(p[1]) === Number(p[2])
  }
  if (progress !== null) said.push(progress)
  if (except && states === null && progress === null) said.push(false)
  return said.length === 0 ? null : said.every(Boolean)
}

// Done at the main thread's Stop. prev: whether it stood before the turn; own: whether the turn is his; finished: finishedOf the
// reply. A mark decides; with none, a turn of his ends it and any other keeps it.
export const doneAtStop = (prev: boolean, own: boolean, finished: boolean | null): boolean => finished ?? (own ? false : prev)

// ---------------------------------------------------------------- your turn

// What a State cell says when its task waits for the user to do something: "waits on you", "waiting for your print", "needs you",
// "blocked on your run", "your go needed", "on your word", "not without your go", "your step", "(your part", "(you)",
// "until you decide", "after you run it", "after your restart"
const YOUR_TURN = new RegExp(
  [
    '\\bwait(?:s|ing)?\\s+(?:on|for)\\s+your?\\b',
    '\\bwaiting:\\s+your?\\b',
    '\\bawait(?:s|ing)\\s+your?\\b',
    '\\bneeds?\\s+your?\\b',
    '\\bblocked\\s+(?:on|by)\\s+your?\\b',
    '\\byour\\s+(?:go|word|ok|answer|choice|approval)\\s+(?:is\\s+)?needed\\b',
    '(?:(?<!(?:ing|ed)\\s+)\\bon|\\bwithout)\\s+your\\s+["“`]?(?:word|go)\\b',
    '\\byour\\s+(?:step|turn)\\b',
    '\\(your\\s+part\\b',
    '\\((?:you|yours)\\s*[),;:]',
    '\\buntil\\s+your?\\b',
  ].join('|'),
  'i',
)
// Read only in a row that is not in progress: "next, after you run it", "next, to be sent on your go". In one in progress they say what
// was done: "after your ruling", "merging on your go"
const YOUR_TURN_NEXT = /\bafter\s+your?\b|\bon\s+your\s+["“`]?(?:word|go)\b/i
// "paused at your word", "stopped on your word": the user halted it, so it is paused; "does not need you", "no longer waits on you":
// it waits for nothing
const NOT_WAITING = /\b(?:paused|stopped)\s+(?:at|on|by)\s+your\b|(?:\b(?:not|no longer|never)|n['’]t)\s+(?:need|wait|blocked)\w*\s+(?:(?:on|for|by)\s+)?your?\b/i

// Whether a reply's last task table says its current task waits for the user: the rows in progress, or with none the first row still
// open (not "done" or "dropped"). A later row that waits is not read: the session has work of its own before it. Null when the text
// holds no such table outside fenced code. Only this yes, no or none is kept, never a word of the reply.
export const yourTurnOf = (text: unknown): boolean | null => {
  const states = typeof text === 'string' ? lastStates(unfenced(text)) : null
  if (states === null) return null
  const open = states.filter(s => !/^[\s*_`]*(?:done|dropped)\b/i.test(s))
  const running = open.filter(s => /in progress/i.test(s))
  return (running.length > 0 ? running : open.slice(0, 1)).some(s => (YOUR_TURN.test(s) || (running.length === 0 && YOUR_TURN_NEXT.test(s))) && !NOT_WAITING.test(s))
}

// Your turn at the main thread's Stop, with pausedAtStop's arguments; waits: yourTurnOf the reply. While a stop from the phone
// stands the session is paused, not this. A table decides; with none, a finished reply or a turn of the user's ends it, any other keeps it.
export const turnAtStop = (prev: boolean, own: boolean, waits: boolean | null, stopStands: boolean, finished: boolean | null = null): boolean =>
  !stopStands && (waits ?? (finished === true || own ? false : prev))

// ---------------------------------------------------------------- commands from the phone

// The five words a command can be, in the order a list of them is shown. Only a word and an id travel from the phone; what
// the mod then submits or runs is one of the constants below, never text from the app, the network or a reply.
export const COMMAND_WORDS = ['stop', 'continue', 'quiet', 'notify', 'remote'] as const
export type CommandWord = (typeof COMMAND_WORDS)[number]
export const isCommandWord = (v: unknown): v is CommandWord => typeof v === 'string' && (COMMAND_WORDS as readonly string[]).includes(v)

// The oldest Claude Code the commands were measured on; a stop submits STOP_TEXT once a span of STOP_WAIT_MS after its abort
// passes with no main turn started and none held, waiting at most STOP_WAIT_ROUNDS such spans; its guard stays up at most twice
// STOP_WAIT_ROUNDS spans from when it goes up
export const CC_MIN_COMMAND_VERSION = '2.1.341'
export const STOP_WAIT_MS = 2000
export const STOP_WAIT_ROUNDS = 5

// The prompts the mod submits as the user's (asUser), each a constant.
export const STOP_TEXT =
  'Stop. Your last turn was interrupted, and a command it was running may still be running in the background. Stop any background command you started in that turn, then wait until I say continue. Do not start anything else.'
export const CONTINUE_TEXT = 'continue'
export const QUIET_TEXT = "Don't send me push notifications from now on, until I say you may again. Keep working as before."
export const NOTIFY_TEXT = 'You may send me push notifications again when something needs me.'
// The words that are a prompt (submitted with asUser), and the text of each. stop is its own act; remote runs a slash
// command, by this name
export const PROMPT_TEXTS = {
  continue: CONTINUE_TEXT,
  quiet: QUIET_TEXT,
  notify: NOTIFY_TEXT,
} as const
export type PromptWord = keyof typeof PROMPT_TEXTS
export const isPromptWord = (w: unknown): w is PromptWord => typeof w === 'string' && Object.prototype.hasOwnProperty.call(PROMPT_TEXTS, w)
export const COMMAND_RUNS = { remote: 'remote-control' } as const
export type RunWord = keyof typeof COMMAND_RUNS
export const isRunWord = (w: unknown): w is RunWord => typeof w === 'string' && Object.prototype.hasOwnProperty.call(COMMAND_RUNS, w)

// The hold: a stop holds the session until continue or the user's own typing at the Mac
export type Hold = 'none' | 'stopped'
// The act that has not settled: its word and its number (acts are numbered, so that an act that settles after a stop took the
// slot leaves the stop's pending alone)
export type Pending = { word: CommandWord; n: number }
// A stop's guard, from before its abort until STOP_TEXT's turn starts: how a main turn that starts meanwhile is aborted, how
// many it has aborted, and whether its time limit has run out (it then aborts nothing more, but stays the act's own until a
// prompt of his own or the session's end takes it down)
export type Guard = { abort: (turnId: string) => void; n: number; expired: boolean }

// What the mod keeps of a session's commands, in module memory only (never in $.state; only the three keys of the update
// and a refused word's debug line carry any of it): cid the id offered now, or none; cdone the last id the mod acted on; hold; remote the mark that
// Remote Control was turned on; pending; acts and counter raised for every act and every id made (an id is never reused);
// turn the main turn's id, from its turn.start to its turn.complete; guard a stop's guard; stopStands whether a stop from the phone
// stands: until continue, a prompt of his own of any kind (PROMPT_KINDS; the hold is kept through one by Remote Control) or a clear
export type Cmd = {
  cid: string | null
  cdone: string | null
  hold: Hold
  remote: boolean
  pending: Pending | null
  acts: number
  counter: number
  turn: string | null
  guard: Guard | null
  stopStands: boolean
}
export const emptyCmd = (): Cmd => ({ cid: null, cdone: null, hold: 'none', remote: false, pending: null, acts: 0, counter: 0, turn: null, guard: null, stopStands: false })

// A clear: the id and the one acted on go and the hold ends; the remote mark (the session's own), the slot (left to its act), and
// the turn go on
export const clearCmd = (c: Cmd): void => {
  c.cid = null
  c.cdone = null
  c.hold = 'none'
  c.stopStands = false
}

// The session's end: everything goes but the counters
export const endCmd = (c: Cmd): void => {
  clearCmd(c)
  c.remote = false
  c.pending = null
  c.turn = null
  c.guard = null
}

// A command id: 16 lowercase hex digits, FNV-1a 64 of the session, the time, a per-process counter and the word command, as a
// handoff's id is made. Kept in memory only, but for a refused word's debug line (runCommand).
export const commandIdOf = (p: { sessionId: string; nowS: number; counter: number }): string =>
  fnv1a64([p.sessionId, String(p.nowS), String(p.counter), 'command'].join('\x1f'))

// Whether an id may be offered: the session is interactive, its surface terminal, Claude Code at least CC_MIN_COMMAND_VERSION,
// no ask is open (the main thread's or a subagent's), and a wait loop can run for it (its tty is Terminal's)
export type CmdOfferIn = { asksOpen: boolean; interactive: boolean; surface: string | null; version: unknown; tty: boolean }
export const commandOffered = (p: CmdOfferIn): boolean =>
  !p.asksOpen && p.interactive && p.surface === 'terminal' && versionAtLeast(p.version, CC_MIN_COMMAND_VERSION) && p.tty

// What the table reads, all from the mod's own memory: the main turn runs (the turn's id is held); background work is listed
// (the snapshot's flag); the main thread has an ask open; the hold; the remote mark; the word that pends, if any. "The main
// thread is idle" is the turn not running.
export type CmdState = { turnRuns: boolean; background: boolean; ask: boolean; hold: Hold; remote: boolean; pending: CommandWord | null }

// Whether a word that arrives with the current id acts: act or refuse, nothing else; reads and never writes
export const commandAction = (word: unknown, s: CmdState): 'act' | 'refuse' => {
  const free = !s.ask && s.pending === null
  const idle = !s.turnRuns
  const ok = (b: boolean): 'act' | 'refuse' => (b ? 'act' : 'refuse')
  switch (word) {
    case 'quiet':
      return ok(free && s.hold === 'none')
    case 'stop':
      return ok(!s.ask && (s.turnRuns || s.background) && s.pending !== 'stop')
    case 'continue':
      return ok(free && idle)
    case 'notify':
      return ok(free)
    case 'remote':
      return ok(free && !s.remote && s.hold === 'none')
    default:
      return 'refuse'
  }
}

// The hold after a word is accepted: stop holds, continue ends it, any other word leaves it
export const holdAfter = (word: CommandWord, hold: Hold): Hold => (word === 'stop' ? 'stopped' : word === 'continue' ? 'none' : hold)

// Whether a stop stands after a word is accepted, by the same rule
export const stopStandsAfter = (word: CommandWord, v: boolean): boolean => (word === 'stop' ? true : word === 'continue' ? false : v)

// The flags of the update: 1 paused (no word sets it now, kept so the bits do not move), 2 a command pends, 4 the remote mark, 8 stopped (1 and 8 never both); 0 is not sent
export const cflagsOf = (c: Cmd): number => (c.pending !== null ? 2 : 0) | (c.remote ? 4 : 0) | (c.hold === 'stopped' ? 8 : 0)

// The prompt a word submits: its constant, as the user's, entering the running turn (wait false) while the main turn runs
export const promptArgs = (word: PromptWord, turnRuns: boolean): { text: string; asUser: true; wait?: false } => ({
  text: PROMPT_TEXTS[word],
  asUser: true,
  ...(turnRuns ? { wait: false as const } : {}),
})

// A prompt.submit of the main thread, read for the hold: only the agent id and the origin's kind. The user's own typing at the
// Mac (composer) ends a hold; every other kind keeps it (a message from another session, a background task's notice, a host's
// turn, a kind not seen yet), and so does a row with an agent id. A prompt of his own of any kind (PROMPT_KINDS: typed at the Mac,
// sent by Remote Control or another client) takes a stop's guard down, so that his turn is not aborted, and
// ends stopStands. True when the hold ended.
export const noteCmdPrompt = (c: Cmd, e: { agentId?: unknown; origin?: unknown }): boolean => {
  if (typeof e.agentId === 'string' && e.agentId !== '') return false
  const kind = isObj(e.origin) ? e.origin.kind : undefined
  if (typeof kind === 'string' && PROMPT_KINDS.includes(kind)) {
    c.guard = null
    c.stopStands = false
  }
  if (kind !== 'composer' || c.hold === 'none') return false
  c.hold = 'none'
  return true
}

// Whether a prompt.submit is a prompt of his own on the main thread
export const ownPrompt = (e: { agentId?: unknown; origin?: unknown }): boolean => {
  if (typeof e.agentId === 'string' && e.agentId !== '') return false
  const kind = isObj(e.origin) ? e.origin.kind : undefined
  return typeof kind === 'string' && PROMPT_KINDS.includes(kind)
}

// What a prompt of the main thread may end before it is known to enter: read before noteCmdPrompt, put back by undoPrompt when the
// prompt did not enter (prompt.submit answered drop), unless a word from the phone acted meanwhile. The guard is not put back.
// True when the hold came back.
export type PromptMark = { hold: Hold; stopStands: boolean; notify: boolean; acts: number }
export const markPrompt = (c: Cmd, p: Pause): PromptMark => ({ hold: c.hold, stopStands: c.stopStands, notify: p.notify, acts: c.acts })
export const undoPrompt = (c: Cmd, p: Pause, m: PromptMark): boolean => {
  p.notify = p.notify || (m.notify && c.turn !== null)
  if (c.acts !== m.acts) return false
  const held = c.hold !== m.hold
  c.hold = m.hold
  c.stopStands = m.stopStands
  return held
}

// A turn.start: the main turn's id is held and the id offered is replaced (once per main turn, never per tool call). While a stop's
// guard is up, a main turn whose text holds STOP_TEXT ends the guard, and any other is counted and aborted (the turn of a prompt
// that pended, a background command's notice, a message from another session). A subagent's turn touches nothing.
export const noteTurnStart = (c: Cmd, e: { agentId?: unknown; turnId?: unknown; text?: unknown }): void => {
  if (typeof e.agentId === 'string' && e.agentId !== '') return
  if (typeof e.turnId === 'string' && e.turnId !== '') c.turn = e.turnId
  c.cid = null
  const g = c.guard
  if (g === null || g.expired || typeof e.turnId !== 'string' || e.turnId === '') return
  if (typeof e.text === 'string' && e.text.includes(STOP_TEXT)) {
    c.guard = null
    return
  }
  g.n += 1
  g.abort(e.turnId)
}

// A turn.complete: the turn's id is let go (a complete that names another turn than the one held leaves it), and the id
// offered is replaced. A subagent's turn touches nothing.
export const noteTurnComplete = (c: Cmd, e: { agentId?: unknown; turnId?: unknown }): void => {
  if (typeof e.agentId === 'string' && e.agentId !== '') return
  if (typeof e.turnId !== 'string' || c.turn === e.turnId) c.turn = null
  c.cid = null
}

// The main thread's waiting word replaces the id offered; every busy word, and every subagent's word, leaves it
export const noteCmdWord = (c: Cmd, word: Word, agentId: string | undefined): void => {
  if (agentId === undefined && word === 'waiting') c.cid = null
}

// The slash command a command.run hook sees: Remote Control turned on, by whoever typed it
export const isRemoteRun = (command: unknown): boolean => command === 'remote-control'

// The agents a message carries: no busy one older than two hours, and at most 64, the latest epochs first. Past 64 the
// waiting ones are kept first, so that one waiting is never left out while a busy or idle one is sent (rule 1 of stepOf
// and the app read only what is sent); the order stays the latest epochs first
export const agentsToSend = (agents: Record<string, string>, nowS: number): Record<string, string> => {
  const live = Object.entries(agents).filter(([, line]) => !(wordOf(line) === 'busy' && nowS - epochOf(line) > AGENT_BUSY_MAX_AGE_S))
  live.sort((a, b) => epochOf(b[1]) - epochOf(a[1]) || (a[0] < b[0] ? -1 : 1))
  if (live.length <= AGENTS_MAX) return Object.fromEntries(live)
  const waits = (e: [string, string]): boolean => wordOf(e[1]) === 'waiting'
  const kept = new Set([...live.filter(waits), ...live.filter(e => !waits(e))].slice(0, AGENTS_MAX).map(e => e[0]))
  return Object.fromEntries(live.filter(e => kept.has(e[0])))
}

// The bundle IDs to feed: the release ID, then the valid ones of the option (comma-separated, four at most); each 1 to 64 letters, digits, dashes and dots, a dot only between two other
// characters, so that no ID is `.` or `..` or ends in a dot (it names a folder in the socket's path)
export const candidateIds = (extra: unknown): string[] => {
  const ids = [RELEASE_BUNDLE_ID]
  if (typeof extra !== 'string') return ids
  let n = 0
  for (const part of extra.split(',')) {
    const id = part.trim()
    if (id.length > 64 || !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/.test(id) || ids.includes(id)) continue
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
  // when the mod first saw each limit figure (nextReadings); none given, no figure has a time
  readings?: Readings
  title: string | null
  effort: string | null
}

const LIMIT_KINDS = ['five_hour', 'seven_day'] as const
type LimitKind = (typeof LIMIT_KINDS)[number]
const isLimitKind = (kind: string): kind is LimitKind => kind === 'five_hour' || kind === 'seven_day'

// When a window resets, in epoch seconds; null when Claude Code gave no time, or one that does not parse
const resetOf = (resetsAt: string | undefined): number | null => {
  const at = resetsAt === undefined ? Number.NaN : Date.parse(resetsAt)
  return Number.isFinite(at) ? Math.floor(at / 1000) : null
}

const finiteOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v))

// The readings a snapshot holds; undefined when it holds none (saved by 1.11.0 or earlier, or not yet written) or holds
// something that is not readings, so that a damaged snapshot costs the figures their times, never an update
export const readingsOf = (value: unknown): Readings | undefined => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const out: Readings = {}
  for (const [kind, r] of Object.entries(value)) {
    if (!isLimitKind(kind) || r === undefined) continue
    if (typeof r !== 'object' || r === null) return undefined
    const { used, resets_at, at }: { used?: unknown; resets_at?: unknown; at?: unknown } = r
    if (typeof used !== 'number' || !Number.isFinite(used) || !finiteOrNull(resets_at) || !finiteOrNull(at)) return undefined
    out[kind] = { used, resets_at, at }
  }
  return out
}

// Each window's figure with the time the mod first saw it. Claude Code gives a figure no time of its own, so the mod
// dates it: a figure (usage and reset) it holds keeps its time; another figure, or the first of a window it holds none
// of, was first seen now. held undefined is a snapshot with no readings yet: a figure already there may be of any age,
// so it gets no time (null), never now, and has none until it changes. A window that is not listed keeps its reading,
// so the same figure back again keeps its time.
export const nextReadings = (held: Readings | undefined, rateLimits: UsageIn['rateLimits'], nowS: number): Readings => {
  const next: Readings = { ...held }
  for (const l of rateLimits) {
    if (!isLimitKind(l.kind) || !Number.isFinite(l.percentUsed)) continue
    const resets_at = resetOf(l.resetsAt)
    const was = next[l.kind]
    if (was !== undefined && was.used === l.percentUsed && was.resets_at === resets_at) continue
    next[l.kind] = { used: l.percentUsed, resets_at, at: held === undefined ? null : nowS }
  }
  return next
}

// Whether two sets of readings hold the same figures and times
export const sameReadings = (a: Readings, b: Readings): boolean =>
  LIMIT_KINDS.every(k => {
    const x = a[k]
    const y = b[k]
    return x === y || (x !== undefined && y !== undefined && x.used === y.used && x.resets_at === y.resets_at && x.at === y.at)
  })

// the v1 record, in the fields the app reads
export const buildRecord = (r: RecordIn) => {
  const limits: Record<string, { used_percentage: number; resets_at: number | null; read_at?: number }> = {}
  for (const l of r.usage.rateLimits) {
    if (!isLimitKind(l.kind)) continue
    const resets_at = resetOf(l.resetsAt)
    // read_at: when the mod first saw this figure, sent only when it can tell and only for the figure it dated
    const read = r.readings?.[l.kind]
    const read_at = read !== undefined && read.used === l.percentUsed && read.resets_at === resets_at ? read.at : null
    limits[l.kind] = { used_percentage: l.percentUsed, resets_at, ...(read_at !== null ? { read_at } : {}) }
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
// only when known.
// extra.focus: whether the session's Terminal tab is the one in front, right after surface, sent only when known.
// extra.asks: state.ask, the main thread's ask or null in every update, and state.agent_asks, only when
// a subagent has one.
// reply_max: the longest reply this mod reads (REPLY_MAX_BYTES), in every update. extra.step and extra.prompt: the session's
// current step and the prompt's progress (progressOf), given by the caller only for an app whose reply said "steps", and last
// in state, so that the keys before them keep their bytes. extra.hid: the id of the handoff on offer, given only for an app whose
// reply said "hand", after the keys above. extra.cid, extra.cdone and extra.cflags: the command id on offer, the last one acted on and the
// flags (cflagsOf, sent only while not 0), given only for an app whose reply said "cmds", after the keys above.
// extra.tasks: the session's task table, {text, at} (tasksOf), given only for an app whose reply said "tasks", last in state.
// extra.tasksOn: whether /usage-feed-tasks is on in this session (snap.tasksPrompt), given only for an app whose reply said
// "tasks", while the command is served and the conversation has had no table (snap.tasksHad), right before tasks; sent as
// state.tasks_on, so that the app can tell "off" from "on with no table yet".
export const buildUpdate = (
  snap: UsageFeedSnap,
  interactive: boolean,
  record: ReturnType<typeof buildRecord>,
  nowS: number,
  readsTabs = false,
  tabs: Tabs | null = null,
  updateResult: UpdateResult | null = null,
  extra: { asks?: SentAsks; surface?: Surface | null; focus?: Focus | null; step?: Step | null; prompt?: PromptOut | null; hid?: string | null; cid?: string | null; cdone?: string | null; cflags?: number; tasksOn?: boolean; tasks?: TasksOut | null } = {},
) => ({
  v: WIRE_VERSION,
  kind: 'update' as const,
  seq: snap.seq,
  mod: MOD_VERSION,
  reply_max: REPLY_MAX_BYTES,
  ...(readsTabs ? { reads_tabs: true as const } : {}),
  can_update: true as const,
  interactive,
  ...(extra.surface != null ? { surface: extra.surface } : {}),
  ...(extra.focus != null ? { focus: extra.focus } : {}),
  record,
  state: {
    main: snap.main,
    agents: agentsToSend(snap.agents, nowS),
    ask: extra.asks?.main ?? null,
    ...(extra.asks !== undefined && Object.keys(extra.asks.agents).length > 0 ? { agent_asks: extra.asks.agents } : {}),
    ...(snap.handoff === true ? { handoff: true as const } : {}),
    ...(snap.background === true ? { background: true as const } : {}),
    ...(snap.paused === true ? { paused: true as const } : {}),
    ...(snap.done === true ? { done: true as const } : {}),
    ...(snap.your_turn === true ? { your_turn: true as const } : {}),
    ...(extra.step != null ? { step: extra.step } : {}),
    ...(extra.prompt != null ? { prompt: extra.prompt } : {}),
    ...(extra.hid != null ? { hid: extra.hid } : {}),
    ...(extra.cid != null ? { cid: extra.cid } : {}),
    ...(extra.cdone != null ? { cdone: extra.cdone } : {}),
    ...(extra.cflags != null && extra.cflags !== 0 ? { cflags: extra.cflags } : {}),
    ...(extra.tasksOn != null ? { tasks_on: extra.tasksOn } : {}),
    ...(extra.tasks != null ? { tasks: extra.tasks } : {}),
  },
  ...(tabs !== null ? { tabs } : {}),
  ...(updateResult !== null ? { update_result: updateResult } : {}),
})

export type Update = ReturnType<typeof buildUpdate>

// What one app takes: how many UTF-16 units of a question and how many bytes of body. An app says it takes full text
// with "asks":2 in its 200 reply (parseReply); until it does, and after any reply without it, it gets the legacy wire.
// ids: the main thread's answerable question carries its id; an app says so with "asks":3
// permits: the main thread's answerable permission carries its text, folder and id; an app says so with "asks":4
export type AskWire = { questionMax: number; bodyMax: number; ids?: boolean; permits?: boolean }
export const WIRE_LEGACY: AskWire = { questionMax: ASK_QUESTION_LEGACY_MAX, bodyMax: BODY_MAX_BYTES_LEGACY }
export const WIRE_FULL: AskWire = { questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL }
export const WIRE_ANSWERS: AskWire = { questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL, ids: true }
export const WIRE_PERMITS: AskWire = { questionMax: ASK_QUESTION_MAX, bodyMax: BODY_MAX_BYTES_FULL, ids: true, permits: true }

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

// A permission with nothing but its tool's name: a permit's text, folder and id leave together, never one alone
const bare = (a: Ask & { kind: 'permission' }): Ask => ({ kind: 'permission', tool: a.tool })
const isPermit = (a: Ask | null | undefined): a is Ask & { kind: 'permission' } =>
  a?.kind === 'permission' && (a.text !== undefined || a.cwd !== undefined || a.id !== undefined)

// The update with the main thread's permission stripped to its tool's name; the same object when it carries no more
const withoutPermit = (u: Update): Update => (isPermit(u.state.ask) ? { ...u, state: { ...u.state, ask: bare(u.state.ask) } } : u)

// The text to post, cut to the wire's question length. Past its body limit, in this order: without the task table; without tabs (counted by the
// caller); the subagents' questions cut to 300 units; without the subagents' asks; the main thread's questions cut to one
// length, the longest that fits (found by halving), none shorter than a cut ending in "…"; last, the main thread's question
// sent with no questions. A permission's tool name stays; a permit's text is never cut: an app that has not said it takes
// permits gets the tool's name only, and where the body is still over the limit without the subagents' asks, the text, the
// folder and the id are dropped together.
export const updateText = (u1: Update, wire: AskWire = WIRE_LEGACY): { text: string; droppedTabs: boolean } => {
  const fits = (t: string): boolean => utf8(t).length <= wire.bodyMax
  // An app that has not said it serves answers never sees an id (only the main thread's ask can carry one)
  const uq = wire.ids !== true && u1.state.ask?.kind === 'question' && u1.state.ask.id !== undefined ? withoutAskId(u1) : u1
  // An app that has not said it takes permits never sees a permit's text, folder or id
  const u0 = wire.permits !== true ? withoutPermit(uq) : uq
  const u = cutAsks(u0, wire.questionMax)
  const text = JSON.stringify(u)
  if (fits(text)) return { text, droppedTabs: false }
  // The task table is the largest optional key: it goes first, before the tabs
  const { tasks: _k, ...stateNoTasks } = u.state
  const uk = (u.state.tasks === undefined ? u : { ...u, state: stateNoTasks }) as Update
  if (uk !== u && fits(JSON.stringify(uk))) return { text: JSON.stringify(uk), droppedTabs: false }
  const { tabs: _t, ...rest } = uk
  const droppedTabs = uk.tabs !== undefined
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
  const ask: Ask | null = state.ask?.kind === 'question' ? { kind: 'question', questions: [] } : isPermit(state.ask) ? bare(state.ask) : state.ask
  return { text: JSON.stringify({ ...noAgentAsks, state: { ...state, ask } }), droppedTabs }
}

export const buildEnd = (seq: number, sessionId: string) => ({ v: WIRE_VERSION, kind: 'end' as const, seq, mod: MOD_VERSION, session_id: sessionId })

// The session's snapshot after /clear or a resume: the same process under a new id, main idle, no agents, no name
// The snapshot with the task-table prompt on or off (/usage-feed-tasks); null when it is so already
export const applyTasksPrompt = (snap: UsageFeedSnap, on: boolean): UsageFeedSnap | null => ((snap.tasksPrompt ?? false) === on ? null : { ...snap, tasksPrompt: on })

// The install option tasksDefault: on for "on" or "true" (any case, spaces around ignored) or a true value; off for
// anything else, an empty or missing option included
export const tasksDefaultOn = (option: unknown): boolean => {
  if (option === true) return true
  const o = typeof option === 'string' ? option.trim().toLowerCase() : ''
  return o === 'on' || o === 'true'
}
// The snapshot at a session's start with tasksDefault on: the task-table prompt on where the session has never set it
// (tasksPrompt absent); null where /usage-feed-tasks on or off has set it, so a session where off was typed stays off
export const applyTasksDefault = (snap: UsageFeedSnap): UsageFeedSnap | null => (snap.tasksPrompt === undefined ? applyTasksPrompt(snap, true) : null)
// Whether a session is a scripted run, which tasksDefault leaves off: not interactive, and started through an SDK entry
// point (CLAUDE_CODE_ENTRYPOINT 'sdk-cli' for claude -p, measured on Claude Code 2.1.335; any other 'sdk' one). A desktop
// session is not interactive either at session.start, but its entry point is 'claude-desktop', so it is not one.
export const scriptedRun = (isInteractive: unknown, entrypoint: unknown): boolean =>
  isInteractive !== true && typeof entrypoint === 'string' && entrypoint.startsWith('sdk')

// What /usage-feed-tasks does with its argument: 'on', 'off', or null for anything else (a usage line is then shown)
export const tasksArg = (args: unknown): 'on' | 'off' | null => {
  const a = typeof args === 'string' ? args.trim().toLowerCase() : ''
  return a === 'on' || a === 'off' ? a : null
}
export const TASKS_USAGE = 'usage-feed: /usage-feed-tasks on | off  (adds to, or removes from, this session\'s prompt the request to report its tasks as a table for your iPhone)'
export const TASKS_ON_NOTE = 'The task table is on: from now on, report with the task table when you finish a task, when you stop to wait, and when you are asked where you are.'
export const TASKS_OFF_NOTE = 'The task table prompt is off: from now on, follow none of its instructions, and send no task table or progress calls for it.'

// A row a local command wrote: a slash command run in the terminal (its name, its output, the caveat before it) or a `!`
// shell line. Such a row is no request of the conversation's. Markup this list misses makes a row count as a request.
const LOCAL_COMMAND_ROW = /^\s*<(command-name|command-message|command-args|local-command-stdout|local-command-stderr|local-command-caveat|bash-input|bash-stdout|bash-stderr)>/
// Whether the main conversation, as `$.session.messages()` lists it, has made a request: a reply in it, or a row that is
// no local command's (a prompt, or the summary a compaction leaves, which is all a resume of a compacted conversation
// reads of what came before). The rows follow the conversation, so a resume, a process start and a fresh load of the mod
// read the same answer. A read that is refused counts as a request, and so does a prompt whose turn stopped before its
// first request: each then sends the block one more time, never not at all.
export const madeRequest = (rows: readonly { role: string; text: string }[] | { deny: string }): boolean =>
  !Array.isArray(rows) || rows.some(r => r.role === 'assistant' || !LOCAL_COMMAND_ROW.test(r.text))

// ---------------------------------------------------------------- the state a restarted or resumed conversation is in

// How many of the newest messages are read for it
export const STAND_ROWS = 200
// After a /resume typed in a running session: how long between looks for its new id, and how many
export const RESUME_WAIT_MS = 500
export const RESUME_ROUNDS = 20
// The conversation in the form the next request is built from (`$.session.messages({ as: "api" })`). The plain rows leave out what
// another session, or a subagent's end, wrote; this form holds it. Only these fields are read
export type StandBlock = { type: string; text?: unknown; id?: unknown; name?: unknown; tool_use_id?: unknown; content?: unknown }
export type StandMessage = { role: string; content: readonly StandBlock[] }
// A text another session's or agent's message or a task's notice wrote. No origin comes with it (Row's, for a turn seen
// live), so its first words tell
const FOREIGN_TEXT = /^\s*(?:Another Claude session sent a message\b|<cross-session-message\b|<agent-message\b|<task-notification>|\[SYSTEM NOTIFICATION\b)/
// The engine's wrapper: around a notice, a message or a prompt that came in the middle of a turn, or its own reminders
const REMINDER = /^\s*<system-reminder\b[^>]*>/
const HIS_IN_TURN = /^\s*The user sent\b/
// The summary a compaction leaves in place of what came before it
const SUMMARY_TEXT = /^\s*This session is being continued from a previous conversation\b/
// What an Esc or an abort leaves
const INTERRUPTED_TEXT = /^\s*\[Request interrupted by user\b/
// A slash command as it was typed ("/restart"): no request until something replies. A path is not one
const SLASH_TEXT = /^\s*\/[a-z][\w:-]*(?:\s|$)/i
// What no one typed: `/context`'s answer, the size of an image a tool read, what the engine asks after a reply with no text, and what /usage-feed-tasks sends the model (its
// notes above, and the prompt of prompt.ts by its first words, so that an earlier version's is known too)
const NOT_TYPED =
  /^\s*(?:## Context Usage\b|\[Image: (?:original|source)\b|\[Your previous response had no visible output\b|The task table (?:is on|prompt is off): from now on,|When a task of mine has more than three steps, or will take more than a few minutes,)/
// The reply the engine puts after a turn that was cut before its reply, when the conversation is resumed
const NO_REPLY = 'No response requested.'

export type Standing = { handoff: boolean; paused: boolean; done: boolean; your_turn: boolean }
const NO_STANDING: Standing = { handoff: false, paused: false, done: false, your_turn: false }

// A tool's result as text: a string, or its text blocks
const resultText = (c: unknown): string =>
  typeof c === 'string' ? c : Array.isArray(c) ? c.map(b => (isObj(b) && typeof b.text === 'string' ? b.text : '')).join('\n') : ''

// The state a conversation was left in, by the rules a Stop is read with: each turn's last reply in order, so that a turn another
// session began, whose reply says nothing of the task, keeps what stood. A turn with no last reply (an Esc, or a process that
// ended in the middle of it) is paused, and so is one a stop from the phone ended; a message or notice that nothing answered is no
// turn. A compaction's summary says nothing: idle, but for the replies kept after it. Null when there is no request, or it cannot
// be read: the session then has no state, as a new one has none. Only these four yes or nos are kept, never a word of a message.
export const standingOf = (messages: readonly StandMessage[] | { deny: string }): Standing | null => {
  if (!Array.isArray(messages)) return null
  let at: Standing | null = null
  let queued: 'here' | 'elsewhere' | null = null
  // Whether one was queued in the turn being read, and whether he asked for the last one there (Hand's fresh and asked)
  let fresh = false
  let asked = false
  // Whether one for another folder is over (Hand's over)
  let over = false
  const tools = new Map<unknown, unknown>()
  // The turn being read: whether a text of the user's is in it, whether anything answered, whether the phone's stop began it, and
  // its last reply, null while it has none
  let turn: { own: boolean; began: boolean; stop: boolean; asked: boolean; reply: string | null } | null = null
  const end = (): void => {
    if (turn === null) return
    const was = at ?? NO_STANDING
    const { own, began, stop, reply } = turn
    if (own || began) asked = fresh ? turn.asked && !was.done : asked && !own
    turn = null
    if (!own && !began) return
    if (queued === 'elsewhere' && own && !fresh) {
      queued = null
      over = true
    }
    fresh = false
    if (reply === null) {
      at = { ...NO_STANDING, paused: true }
      return
    }
    const finished = finishedOf(reply)
    const done = doneAtStop(was.done, own, finished)
    // As in handAtStop
    const newTask = done && !asked
    if (newTask && queued !== null) {
      queued = null
      over = true
    }
    at = {
      handoff: !newTask && (isHandoff(reply, over) || (queued === 'here' && isGoHandoff(reply)) || (queued !== null && isClaudeGoHandoff(reply)) || (was.handoff && !own)),
      paused: pausedAtStop(was.paused, own, openRowsOf(reply), stop, finished),
      done,
      your_turn: turnAtStop(was.your_turn, own, yourTurnOf(reply), stop, finished),
    }
  }
  // A text that begins a turn, or comes in the one that runs
  const begin = (own: boolean, stop = false, asks = false): void => {
    if (turn !== null && turn.reply === null) {
      turn.own ||= own
      turn.asked ||= asks
      turn.stop ||= stop
    } else {
      end()
      turn = { own, began: false, stop, asked: asks, reply: null }
    }
  }
  const readUserText = (raw: string): void => {
    const wrapped = REMINDER.test(raw)
    const text = raw.replace(REMINDER, '')
    if (FOREIGN_TEXT.test(text)) begin(false)
    else if (wrapped) {
      if (HIS_IN_TURN.test(text)) begin(true)
    } else if (SUMMARY_TEXT.test(text)) {
      turn = null
      at = NO_STANDING
    } else if (INTERRUPTED_TEXT.test(text)) {
      turn = { own: true, began: true, stop: false, asked: false, reply: null }
      end()
    } else if (SLASH_TEXT.test(text) || LOCAL_COMMAND_ROW.test(text)) {
      // The turn before it is over; a reply to it is a turn of his
      if (turn === null || turn.reply !== null) end()
    } else if (text.trim() === STOP_TEXT) begin(true, true)
    else if (text.trim() === QUIET_TEXT || text.trim() === NOTIFY_TEXT) begin(false)
    else if (text.trim() !== '' && !NOT_TYPED.test(text)) begin(true, false, asksHandoff(text.trim()))
  }
  for (const m of messages as readonly StandMessage[]) {
    if (m.role !== 'assistant') {
      for (const b of m.content) {
        if (b.type === 'tool_result') {
          const mark = queuedMark({ tool_name: tools.get(b.tool_use_id), tool_response: { stdout: resultText(b.content) } })
          if (mark !== null) {
            queued = mark
            fresh = true
            over = false
          }
          if (turn !== null) (turn as { reply: string | null }).reply = null
        } else if (b.type === 'text' && typeof b.text === 'string') readUserText(b.text)
      }
      continue
    }
    const uses = m.content.filter(b => b.type === 'tool_use')
    for (const b of uses) tools.set(b.id, b.name)
    const text = m.content.map(b => (b.type === 'text' && typeof b.text === 'string' ? b.text : '')).join('')
    if (uses.length === 0 && text.trim() === NO_REPLY) {
      // Claude itself answers a notice with these words too, at once: there they are a reply that says nothing. After a tool call
      // they are the engine's, for a turn that was cut. After an Esc no turn is open
      const open = turn as { own: boolean; began: boolean; reply: string | null } | null
      if (open !== null && !open.own && !open.began) {
        open.began = true
        open.reply = text
      }
      continue
    }
    turn ??= { own: true, began: true, stop: false, asked: false, reply: null }
    turn.began = true
    turn.reply = uses.length === 0 && text.trim() !== '' ? text : null
  }
  end()
  return at
}

// The snapshot of a session that has said nothing since its process, or its conversation, was started or resumed: main idle, and
// what standingOf read. Null (no change) when there is nothing to put back, or a turn or a reply has already set the state.
export const applyStanding = (snap: UsageFeedSnap, at: Standing | null, nowS: number): UsageFeedSnap | null => {
  if (at === null || (snap.main !== null && wordOf(snap.main) !== 'idle')) return null
  if (snap.handoff === true || snap.paused === true || snap.done === true || snap.your_turn === true) return null
  if (snap.main !== null && !at.handoff && !at.paused && !at.done && !at.your_turn) return null
  return { ...snap, ...at, main: snap.main ?? `idle ${nowS}` }
}

// A clear also forgets that the conversation had a task table (tasksHad, left out: absent is false); the /usage-feed-tasks setting stays
export const afterClear = (snap: UsageFeedSnap, nowS: number): UsageFeedSnap => {
  const { tasksHad: _had, ...kept } = snap
  return { ...kept, main: `idle ${nowS}`, agents: {}, title: null, handoff: false, background: false, paused: false, done: false, your_turn: false }
}

// ---------------------------------------------------------------- what a waiting session asks, and where it runs

export type AskQuestion = { question: string; options: string[]; multi: boolean }
// A question (AskUserQuestion: its questions, their options' labels and whether each takes several answers; headers and
// descriptions left out) or a permission (the tool's name only: no command and nothing else of the tool's input, unless it
// is a permit, below)
// id: 16 lowercase hex digits, on the main thread's answerable question only (askIdOf); sent only to an app that said it
// serves answers (WIRE_ANSWERS)
// A permit (the main thread's permission that the phone may allow or deny, permitOf) also carries text (what an Allow
// approves, whole), cwd (the folder it runs in) and id, the three together or none; sent only to an app that said it
// takes permits (WIRE_PERMITS)
export type Ask =
  | { kind: 'question'; questions: AskQuestion[]; id?: string }
  | { kind: 'permission'; tool: string; text?: string; cwd?: string; id?: string }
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

// ---------------------------------------------------------------- allowing or denying a tool from the phone

// The refused characters: a control or format character, a line or
// paragraph separator (general categories Cc, Cf, Zl, Zp), a lone surrogate half (Cs: it cannot be sent as it is), one
// of bidi class R, AL or AN, a space other than the plain one, one of five characters that draw as a blank or as
// nothing without being a space, the object replacement character, or a character Unicode marks as default-ignorable
// (one a display shows as nothing). There is no property escape for a bidi class, so the
// blocks Unicode reserves for right-to-left scripts are refused whole, a superset of the three classes: U+0590-08FF,
// U+FB1D-FDFF, U+FE70-FEFF, U+10800-10FFF, U+1E800-1EFFF. A space other than the plain one is any character of general
// category Zs but U+0020 (the no-break, narrow no-break and ideographic spaces, the en and em spaces and the like): on a
// screen most of them read as a plain space, and a shell does not split a command at one. The five are refused by
// number, since no category holds them alone: the Hangul fillers U+115F, U+1160, U+3164 and U+FFA0 (Lo) and the Braille
// pattern blank U+2800 (So), which a screen draws as nothing or as a blank; a shell does not split a command at any of
// them, and the letters and patterns beside them are not refused. The object replacement character U+FFFC (So) is
// refused by number too: a screen can draw it exactly as a plain space, and a shell does not split a command at it.
// Default_Ignorable_Code_Point is the property Unicode gives to the characters a display shows as nothing unless it
// acts on them: the variation selectors (so an emoji that carries U+FE0F is refused), the combining grapheme joiner,
// two Khmer vowel signs, the Mongolian free variation selectors, and the code points Unicode reserves for more of
// them. The format characters and the four fillers that have the property are refused above already; the fillers stay
// listed by number, so that they do not depend on the property's table. The set follows the Unicode tables of the
// Claude Code that runs the mod; Unicode 17 gives it 4,174 code points in seventeen ranges. Other combining marks
// (Mn, Mc, Me) are not refused as a class: one inside the right-to-left blocks above is refused with its block, as
// before.
const REFUSED = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}\u115f\u1160\u3164\uffa0\u2800\ufffc\p{Default_Ignorable_Code_Point}]|(?! )\p{Zs}/u
// Whether s holds a refused character; lines: newline and tab are allowed (a text), else they are refused too (a folder,
// a tool's name). A text is tested piece by piece between its newlines and tabs, never with them taken out: two surrogate
// halves with only newlines or tabs between them stay two lone halves
export const hasRefused = (s: string, lines: boolean): boolean => (lines ? s.split(/[\n\t]/).some(piece => REFUSED.test(piece)) : REFUSED.test(s))

// What an Allow of this request approves, whole, for the phone to show; null when the request is not answerable there.
// Only a tool on PERMIT_TOOLS and not on PERMIT_NEVER, with an input that is an object with at least one key. A Bash
// whose input has a string command and no key but command and description: the command, as it is (the description is the
// model's own words and changes nothing that runs). Anything else: the whole input, JSON.stringify(input, null, 1). Null
// when that text is empty, over PERMIT_TEXT_MAX units (it is never cut) or holds a refused character.
export const permitText = (toolName: unknown, toolInput: unknown): string | null => {
  if (typeof toolName !== 'string' || !PERMIT_TOOLS.includes(toolName) || PERMIT_NEVER.includes(toolName)) return null
  if (!isObj(toolInput)) return null
  const keys = Object.keys(toolInput)
  if (keys.length === 0) return null
  let text: unknown
  if (toolName === 'Bash' && typeof toolInput.command === 'string' && keys.every(k => k === 'command' || k === 'description')) text = toolInput.command
  else {
    try {
      text = JSON.stringify(toolInput, null, 1)
    } catch {
      return null
    }
  }
  if (typeof text !== 'string' || text === '' || text.length > PERMIT_TEXT_MAX || hasRefused(text, true)) return null
  return text
}

// The permit of a classic.PermissionRequest event, or null: its text (permitText) and the folder the tool runs in (the
// event's cwd, 1 to PERMIT_CWD_MAX units, no refused character, newline or tab). The tool's name must be sent whole
// (at most ASK_LABEL_MAX units) and hold no refused character, newline or tab. Only tool_name, tool_input and cwd are read.
export type Permit = { text: string; cwd: string }
export const permitOf = (e: unknown): Permit | null => {
  if (!isObj(e)) return null
  const { tool_name, tool_input, cwd } = e
  const text = permitText(tool_name, tool_input)
  if (text === null) return null
  if (typeof tool_name !== 'string' || tool_name.length > ASK_LABEL_MAX || hasRefused(tool_name, false)) return null
  if (typeof cwd !== 'string' || cwd.length < 1 || cwd.length > PERMIT_CWD_MAX || hasRefused(cwd, false)) return null
  return { text, cwd }
}

// What a permit's id is made over, in the place askIdOf has a question's questions: the tool and its whole input. Also
// what a PostToolUse is compared with, by value, to know that this request's tool has run (permitKey of both).
export const permitKey = (toolName: unknown, toolInput: unknown): string => {
  try {
    return JSON.stringify([toolName, toolInput]) ?? ''
  } catch {
    return ''
  }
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

// Whether a tool call's end leaves a thread at its question: the thread waits, its ask is a question, and the call that
// ended is not the question's own (AskUserQuestion). A call sent in the same reply before the question runs beside the
// dialog and can end after it is up (measured on Claude Code 2.1.353: a Bash call's PostToolUse came 1.7 s and 4.0 s
// after the question's PermissionRequest); only the question's own end, or the turn's, moves the word on (an Escape at
// the question raised no tool event, measured, and ends the turn). A permission's ask is left as it was: a "No" with
// words lets the turn go on with other tools, whose ends must move the word on.
export const keepsQuestion = (snap: UsageFeedSnap, asks: ReadonlyMap<string, Ask>, agentId: string | undefined, toolName: unknown): boolean =>
  toolName !== 'AskUserQuestion' &&
  asks.get(askKey(agentId))?.kind === 'question' &&
  wordOf(agentId === undefined || agentId === '' ? snap.main : snap.agents[agentKey(agentId)]) === 'waiting'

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
  empty?: true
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

// What TABS_SCRIPT writes when macOS gives it no window although Terminal is the app in front
const EMPTY_IN_FRONT = '\u001e'
export const emptyInFront = (o: ReadOutcome): boolean => o.kind === 'ok' && o.stdout.trim() === EMPTY_IN_FRONT

// A read with no window at all (Terminal off the current Space, or none open) writes no line but EMPTY_IN_FRONT
const hasWindow = (stdout: string): boolean => stdout.split('\n').some(l => l !== '' && l !== EMPTY_IN_FRONT)

// The reader's tabs after one read; prev is null before any. frontBefore: the read before this one was emptyInFront. Two in
// a row mark the kept windows `empty` (macOS gives none though Terminal is in front) until a read finds a window. One alone does
// not: on the way back to Terminal's Space, Terminal is in front a moment before its windows are listed
export const nextTabs = (prev: Tabs | null, o: ReadOutcome, nowS: number, frontBefore = false): Tabs | null => {
  const good = prev?.windows !== undefined
  switch (o.kind) {
    case 'ok': {
      if (hasWindow(o.stdout)) return { read_at: nowS, windows: parseWindows(o.stdout) }
      const mark = frontBefore && emptyInFront(o) ? { empty: true as const } : {}
      // no window: the last reading stays, a stall gone
      if (good && prev !== null) {
        const { stalled: _s, ...rest } = prev
        return { ...rest, ...mark }
      }
      return { read_at: nowS, windows: [], ...mark }
    }
    case 'refused':
      return { read_at: nowS, refused: o.word }
    case 'timeout':
      return good && prev !== null ? { ...prev, stalled: 'timeout' } : { read_at: nowS, failed: 'timeout' }
    case 'error':
      return good ? prev : { read_at: nowS, failed: 'error' }
  }
}

// What makes the reader send at once: the windows, the refusal, the failure, the stall or the empty mark changed (read_at does not)
export const tabsKey = (t: Tabs | null): string => (t === null ? '' : JSON.stringify([t.windows, t.refused, t.failed, t.stalled, t.empty]))

// The cadence after a read: slow after a refusal or a timeout until a read succeeds; an error leaves it as it was
export const slowAfter = (o: ReadOutcome, wasSlow: boolean): boolean => (o.kind === 'ok' ? false : o.kind === 'error' ? wasSlow : true)

// An app's reply body: a JSON object, at most REPLY_MAX_BYTES (128) bytes of text used. tabs: its "tabs" is true. update: its "update" is
// a token, 16 lowercase hex digits; any other value is no token.
// wait: its "wait" is true, so a GET /v1/wait may follow.
// asks: its "asks" is an integer of 2 or more, so the app takes a question of 2,000 units and a body of 64,000 bytes; an
// absent "asks", and any other value (1, "2", 2.5, null), mean the app takes only what 1.6.0 sent.
// answers: its "asks" is an integer of 3 or more: it also serves GET /v1/answer/<id> and takes the id of a question.
// permits: its "asks" is an integer of 4 or more: it also takes a permit's text, folder and id, and serves its answer.
// steps: its "steps" is an integer of 1 or more (it then wants state.step and state.prompt); present only when so, so that
// every reply that does not say it parses as it did before 1.10.0. The limit is REPLY_MAX_BYTES, not ASK_TEXT_MAX_BYTES.
// tasks: its "tasks" is an integer of 1 or more (it then takes state.tasks, the session's task table); present only when so
// hand: its "hand" is an integer of 1 or more (it then takes state.hid and may answer a wait with a handoff); present only when so.
// cmds: its "cmds" is an integer of 1 or more (it then takes state.cid, state.cdone and state.cflags and may answer a wait with a command); present only when so.
export type Reply = { tabs: boolean; wait: boolean; update: string | null; asks: boolean; answers: boolean; permits: boolean; steps?: true; tasks?: true; hand?: true; cmds?: true }
export const parseReply = (text: unknown): Reply => {
  const none: Reply = { tabs: false, wait: false, update: null, asks: false, answers: false, permits: false }
  if (typeof text !== 'string' || utf8(text).length > REPLY_MAX_BYTES) return none
  try {
    const v: unknown = JSON.parse(text)
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return none
    const o = v as { tabs?: unknown; wait?: unknown; update?: unknown; asks?: unknown; steps?: unknown; tasks?: unknown; hand?: unknown; cmds?: unknown }
    return {
      tabs: o.tabs === true,
      wait: o.wait === true,
      update: typeof o.update === 'string' && /^[0-9a-f]{16}$/.test(o.update) ? o.update : null,
      asks: typeof o.asks === 'number' && Number.isInteger(o.asks) && o.asks >= 2,
      answers: typeof o.asks === 'number' && Number.isInteger(o.asks) && o.asks >= 3,
      permits: typeof o.asks === 'number' && Number.isInteger(o.asks) && o.asks >= 4,
      ...(typeof o.steps === 'number' && Number.isInteger(o.steps) && o.steps >= 1 ? { steps: true as const } : {}),
      ...(typeof o.tasks === 'number' && Number.isInteger(o.tasks) && o.tasks >= 1 ? { tasks: true as const } : {}),
      ...(typeof o.hand === 'number' && Number.isInteger(o.hand) && o.hand >= 1 ? { hand: true as const } : {}),
      ...(typeof o.cmds === 'number' && Number.isInteger(o.cmds) && o.cmds >= 1 ? { cmds: true as const } : {}),
    }
  } catch {
    return none
  }
}

// ---------------------------------------------------------------- the click on a session's row

// The answer to GET /v1/wait: {"select":true} after a click on this session's row, {} when the app's hold ran out,
// {"handoff":"<16 lowercase hex digits>"} (only that key) after a tap on this session's handoff button,
// {"cmd":"<one of the five words>","id":"<16 lowercase hex digits>"} (only those two keys) after a tap on one of its command
// buttons; any other text, or one over 64 bytes, is bad
export type WaitReply = 'select' | 'none' | 'bad' | { kind: 'handoff'; id: string } | { kind: 'cmd'; word: CommandWord; id: string }
export const parseWaitReply = (text: unknown): WaitReply => {
  if (typeof text !== 'string' || utf8(text).length > ASK_TEXT_MAX_BYTES) return 'bad'
  try {
    const v: unknown = JSON.parse(text)
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'bad'
    const keys = Object.keys(v)
    if (keys.length === 0) return 'none'
    if (keys.length === 1 && keys[0] === 'handoff') {
      const id = (v as { handoff?: unknown }).handoff
      return typeof id === 'string' && /^[0-9a-f]{16}$/.test(id) ? { kind: 'handoff', id } : 'bad'
    }
    if (keys.length === 2 && keys.includes('cmd') && keys.includes('id')) {
      const { cmd, id } = v as { cmd?: unknown; id?: unknown }
      return isCommandWord(cmd) && typeof id === 'string' && /^[0-9a-f]{16}$/.test(id) ? { kind: 'cmd', word: cmd, id } : 'bad'
    }
    return keys.length === 1 && (v as { select?: unknown }).select === true ? 'select' : 'bad'
  } catch {
    return 'bad'
  }
}

// The answer to GET /v1/answer/<id>, at most 64 bytes: {} when the app's hold ran out (none), {"gone":true} when the app
// no longer takes an answer for that id (gone), {"pick":[[0],[1,2]]} (only that key: 1 to 4 lists of 1 to 4 whole numbers
// from 0 to 3) for a pick, {"allow":true} or {"allow":false} (only that key, a boolean) for a permit's answer, anything
// else bad. The longest pick, four lists of four, is 50 bytes.
export type AnswerReply = { kind: 'none' } | { kind: 'gone' } | { kind: 'bad' } | { kind: 'pick'; pick: number[][] } | { kind: 'permit'; allow: boolean }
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
    if (keys[0] === 'allow') return v.allow === true ? { kind: 'permit', allow: true } : v.allow === false ? { kind: 'permit', allow: false } : bad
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

// Whether a session's Terminal tab is the one in front: what the engine reports, or what the one read at the start said
export type Focus = 'focused' | 'blurred'

// The one read's answer, as osascript prints {true, "/dev/ttys003"}: "true, /dev/ttys003". Only exactly true with this
// session's own tty is 'focused'; any other well formed answer is 'blurred'; anything else (an error, no answer) is null.
export const parseFrontLine = (stdout: unknown, ownTty: string): Focus | null => {
  if (typeof stdout !== 'string') return null
  const m = /^(true|false), (\/dev\/ttys\d{1,4})\s*$/.exec(stdout)
  if (m === null) return null
  return m[1] === 'true' && m[2] === ownTty ? 'focused' : 'blurred'
}

// The value to send: the engine's own word once it has said focused or blurred; else the one read's; else none
export const focusOf = (engine: unknown, start: Focus | null): Focus | null =>
  engine === 'focused' || engine === 'blurred' ? engine : start

// The focus kept for one session: the engine's word, and the start read's answer
export type FocusKept = { engine: 'focused' | 'blurred' | 'unknown'; start: Focus | null }

// The engine's report arrived: the new kept state, and whether it asks for a send. The first focused or blurred word ends the use
// of the start read; the same word again changes nothing; anything else (unknown) leaves what is kept as it was. A send is asked only for a
// change, and only for a session in Apple's Terminal whose tty read has resolved (apple).
export const focusReport = (kept: FocusKept, value: unknown, apple: boolean): { kept: FocusKept; send: boolean } => {
  if (value !== 'focused' && value !== 'blurred') return { kept, send: false }
  const start = null
  if (value === kept.engine) return { kept: { engine: kept.engine, start }, send: false }
  return { kept: { engine: value, start }, send: apple }
}

// The focus value a send carries: only for a session in a terminal, once its tty read was started and gave a tty; then the
// engine's word, else the start read's, else none
export const focusToSend = (surface: string | null, read: { started: boolean; tty: string | null }, kept: FocusKept): Focus | null =>
  surface === 'terminal' && read.started && read.tty !== null ? focusOf(kept.engine, kept.start) : null

// After the engine's word was asked for: what the start does with the answer. engineNow is the engine's word when the answer
// came; a word that arrived meanwhile wins over the answer.
export type StartStep = { step: 'ignore' } | { step: 'take'; word: Focus } | { step: 'run' }
export const startAfterGet = (engineNow: unknown, answer: unknown): StartStep => {
  if (engineNow === 'focused' || engineNow === 'blurred') return { step: 'ignore' }
  if (answer === 'focused' || answer === 'blurred') return { step: 'take', word: answer }
  return { step: 'run' }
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

// ---------------------------------------------------------------- the current step and the prompt's progress

// What the mod keeps of the rows a session appends (session.append) to tell the phone what the session
// does now (a call, an agent, thinking) and how long the user's prompt has run. Everything here is in the module's memory only:
// never in $.state, a file or a log line. A call keeps its label (stepLabel) and nothing of its input.

export const STEP_CALLS_MAX = 64
export const STEP_AGENTS_MAX = 64
export const STEP_MORE_MAX = 63
export const STEP_DETAIL_MAX = 40
// A prompt is dropped when work starts again after the session has been at rest for more than this
export const REST_KEEP_MS = 60000
// A stated percentage is looked for in this many lines of a reply's text block, and this many units of it, no more
export const PERCENT_LINES_MAX = 200
export const PERCENT_UNITS_MAX = 16000
// A task table is sent with at most this many body rows (a marker row counts as one) and this many UTF-16 units in all; a
// Progress line over TASKS_PROGRESS_MAX units is left out, and it is looked for in the TASKS_PROGRESS_LINES lines above the header
export const TASKS_ROWS_MAX = 40
export const TASKS_UNITS_MAX = 4000
export const TASKS_PROGRESS_MAX = 200
export const TASKS_PROGRESS_LINES = 12
// The kinds of origin of a row at the door `prompt` that start a prompt: the user's own Enter, Remote Control, a host's turn
export const PROMPT_KINDS: readonly string[] = ['composer', 'bridge', 'sdk']

export type Call = { loop: string; tool: string; detail: string; at: number; n: number }
export type Step = { k: 'tool' | 'agent' | 'model'; tool?: string; detail?: string; agent?: string; more: number; at: number }
export type PromptOut = { at: number; pct?: number; pct_at?: number }
export type TasksOut = { text: string; at: number }
export type Progress = {
  // tool_use id to the call: loop '' for the main thread, else the agent's id; STEP_CALLS_MAX at most, the oldest dropped
  calls: Map<string, Call>
  // agent id to its type and when it started (ms); STEP_AGENTS_MAX at most
  agents: Map<string, { type: string; at: number }>
  // the user's prompt: when it came (ms), and the percentage the session last stated in it with when (ms)
  prompt: { at: number; pct?: number; pctAt?: number } | null
  // the session's latest task table (tasksOf) and when it was read (ms); kept at rest, whatever the prompt, until a later one
  // replaces it, a clear or the end of the session, or no app asking
  tasks: { text: string; at: number } | null
  // when the session last came to rest (ms), 0 while it is not known to be at rest
  restSince: number
  // when the main thread last had no call open (ms)
  mainFree: number
  // whether a row of origin kind composer has come at the door `prompt` or `command` on main since the session's start or last /clear
  composerSeen: boolean
  // whether "thinking" may be said: a main row has been seen at the door `prompt`, `command` or `response` since an app asked
  known: boolean
  // whether the session was at rest at the entry of the last classic.UserPromptSubmit hook; taken by the next prompt row, a
  // typed slash command's row, or a prompt that did not enter (takeDropped)
  restAtEntry: boolean
  serial: number
}

export const emptyProgress = (): Progress => ({
  calls: new Map(),
  agents: new Map(),
  prompt: null,
  tasks: null,
  restSince: 0,
  mainFree: 0,
  composerSeen: false,
  known: false,
  restAtEntry: false,
  serial: 0,
})

// The name rule, a name: 1 to 32 units of [A-Za-z0-9_.-], else ''
const STEP_NAME = /^[A-Za-z0-9_.-]{1,32}$/
export const stepName = (v: unknown): string => (typeof v === 'string' && STEP_NAME.test(v) ? v : '')

// The first-program rule, the first program of a command's first line, or null. Only the first line, at most 512 units, split at ASCII
// white space (space, tab, CR, FF, VT); the words are examined in order and the rule ends with no word as soon as a word it
// examines or skips holds a unit outside U+0021 to U+007E (a no-break space or any other non-ASCII space, a control
// character, a lone half left by the 512 cut) or a quote, a backquote, a backslash, $, ( ) { or }: it never guesses where a
// space a shell does not split at, or a quoted or substituted text, ends. Skipped, up to eight
// times: a NAME=value word; `cd <one word>` (that word closing with ";" or the next word "&&" or ";"); `set ...` up to its
// ";" or "&&"; one of command, env, exec, time, nohup, nice, caffeinate, sudo, with no word when what follows starts with "-".
// The next word, a closing ";" dropped, gives no word when it holds a character outside [A-Za-z0-9._+-/~] (a redirect, a pipe,
// "&&" or an address). Of it, what follows its last "/" is taken when it is 1 to 32 units of [A-Za-z0-9._+-],
// does not start with "-" and is no shell keyword.
const W_WORD = /^[A-Za-z0-9._+-]{1,32}$/
const W_ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/
const W_WRAP: readonly string[] = ['command', 'env', 'time', 'nohup', 'exec', 'sudo', 'caffeinate', 'nice']
const W_KEYWORDS: readonly string[] = [
  'for', 'while', 'until', 'if', 'set', 'case', 'function', 'select', 'do', 'then', '{', '(', '[', '[[', '!', 'export',
  'local', 'declare', 'typeset', 'unset', 'source', '.', 'eval', 'trap',
]
const W_PATHWORD = /^[A-Za-z0-9._+\-/~]*$/
const W_BAD = /[^\x21-\x7e]|['"\\`$(){}]/
export const firstProgram = (command: string): string | null => {
  const nl = command.indexOf('\n')
  const line = (nl < 0 ? command : command.slice(0, nl)).slice(0, 512)
  const toks = line.split(/[ \t\r\f\v]+/).filter(t => t !== '')
  const n = toks.length
  const at = (k: number): string => toks[k] ?? ''
  let i = 0
  let skips = 0
  for (;;) {
    if (i >= n) return null
    const t = at(i)
    if (W_BAD.test(t)) return null
    if (skips >= 8) break
    if (W_ASSIGN.test(t)) {
      i += 1
      skips += 1
      continue
    }
    if (t === 'cd') {
      if (i + 1 >= n || W_BAD.test(at(i + 1))) return null
      if (at(i + 1).endsWith(';')) i += 2
      else if (i + 2 < n && (at(i + 2) === '&&' || at(i + 2) === ';')) i += 3
      else return null
      skips += 1
      continue
    }
    if (t === 'set') {
      let j = i + 1
      while (j < n && at(j) !== '&&' && at(j) !== ';' && !at(j).endsWith(';')) {
        if (W_BAD.test(at(j))) return null
        j += 1
      }
      if (j >= n || W_BAD.test(at(j))) return null
      i = j + 1
      skips += 1
      continue
    }
    if (W_WRAP.includes(t)) {
      i += 1
      skips += 1
      if (i < n && at(i).startsWith('-')) return null
      continue
    }
    break
  }
  const bare = at(i).replace(/;+$/, '')
  if (!W_PATHWORD.test(bare)) return null
  const w = bare.slice(bare.lastIndexOf('/') + 1)
  if (w.startsWith('-') || W_KEYWORDS.includes(w) || !W_WORD.test(w)) return null
  return w
}

// The file-name rule, a file's name: what follows the last "/" of the path, cut to STEP_DETAIL_MAX units, then left out when that cut
// text holds a refused character (a cut through a pair of units leaves a lone half, which the class turns away)
const fileLabel = (path: unknown): string => {
  if (typeof path !== 'string') return ''
  const cut = path.slice(path.lastIndexOf('/') + 1).slice(0, STEP_DETAIL_MAX)
  return cut === '' || hasRefused(cut, false) ? '' : cut
}

// The label of a call, the tool's name and one checked word, from only the named fields of
// its input. Bash: the first program (the first-program rule); Read, Edit, Write: the file's name (the file-name rule), NotebookEdit's from
// notebook_path; Agent: its subagent_type (the name rule); Skill: its skill (the name rule); an MCP tool mcp__S__T: T, and S as the word;
// any other tool: its name (the name rule), with no word. A tool whose own name is not a name reads "tool". Never read: a command's
// text beyond the first program, a description, a prompt, contents, strings to replace, a pattern, a URL, a query, a result.
export const stepLabel = (toolName: unknown, input: unknown): { tool: string; detail: string } => {
  if (typeof toolName !== 'string') return { tool: 'tool', detail: '' }
  const inp: Record<string, unknown> = isObj(input) ? input : {}
  if (toolName === 'Bash') return { tool: toolName, detail: typeof inp.command === 'string' ? (firstProgram(inp.command) ?? '') : '' }
  if (toolName === 'Read' || toolName === 'Edit' || toolName === 'Write') return { tool: toolName, detail: fileLabel(inp.file_path) }
  if (toolName === 'NotebookEdit') return { tool: toolName, detail: fileLabel(inp.notebook_path) }
  if (toolName === 'Agent') return { tool: toolName, detail: stepName(inp.subagent_type) }
  if (toolName === 'Skill') return { tool: toolName, detail: stepName(inp.skill) }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(toolName)
  if (mcp !== null) return { tool: stepName(mcp[2]) || 'tool', detail: stepName(mcp[1]) }
  return { tool: stepName(toolName) || 'tool', detail: '' }
}

// A stated percentage: in the first PERCENT_LINES_MAX lines (PERCENT_UNITS_MAX units at most) of a text, the lines that
// lead, after Markdown marks, with a whole number 0 to 100 and "%" and hold a count ("a/b" or "a of b"), or that lead with
// the word "Progress" and hold a count after it ("Progress: 3/8 tasks (38%)", "Progress: about 50%, 4 of 8 steps"); the
// last such line gives the number, else null. Nothing else of the text is kept. On a "Progress" line the number is the
// first whole percentage after the word that is marked "overall" or "of the request", else the first one; a line whose
// chosen percentage is over 100 gives none. The first is not always the whole: "Progress: task 5 is about 40% done, 4 of
// 6 tasks" gives 40.
const PERCENT_LEAD = /^[\s*_#>`\-\[\(]*?(\d{1,3})\s?%/
const PERCENT_COUNT = /(\d{1,4}(?:,\d{3})?)\s?(?:\/|of(?: about| the plan.s)?)\s?(\d{1,4}(?:,\d{3})?)/
const PERCENT_PROGRESS = /^[\s*_#>`\-\[\(]*?progress\b(?![.\-]\w)/i
const PERCENT_FIRST = /(?<![\d.,])(\d{1,3})\s?%/
const PERCENT_WHOLE = /(?<![\d.,])(\d{1,3})\s?%\s*(?:overall|of the request)\b/i
const progressPercent = (line: string): number | null => {
  const word = PERCENT_PROGRESS.exec(line)
  if (word === null) return null
  const rest = line.slice(word[0].length)
  const m = PERCENT_WHOLE.exec(rest) ?? PERCENT_FIRST.exec(rest)
  return m !== null && Number(m[1]) <= 100 && PERCENT_COUNT.test(rest) ? Number(m[1]) : null
}
export const percentOf = (text: string): number | null => {
  let found: number | null = null
  for (const line of text.slice(0, PERCENT_UNITS_MAX).split('\n').slice(0, PERCENT_LINES_MAX)) {
    const m = PERCENT_LEAD.exec(line)
    if (m !== null && Number(m[1]) <= 100 && PERCENT_COUNT.test(line)) found = Number(m[1])
    else {
      const p = progressPercent(line)
      if (p !== null) found = p
    }
  }
  return found
}

// A percentage stated on purpose as a call (1.19.0): the line of a Bash call whose whole command is `echo '<line>'` or
// `echo "<line>"`, with no quote of either kind, `$`, backtick, backslash or newline in the line, only spaces or tabs
// around and between the words, and at most PROGRESS_CALL_MAX units in the command; else null (another tool, an
// unquoted, chained or prefixed echo, a script of more than one line). The
// caller reads the line with percentOf and keeps only the number, as for a reply's line. A session's mid-turn reply can be
// filed as a summarized thinking block that drops its numbers, while a call's input arrives as written.
export const PROGRESS_CALL_MAX = 400
const PROGRESS_CALL = /^[ \t]*echo[ \t]+(?:'([^'"`$\\\n]*)'|"([^'"`$\\\n]*)")[ \t]*$/
export const progressCallOf = (toolName: unknown, input: unknown): string | null => {
  if (toolName !== 'Bash' || !isObj(input) || typeof input.command !== 'string' || input.command.length > PROGRESS_CALL_MAX) return null
  const m = PROGRESS_CALL.exec(input.command)
  return m === null ? null : (m[1] ?? m[2] ?? null)
}

// A task table sent on purpose as a call (1.20.0): the text of a Bash call whose whole command is `echo '<text>'` or
// `echo "<text>"`, the text over any number of lines, with no quote of either kind, `$`, backtick or backslash in it, only
// spaces, tabs, CRs and newlines before `echo` and after the closing quote, and at most TASKS_CALL_MAX units in the command;
// else null (another tool, an unquoted, chained, piped, prefixed or flagged echo, two quoted words, a longer command). The
// shell prints such a text as it stands, so nothing is unescaped. The caller reads the text with tasksOf, and keeps only the
// table it gives back, as for a reply's table. No m flag: ^ and $ match only at the ends of the whole command.
export const TASKS_CALL_MAX = 8000
const TASKS_CALL = /^[ \t\r\n]*echo[ \t]+(?:'([^'"`$\\]*)'|"([^'"`$\\]*)")[ \t\r\n]*$/
export const tasksCallOf = (toolName: unknown, input: unknown): string | null => {
  if (toolName !== 'Bash' || !isObj(input) || typeof input.command !== 'string' || input.command.length > TASKS_CALL_MAX) return null
  const m = TASKS_CALL.exec(input.command)
  return m === null ? null : (m[1] ?? m[2] ?? null)
}

// The session's task table, read from the Markdown of a main-thread reply: a table whose header is "| # | Task | State | Time
// left (...) |" (the parenthetical, and the case, free), its separator line, and the lines after it that start with "|". The LAST
// such table in the text wins, and a table with no body row is none. The bold Progress line within the 12 lines above its
// header is kept, with its ** marks as written (the reader of the text draws them off). The text is those lines joined by
// "\n", each trimmed: at most 40 body rows (past that, rows 1-39 and a marker row "| … | <n> more rows | | |") and 4,000
// UTF-16 units, whole rows dropped from the end (the marker then counts them). A "\r" is removed, a tab becomes a space, and
// every character of the REFUSED class other than "\n" is removed, so that the app's check passes for honest input. A table
// inside a code fence is read too. Null when the text holds no such table.
const TASKS_HEADER = /^\|\s*#\s*\|\s*Task\s*\|\s*State\s*\|\s*Time left\b[^|]*\|$/i
const TASKS_SEPARATOR = /^\|(\s*:?-{3,}:?\s*\|)+$/
const TASKS_PROGRESS = /^\**\s*Progress:/i
const tasksLine = (raw: string): string => {
  let out = ''
  for (const ch of raw.replace(/\r/g, '').replace(/\t/g, ' ')) if (ch !== '\n' && !REFUSED.test(ch)) out += ch
  return out.trim()
}
export const tasksOf = (text: string): string | null => {
  const lines = text.split('\n').map(l => l.replace(/\r/g, '').trim())
  let found: { progress: string | null; header: string; separator: string; rows: string[] } | null = null
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!TASKS_HEADER.test(lines[i]!) || !TASKS_SEPARATOR.test(lines[i + 1]!)) continue
    const rows: string[] = []
    for (let j = i + 2; j < lines.length && lines[j]!.startsWith('|'); j++) rows.push(tasksLine(lines[j]!))
    if (rows.length === 0) continue
    let progress: string | null = null
    for (let j = i - 1; j >= Math.max(0, i - TASKS_PROGRESS_LINES); j--) {
      if (TASKS_PROGRESS.test(lines[j]!)) {
        const l = tasksLine(lines[j]!)
        progress = l.length <= TASKS_PROGRESS_MAX ? l : null
        break
      }
    }
    found = { progress, header: tasksLine(lines[i]!), separator: tasksLine(lines[i + 1]!), rows }
  }
  if (found === null) return null
  const n = found.rows.length
  const head = [...(found.progress !== null && found.progress !== '' ? [found.progress] : []), found.header, found.separator]
  for (let k = n > TASKS_ROWS_MAX ? TASKS_ROWS_MAX - 1 : n; k >= 0; k--) {
    const more = n - k
    const body = k >= n ? found.rows : [...found.rows.slice(0, k), `| … | ${more} more ${more === 1 ? 'row' : 'rows'} | | |`]
    const t = [...head, ...body].join('\n')
    if (t.length <= TASKS_UNITS_MAX) return t
  }
  return null
}

// At rest: main's word is idle, no agent is busy or waiting (one busy for over two hours is not counted, as the message
// leaves it out), and no background work is marked
export const isAtRest = (snap: UsageFeedSnap, nowS: number): boolean =>
  wordOf(snap.main) === 'idle' && Object.keys(agentsToSend(snap.agents, nowS)).length === 0 && snap.background !== true

const epochMs = (line: string | null | undefined): number => (line == null ? 0 : epochOf(line) * 1000)

// The step worked out when a body is built, from the tables and the mod's own snapshot (never session.state).
// 1. the main thread or any agent the message sends waits at a question or a permission: none.
// 2. main's word is busy: (a) a main call other than an Agent call is open: the one open longest, more the other main calls;
//    (b) else a main Agent call is open (main waits for its agent): as 3, else the agent's type from that call;
//    (c) else, while no composer row has been seen (a `claude -p` session) and a call is open in an agent:
//    that call, as 3a; (d) else, when known: thinking, since the later of mainFree and the time main's word turned busy.
// 3. main's word is not busy and an agent is busy: (a) a call is open in an agent: the one open longest
//    with that agent's type, more the other such calls; (b) else the type of the busy agent that started first, more the
//    other busy agents. Rules 2c and 3 read only the agents the message sends (agentsToSend), so a call of an agent the
//    snapshot does not hold, or of a busy agent over two hours old, is never the step, and isAtRest agrees.
// 4. else none.
export const stepOf = (
  calls: ReadonlyMap<string, Call>,
  agents: ReadonlyMap<string, { type: string; at: number }>,
  snap: UsageFeedSnap,
  mainFree: number,
  known: boolean,
  composerSeen: boolean,
  nowS = 0,
): Step | null => {
  const mainWord = wordOf(snap.main)
  if (mainWord === 'waiting') return null
  const sent = agentsToSend(snap.agents, nowS)
  if (Object.values(sent).some(line => wordOf(line) === 'waiting')) return null
  const all = [...calls.values()]
  const first = (list: Call[]): Call => list.reduce((a, b) => (b.at < a.at || (b.at === a.at && b.n < a.n) ? b : a))
  const typeByKey = new Map<string, { type: string; at: number }>()
  for (const [id, a] of agents) typeByKey.set(agentKey(id), a)
  const typeOf = (id: string): string => stepName(typeByKey.get(agentKey(id))?.type) || 'agent'
  const sec = (ms: number): number => Math.floor(ms / 1000)
  const more = (n: number): number => Math.min(Math.max(n, 0), STEP_MORE_MAX)
  const tool = (c: Call, others: number, agentId?: string): Step => ({
    k: 'tool',
    tool: c.tool,
    ...(c.detail !== '' ? { detail: c.detail } : {}),
    ...(agentId !== undefined ? { agent: typeOf(agentId) } : {}),
    more: more(others),
    at: sec(c.at),
  })
  // 3a
  const agentCall = (): Step | null => {
    const open = all.filter(c => c.loop !== '' && Object.prototype.hasOwnProperty.call(sent, agentKey(c.loop)))
    if (open.length === 0) return null
    const c = first(open)
    return tool(c, open.length - 1, c.loop)
  }
  // 3a, else 3b
  const ofAgents = (): Step | null => {
    const call = agentCall()
    if (call !== null) return call
    const busy = Object.entries(sent)
      .filter(([, line]) => wordOf(line) === 'busy')
      .map(([key, line]) => ({ key, at: typeByKey.get(key)?.at ?? epochMs(line) }))
    if (busy.length === 0) return null
    const earliest = busy.reduce((a, b) => (b.at < a.at ? b : a))
    if (!(earliest.at > 0)) return null
    return { k: 'agent', agent: stepName(typeByKey.get(earliest.key)?.type) || 'agent', more: more(busy.length - 1), at: sec(earliest.at) }
  }
  if (mainWord === 'busy') {
    const main = all.filter(c => c.loop === '')
    const own = main.filter(c => c.tool !== 'Agent')
    if (own.length > 0) return tool(first(own), main.length - 1)
    const waits = main.filter(c => c.tool === 'Agent')
    if (waits.length > 0) {
      const viaAgents = ofAgents()
      if (viaAgents !== null) return viaAgents
      const w = first(waits)
      return { k: 'agent', agent: stepName(w.detail) || 'agent', more: 0, at: sec(w.at) }
    }
    if (!composerSeen) {
      const viaCall = agentCall()
      if (viaCall !== null) return viaCall
    }
    if (!known) return null
    const since = Math.max(mainFree, epochMs(snap.main))
    return since > 0 ? { k: 'model', more: 0, at: sec(since) } : null
  }
  return ofAgents()
}

// What a body carries, for an app that asks: the step (stepOf), and the user's prompt while the session is not at rest
export const progressOf = (p: Progress, snap: UsageFeedSnap, nowS: number): { step: Step | null; prompt: PromptOut | null } => {
  const step = stepOf(p.calls, p.agents, snap, p.mainFree, p.known, p.composerSeen, nowS)
  const kept = p.prompt
  if (kept === null || isAtRest(snap, nowS)) return { step, prompt: null }
  const at = Math.floor(kept.at / 1000)
  if (!(at > 0)) return { step, prompt: null }
  const pctAt = kept.pctAt === undefined ? 0 : Math.floor(kept.pctAt / 1000)
  return {
    step,
    prompt: { at, ...(kept.pct !== undefined && pctAt > 0 ? { pct: kept.pct, pct_at: pctAt } : {}) },
  }
}

// Remove the calls of a loop ('' the main thread, else an agent's id); the main thread then has no call open
export const removeLoop = (p: Progress, loop: string, nowMs: number): void => {
  for (const [id, c] of [...p.calls]) if (c.loop === loop) p.calls.delete(id)
  if (loop === '') p.mainFree = nowMs
}

// A call closes: by its tool_use id; an id the table does not hold changes nothing
export const closeCall = (p: Progress, id: unknown, nowMs: number): void => {
  const c = typeof id === 'string' ? p.calls.get(id) : undefined
  if (c === undefined || typeof id !== 'string') return
  p.calls.delete(id)
  if (c.loop === '' && ![...p.calls.values()].some(o => o.loop === '')) p.mainFree = nowMs
}

// A subagent started (while an app asks): its type and the time. A subagent stopped: its calls and its type.
export const noteAgentStart = (p: Progress, id: string, type: unknown, nowMs: number): void => {
  p.agents.delete(id)
  p.agents.set(id, { type: stepName(type), at: nowMs })
  while (p.agents.size > STEP_AGENTS_MAX) p.agents.delete(p.agents.keys().next().value as string)
}
export const noteAgentStop = (p: Progress, id: string, nowMs: number): void => {
  if (id === '') return
  removeLoop(p, id, nowMs)
  p.agents.delete(id)
}

// No app asks: the calls, the agents, the percentage and `known` are emptied; the user's prompt's time, the last rest and
// whether a typed prompt was seen are kept
export const clearUnasked = (p: Progress): void => {
  p.calls.clear()
  p.agents.clear()
  p.known = false
  p.tasks = null
  if (p.prompt !== null) {
    delete p.prompt.pct
    delete p.prompt.pctAt
  }
}

// The session's end or a /clear: everything is cleared
export const clearAll = (p: Progress): void => {
  clearUnasked(p)
  p.prompt = null
  p.restSince = 0
  p.mainFree = 0
  p.composerSeen = false
  p.restAtEntry = false
}

// The snapshot after one change: the rest begins (restSince) or ends; when work starts again after more than REST_KEEP_MS of
// rest, the prompt is dropped (what a later delivery starts is not the user's prompt's)
export const noteSnap = (p: Progress, snap: UsageFeedSnap, nowMs: number): void => {
  if (isAtRest(snap, Math.floor(nowMs / 1000))) {
    if (p.restSince === 0) p.restSince = nowMs
  } else if (p.restSince !== 0) {
    if (p.prompt !== null && nowMs - p.restSince > REST_KEEP_MS) p.prompt = null
    p.restSince = 0
  }
}

// Whether the last snapshot noted (noteSnap) was at rest: what a main-thread classic.UserPromptSubmit hook takes at its
// entry (restAtEntry). It is read from memory, never from $.state: every get of one dispatch reads one moment, whatever
// the hooks running beside it write meanwhile, so the mod reads $.state once, for a copy that holds no snapshot yet, and
// works from its own copy after that (an update that started from a hook's earlier read would write back what another
// hook changed meanwhile: an agent its SubagentStop removed would come back as busy, with its old epoch).
// No snapshot noted yet, or one last noted while an agent was busy that has since passed the two hours: false.
export const restedAtLastSnap = (p: Progress): boolean => p.restSince !== 0

// A main prompt that did not enter (prompt.submit's result holds `drop`: a hook's refusal, a settings hook's block, the
// engine's own): no row at the door `prompt` or `command` comes to take restAtEntry, and no turn.complete writes idle (a
// plugin hook's block measured on Claude Code 2.1.345; the others reasoned). The flag is taken here, so that a later starting
// row does not find it stale; whether the session was at rest at the prompt's entry is returned, for the idle word
export const takeDropped = (p: Progress): boolean => {
  const rested = p.restAtEntry
  p.restAtEntry = false
  return rested
}

// A row the session appended, at the doors prompt, command, response and tool-result
export type Row = { door?: unknown; agentId?: unknown; origin?: unknown; message?: unknown }

const blocksOf = (e: Row): unknown[] => {
  const content = isObj(e.message) ? e.message.content : undefined
  return Array.isArray(content) ? content : []
}

// While no app asks (asked false) nothing of e.message is read: of a main row at the door `prompt` or `command` only the
// door, the origin's kind and the agent id, to keep the user's prompt's time and whether a typed prompt was seen.
export const noteRow = (p: Progress, e: Row, asked: boolean, nowMs: number): void => {
  const loop = typeof e.agentId === 'string' ? e.agentId : ''
  const main = loop === ''
  if (e.door === 'prompt' || e.door === 'command') {
    if (!main) return
    const kind = isObj(e.origin) ? e.origin.kind : undefined
    // A typed slash command that runs a turn appends its row at the door `command` with origin composer, after its
    // UserPromptSubmit and before its turn starts; one that runs no turn appends none of that origin (measured on Claude
    // Code 2.1.345, a plugin command and four that run no turn). Only that row starts the time; the door's other rows are let be
    if (e.door === 'command' && kind !== 'composer') return
    const rested = p.restAtEntry
    p.restAtEntry = false
    if (asked) p.known = true
    // The user's own Enter, Remote Control, a host's turn; unclassified (`claude -p`) only while no typed prompt has been seen
    // A row of this mod's own submit (the handoff's `go`, as if typed) starts one too; no other plugin's does
    const ownSubmit = isObj(e.origin) && kind === 'plugin' && e.origin.name === MOD_NAME && e.origin.asUser === true
    const starts = (typeof kind === 'string' && PROMPT_KINDS.includes(kind)) || (kind === 'unclassified' && !p.composerSeen) || ownSubmit
    if (kind === 'composer') p.composerSeen = true
    if (starts) {
      // A prompt that came when the session was at rest removes the main thread's calls (one typed while a turn runs does not)
      if (rested) removeLoop(p, '', nowMs)
      p.prompt = { at: nowMs }
      p.mainFree = nowMs
    }
    return
  }
  if (!asked) return
  if (e.door === 'response') {
    if (main) p.known = true
    for (const b of blocksOf(e)) {
      if (!isObj(b)) continue
      if (b.type === 'tool_use' && typeof b.id === 'string' && b.id !== '' && b.id.length <= 128) {
        const label = stepLabel(b.name, b.input)
        p.calls.delete(b.id)
        p.calls.set(b.id, { loop, tool: label.tool, detail: label.detail, at: nowMs, n: (p.serial += 1) })
        while (p.calls.size > STEP_CALLS_MAX) p.calls.delete(p.calls.keys().next().value as string)
        // A main Bash call of the shape progressCallOf reads states the prompt's percentage, as a reply's line does
        const line = main && p.prompt !== null ? progressCallOf(b.name, b.input) : null
        const pct = line === null ? null : percentOf(line)
        if (p.prompt !== null && pct !== null) {
          p.prompt.pct = pct
          p.prompt.pctAt = nowMs
        }
        // Else a main Bash call of the shape tasksCallOf reads, whose text holds a task table, sets the table as a reply's
        // does, and, while a prompt is kept, the percentage from the lines it holds; a text with no table sets neither
        const text = main && line === null ? tasksCallOf(b.name, b.input) : null
        const table = text === null ? null : tasksOf(text)
        if (text !== null && table !== null) {
          p.tasks = { text: table, at: nowMs }
          const tpct = p.prompt !== null ? percentOf(text) : null
          if (p.prompt !== null && tpct !== null) {
            p.prompt.pct = tpct
            p.prompt.pctAt = nowMs
          }
        }
      } else if (b.type === 'text' && main && typeof b.text === 'string') {
        const t = tasksOf(b.text)
        if (t !== null) p.tasks = { text: t, at: nowMs }
        const pct = p.prompt !== null ? percentOf(b.text) : null
        if (p.prompt !== null && pct !== null) {
          p.prompt.pct = pct
          p.prompt.pctAt = nowMs
        }
      }
    }
  } else if (e.door === 'tool-result') {
    for (const b of blocksOf(e)) if (isObj(b) && b.type === 'tool_result') closeCall(p, b.tool_use_id, nowMs)
  }
}
