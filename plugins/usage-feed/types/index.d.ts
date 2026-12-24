// One limit window's figure as the mod last saw it. used: the percent used. resets_at: when the window resets, in
// epoch seconds, null when Claude Code gave no time. at: when the mod first saw this figure, in epoch seconds, null when
// it cannot tell (the figure was already there at the first look of a snapshot that held no readings)
export type Reading = { used: number; resets_at: number | null; at: number | null }
// The 5-hour and the weekly window's readings; a window the mod has not seen has none
export type Readings = { five_hour?: Reading; seven_day?: Reading }

// The state this mod keeps in $.state: one snapshot per session, which a reload of the mod keeps.
export type UsageFeedSnap = {
  // Counts the messages sent for this session, so a receiver can tell a late one from a newer one
  seq: number
  // The main thread's state as "<word> <epoch seconds>", or null until the mod has seen a main-thread event
  main: string | null
  // Each subagent's state in the same form, by its id (an id outside [A-Za-z0-9]{1,64} is kept as "h" and 16 hex digits)
  agents: Record<string, string>
  effort: string | null
  title: string | null
  // The session's isInteractive from session.start, null until the mod has seen it
  interactive: boolean | null
  // Whether the main thread's last reply, at its last Stop, handed off to a new session (isHandoff); absent in snapshots
  // saved by 1.3.0 and earlier, read as false
  handoff?: boolean
  // Whether, at the main thread's last Stop, Claude Code listed background work in flight or a scheduled wake-up
  // (hasBackground); absent in snapshots saved by 1.4.1 and earlier, read as false
  background?: boolean
  // Whether the session is paused: its last turn ended with task-table rows still open, or with no Stop (an Esc, a stop from
  // the iPhone), or a stop from the iPhone stands (pausedAtStop); absent in snapshots saved by 1.22.2 and earlier, read as false
  paused?: boolean
  // Whether the session's last reply says its request is finished (doneAtStop); absent in snapshots saved by 1.27.0 and
  // earlier, read as false
  done?: boolean
  // Whether the session's last reply says its current task waits for the user (turnAtStop); absent in snapshots saved by 1.28.0
  // and earlier, read as false
  your_turn?: boolean
  // Each limit window's figure with the time the mod first saw it (nextReadings), so that a reload of the mod keeps the
  // times; absent in snapshots saved by 1.11.0 and earlier and before a session's first update, read as no readings yet
  readings?: Readings
  // Whether the task-table prompt is in this session's system prompt: set by /usage-feed-tasks on or off, or at the
  // session's start by the option tasksDefault where it was never set; absent, read as off
  tasksPrompt?: boolean
  // Whether this conversation has had a task table (set at the first send that holds one, forgotten by a clear); absent in
  // snapshots saved by 1.20.0 and earlier, read as false
  tasksHad?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'usage-feed': { snap: UsageFeedSnap }
  }
}
