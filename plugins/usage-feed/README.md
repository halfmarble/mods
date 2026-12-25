# usage-feed

A Claude Code mod that tells devTopBars (the paid macOS menu-bar app) how much of your Claude Code plan you have used
and what each of your running sessions is doing. devTopBars shows the 5-hour and weekly limits and one bar per session,
and a session's state: busy, ask (it waits for your answer; it can also be ask when another plugin's hook answers for you, below), idle, done (idle, and its last reply says your request is finished; an older devTopBars shows it as idle or wrap-up), busy-bg (its reply is done but a background shell command (a Monitor that watches a command or a WebSocket, started by the session, too), subagent,
workflow or cloud session it started is still running, or it has a wake-up scheduled; Claude Code's own housekeeping tasks do not count), handoff (idle, and its last reply hands
off to a new session), your turn (idle, and the task its last reply is on waits for you to do something; an older devTopBars shows it as paused when that task is "next" or "in progress", else as idle), paused (idle, and either its last reply shows a task table with rows still open, or you pressed Esc or stopped it from your iPhone; a devTopBars that knows this state shows it white on a dark menu bar and black on a light one, an older one as idle or wrap-up), or wrap-up (idle, not paused and not done, past 250,000 tokens of context or 16 hours, and no handoff yet: a good time to ask it
to prepare one; devTopBars decides that from the session's size, the mod sends only the handoff, paused, done and your turn). With devTopBars' switches on,
it can also take your answer to a question, an Allow or a Deny for a tool, a handoff or a command from your iPhone (below).

usage-feed is made by Halfmarble LLC and is not affiliated with, sponsored by or endorsed by Anthropic. Claude and
Claude Code are trademarks of Anthropic.

## Install

In a Claude Code session in a terminal:

```
/plugin install usage-feed --marketplace halfmarble/mods
```

From a shell:

```
claude plugin install usage-feed --marketplace halfmarble/mods
```

In the Claude desktop app: click + next to the prompt box, then Plugins, Add marketplace with `halfmarble/mods`, then
Add plugin.

If the install says that 1 or 2 userConfig options are not yet set, those are whichever of `extraBundleIds` and
`tasksDefault` (Options, below) the install did not set: each has a default and can be left so.

New sessions send from their start; a session that is already running starts after `/reload-plugins`. To remove the
mod: `claude plugin uninstall usage-feed@halfmarble`.

The mod does not run when Claude Code starts with `--safe-mode` or when its settings turn off all hooks.

## What it sends

Only to devTopBars, on your Mac, through a Unix socket inside devTopBars' own folder
(`~/Library/Containers/com.halfmarblellc.upmonitor/Data/m.sock`; the bundle ID keeps the app's earlier name).
It sends only to the app on this Mac and writes nothing to disk itself. If you turn on the app's switch to send sessions to
your iPhone, the app sends each session's name, project, model, effort, state and its agents' states, where it runs
(Terminal or the desktop app), its Terminal tab position and whether its tab is the one in front, its context, cost, duration and prompt-cache figures, your
usage limits, the name of the tool each session is using with one word about it (a program's, a file's, an agent's, a skill's or a tool server's name), the time since your prompt, a percentage the session has stated, and each waiting question with its options, or the name of the tool it asks to run (and, while "Allow or deny tools from your iPhone" is on, a request's whole command or input and its folder, below), and the session's task table (below), to your own iCloud.
When devTopBars is not running the mod's attempt is
refused at once and costs next to nothing.

For each session, about every 10 seconds and at each change:

- the session id, its name (which Claude Code may make from your first prompt), and the last part of its project
  folder (not the full path);
- the model id, the effort level, the context window use (tokens, window, percent), the cost so far and the time since
  the session started;
- the plan's 5-hour and weekly usage and when each resets, and with each figure the second the mod first saw it
  (`read_at`), so that devTopBars can show the newest of several sessions' figures. Claude Code gives a figure no
  time, so the mod notes when a figure changes; a figure that was already there when the mod first looked has no
  time until it next changes. The mod keeps the two figures and their times with the session's other state it keeps,
  where a reload of the mod finds them;
- Claude Code's version;
- the session's state (busy, waiting, idle) and that of each subagent, by the subagent's id (an id that is not
  1 to 64 letters and digits is sent as a hash), each with the second it began, and whether the session's last reply
  handed off to a new session (`handoff`), which the mod tells from Claude Code's last reply when a turn ends: a line
  ending in ":" right before a plain or text code block (the prompt to start it with) that names a new, fresh or next
  session, a session to start or one started in a folder, a start in a folder (Claude Code or `claude` opened or run in
  one included), or a prompt to start, use, paste, copy or queued (Claude Code's own input prompt, as in "Paste this at
  the prompt", does not count), and names no Terminal tab unless it names a new, fresh or next session in a folder,
  and no "without" followed by "session" in one sentence, or ends "with:" and says start, session or fresh; or, in a session where the line described under "A
  handoff started from your iPhone" (below) was printed, a reply that says to type `/clear` and then `go`; or, in a session where that hook
  queued a handoff for any folder, a reply that says to type `claude go` or `claude "go <task>"` (one for another folder counts until your next request is
  answered; from then on neither that sentence nor a code block that holds only that command does, until the mod is loaded anew). A reply that says its request
  is finished (`done`, next) is no handoff, whatever it queues or proposes: that is a new task. Only one you asked for while your request was unfinished, in a message of at most 200
  characters ("prep handoff"; only that yes or no is kept), and that was queued in the turn it came in, stays one: there "done" is about the handoff. And
  whether, when its last turn ended, Claude Code listed background work still running or a scheduled wake-up
  (`background`; only yes or no is sent, nothing of the work itself), and whether the session stopped before your
  request was done (`paused`; only yes is sent, nothing of the reply; "Paused", below), and whether the last reply says the request is
  finished (`done`; only yes is sent, nothing of the reply): a line that begins "Outcome: done", a last "Progress: 8/8
  tasks" line with every task done, or a last task table whose every row begins "done" or "dropped", and no such mark that says something is
  still open ("done, except ..." or "done, but ..." is open only when no Progress line or table counts the tasks). Your next message ends it; a turn another session or a background task started keeps it unless its reply
  has a mark of its own; and whether the task its last reply is on waits for you (`your_turn`; only yes is sent, nothing of the reply; "Your turn", below);
- whether the session is interactive (a `claude -p` run is not; a background session that Claude Code's daemon
  runs is, and the mod tells one from `CLAUDE_CODE_SESSION_KIND` being `bg`);
- where the session runs (`surface`): `terminal`, `desktop` (the Claude desktop app) or `daemon` (a
  background session that Claude Code's daemon runs), from
  `CLAUDE_CODE_ENTRYPOINT` or, where that does not say, the session's surfaces; none for a `claude -p` run;
- for a session in Apple's Terminal only, whether its Terminal tab is the one in front of you (`focus`: `focused` or
  `blurred`; another app in front reads `blurred`), as Claude Code reports it. A session in tmux or in another
  terminal program, a desktop session and a `claude -p` run send none. Claude Code says nothing about it until the tab
  first gains or loses focus, so once, after devTopBars first answers the session, the mod asks Terminal which tab is
  selected (below, under "A click on a session's row");
- while the session or one of its subagents waits for you (`ask`, and `agent_asks` by the subagent's id, eight at most;
  they can also be sent when another plugin's hook answers for you, below): for a question, each question (four at most,
  2,000 UTF-16 code units each, an emoji counting two, or 300 for a devTopBars that has not said it takes more, as
  described below), its options' labels (four at most, 80 characters each) and whether it takes several answers, but
  not its header or the options' descriptions; for a permission, the name of the tool only (80 characters at most),
  never its command or anything else of its input, with the one exception of the next item but one. It is kept in the mod's memory only, never on disk, and is cleared
  once the session or subagent no longer waits, or, for a tool you allow, once that tool has finished;
- for the main session's question that can be answered from your iPhone (below), and only to a devTopBars that said
  `"asks": 3`, an id of 16 hex digits the mod makes for that question; it is kept in the mod's memory only;
- for the main session's tool request that can be allowed or denied from your iPhone (below), and only to a devTopBars
  that said `"asks": 4`, which it does only while its switch "Allow or deny tools from your iPhone" is on: what an Allow
  would approve, whole (a shell command, or the tool's whole input: at most 2,000 UTF-16 code units, never cut), the
  folder it would run in, and an id of 16 hex digits the mod makes for that request. A command can hold a password or a
  token: with that switch off, and for every request that cannot be answered from the phone, the tool's name is all
  that is sent, with one exception: the mod learns that the switch went off from devTopBars' next reply, so one update
  sent before that can still carry the three, and devTopBars drops them as they arrive. The three are kept in the
  mod's memory only;
- while a session offers a handoff that can be started from your iPhone (below), and only to a devTopBars that said
  `"hand": 1`, which it does only while its switch "Hand off sessions from your iPhone" is on: an id of 16 hex digits
  the mod makes for that offer (`hid`). It is kept in the mod's memory only. No text of a reply or of a tool's output
  is sent with it;
- while the session can take a command from your iPhone (below), and only to a devTopBars that said `"cmds": 1`, which it
  does only while its switch "Send commands from your iPhone" is on: an id of 16 hex digits the mod makes for the
  command it would take now (`cid`), the id of the last command it acted on (`cdone`), and a number whose bits say
  that a `pause` command holds the session (1, never set since 1.16.0 dropped that command; not the `paused` above), that a command of the mod's own has not finished (2), that Remote Control is on
  (4) or that the session is stopped (8) (`cflags`, sent while it is not 0). They are kept in the
  mod's memory only, but for the debug line about a refused command ("Commands from your iPhone", below);
- whether the mod can read Terminal's tab titles (`reads_tabs`, below) and whether it can run an update (`can_update`, in
  Updates, below);
- the mod's version, the message format's version, a sequence number and the time the message was made.

It sends no prompt text, no transcript and no file contents; the one piece of a reply's text it sends is the session's task table (below). While the app asks for it (its switch "Send sessions to your iPhone" is on), it also sends, for the call a session runs now, the tool's name and one checked word: a command's program name, a file's name without its folder, an agent's type, a skill's name or a tool server's name. Of that call it never sends a command's text, a file's path or contents, a search pattern, an address or a prompt. When a session waits for you, it sends the question and
its options, or the name of the tool it asks to run, and clears them once you answer, or, for a tool you allow, once that
tool has finished. It sends a question and its options, or a tool's name, as soon as Claude Code asks for your answer or
your permission, so when another plugin's hook answers that request for you, they can be sent too, until one of that
session's or subagent's tools finishes or its turn ends. It reads Claude's last reply when a turn ends for six things only: whether it gives a new session's prompt; whether it says to type `/clear` and then `go`; since 1.28.0, whether it says to type `claude go` or `claude "go <task>"`; since 1.24.0, whether its last task table has a row still open ("Paused", below); and, since 1.28.0, whether an Outcome line, its last Progress line or that table says the request is finished or still open; and, since 1.29.0, whether that table says its current task waits for you ("Your turn", below). When a session is started from a saved conversation (`claude --resume`, `/restart`, `/resume`), it reads that conversation's newest messages once, for the same six things ("After a restart", below). It keeps only the yes or no of each (for the last three also that there is none), nothing of the reply's text. While the app asks, it also reads each reply for a line that starts with a percentage and a count, or with the word "Progress" and holds a count and a percentage, and keeps that number only. While the app asks, it also reads, for the same kind of line, the whole command of a Bash call the main session makes when that command is only `echo '<line>'` or `echo "<line>"` on one line, and keeps that number only (since 1.19.0). While an app asks for it (`"tasks":1`), it also keeps the last task table a reply holds, the `| # | Task | State | Time left ... |` table and its Progress line, at most 40 rows and 4,000 characters, and sends that text with each update; devTopBars saves it encrypted to your own iCloud ("The task table", below). Since 1.20.0 it also reads, while an app asks, the whole command of a Bash call the main session makes when that command is only `echo '<text>'` or `echo "<text>"`, the text over several lines, at most 8,000 characters in all: from it, it keeps only the task table, as from a reply, and the percentage of that table's Progress line, nothing else of the command. When such a call raises a permission question, the whole command goes to your iPhone as the question's text, as it does for any Bash call. It reads the output of each Bash call the main session makes for two lines, each standing on a line of its own: "To load it in this terminal: `/clear`, then `go`." and, since 1.28.0, "queued <path>.md (<n> characters)"; it keeps only whether each was there, never the output or the path. When you type `/usage-feed-tasks on`, it reads the conversation's messages once, only to tell whether the conversation has made a request yet (a reply of Claude's, or a message that is not a local command's), and keeps nothing of them, not even that answer (since 1.20.0). When a session ends it sends one message saying so.

### The current step and the time spent

Only while devTopBars asks for it, which it does with `"steps": 1` in its reply to the mod's update (its switch "Send sessions
to your iPhone" is on), each update also carries, inside `state`, after the keys above, two more:

- `step`: what the session does now. Either a tool call (`k` is `tool`: the tool's name, `tool`, and one checked word,
  `detail`: the program a Bash command starts with, a file's name without its folder, a skill's name, the agent type of an Agent call, or the
  tool server's name of an MCP tool; with an agent's call, `agent` is the agent's type), or an agent at work (`k` is `agent`), or the
  model thinking or writing its reply (`k` is `model`). `more` counts the other calls open (for an agent at work, the other agents at work) and `at` is the second the call,
  the agent or the thinking began. The main thread's call comes first; while only agents work, the call of an agent that
  has one open longest; a session that waits at a question or a permission has none.
- `prompt`: the second your prompt came (`at`) and, when the session stated in a reply, or in a main-session Bash call
  that is only `echo` of the line (since 1.19.0) or only `echo` of a task table with its Progress line over several
  lines (since 1.20.0; "The task table"), a line that starts with a whole
  percentage and holds a count ("40% - 2/5"), or one that starts with the word "Progress" and holds a count
  ("Progress: 3/8 tasks (38%)"), whose first whole percentage marked "overall" or "of the request" is taken, else its
  first, 0 to 100, that number (`pct`) and the second it was stated (`pct_at`). A prompt is
  your own typed prompt, a slash command you type that runs a turn (since 1.15.0, measured in a terminal on Claude Code
  2.1.345 with a plugin's command; one that runs none, such as `/model` or `/clear`, starts none), a `claude -p` prompt, or Remote Control's or a host's; it is kept across the short rests between an agent's stop and the
  next turn, is not sent while the session is at rest (the main thread idle, no agent at work or waiting, no background work marked; an agent at work for more than two hours is not counted), and is dropped
  when work starts after the session has been at rest for more than 60 seconds.

The command's program name is the first word of its first line after any `NAME=value` words, `cd dir &&`, `set ...;` and
wrappers such as `sudo`, `env` or `time`; a command with a quote, a backquote, a backslash, `$`, a parenthesis or a brace, or a character other than a printable ASCII one (a no-break space, say), in
the words the mod has to read gives no word, and nothing else of a command is read for the step (a stated percentage is read from a command only as said above, from an `echo` of one line). The word it takes is made of letters, digits, ".", "_", "+", "-", "/" and "~" alone: a word that holds a redirect, a pipe, "&&" or an address gives no word either. Nothing of this is written to disk or to
a log: the mod keeps it in its memory only, and while devTopBars does not ask it keeps none of it but the time of your prompt,
of the session's last rest and of the main thread's last free moment, and whether you have typed a prompt in the session
and whether the session was at rest when you sent your last prompt. Every update, asked or not, says
`"reply_max": 128`, the longest reply the mod reads (64 bytes before 1.10.0), so that a devTopBars writes the longer reply
that holds `"steps"` only to a mod that reads it.

Four limits:

- In a `claude -p` session an agent's open call is shown first, before "thinking", also while its main thread thinks,
  because nothing tells a main thread that waits for its agents from one that thinks.
- A message typed while a turn runs does not start the time spent again; it goes on from the prompt before it.
- The time spent runs on while a background command, a Monitor or a scheduled wake-up stands, for a session left on a loop
  until your next prompt.
- A compaction changes neither the step nor the time spent.

### Long questions

The mod keeps a question up to 2,000 UTF-16 code units (an emoji counts two) and cuts a longer one, ending it with
"…", never through the middle of a character's pair of units. It sends all of that only to a devTopBars that has said
it takes it: its reply to the mod's update then says `"asks": 2` (or a larger whole number). Until a reply says so, and
after any reply that does not (a missing field, any other value, an error, a refusal or no answer), the mod sends that
devTopBars each question cut to 300 code units and keeps the message under 16,000 bytes, as earlier versions of the mod
did, so an older devTopBars loses nothing it could read. A devTopBars that takes the longer text allows a message of up
to 64,000 bytes. The mod keeps one answer per devTopBars, so with extra bundle IDs set, each gets the text its own reply
asked for. A question that is waiting when a devTopBars first says it takes more is sent to it again at once, whole.
One case differs: while the mod waits for your answer from your iPhone (below), an update that got an error, a refusal
or no answer does not shorten the next one: for as long as the waiting lasts, that devTopBars still gets the question
whole.

A message that is still over its limit is shortened in this order, until it fits: the task table is left out; the tab
titles are left out; the subagents' questions are cut to 300 code units; the subagents' asks are left out; the main session's questions are cut to
one shared length, the longest that fits; last, its questions are sent empty. A permission's tool name is never cut
beyond its 80 characters. The text of a tool request that can be answered from your iPhone is never cut either: where
the message is still over its limit without the subagents' asks, that text, its folder and its id are left out together
and the tool's name stays.

### Terminal's tab titles

Only while devTopBars asks for it, the mod reads the titles of Terminal's tabs, so that devTopBars can list your sessions
in the order of Terminal's tab bar. devTopBars asks only when its switch "Sessions in Terminal's tab order" (in its
"Usage feed setup" window, which Settings' button "Usage feed setup…" opens; off by default) is on, and then of one
session at a time: the one whose tab opened first. It asks in the reply to the mod's own update, `{"tabs":true}`;
every other reply says nothing about tabs (`{}`, or other fields only, such as `"wait": true` and `"asks": 2`, above), and a session that is not asked reads nothing. Every update says `"reads_tabs": true`, so
that devTopBars knows which sessions can be asked.

While asked, the mod runs `/usr/bin/osascript` about every 2 seconds, with a 1.5 second limit, one run at a time, and
asks System Events for the title of each tab of each Terminal window and, when it finds no window, whether Terminal is
the app in front. When devTopBars stops asking, the reading stops and
is forgotten.

From each title the mod keeps only two things, and sends only those: `n`, the session name the title shows, and `f`, the
last part of the folder the title shows (the title's first part whole when it holds no `/`, as in a one-tab window).
A tab whose title does not show Claude Code's status mark is not sent at all.
For example, these titles:

```
~/work/alpha — ✳ alpha:fix_parser — claude
~/work/beta — ◐ beta:write_tests — claude
~/work/alpha — zsh — 80×24
```

are sent, in the asked session's updates, as:

```
"tabs": {"read_at": 1792700000, "windows": [[{"n": "alpha:fix_parser", "f": "alpha"}, {"n": "beta:write_tests", "f": "beta"}]]}
```

`read_at` is the time of the read, in seconds; `windows` lists each window's tabs, left to right. The third title is not
a Claude Code tab and is not sent. Names and folder names are cut to 80 UTF-16 code units (an emoji counts two), never
through the middle of a character's pair of units, and at most 16 windows and 48 tabs
are sent; an update that would pass its size limit (16,000 bytes, or 64,000 for a devTopBars that takes long questions,
above) with the tabs goes without them. A read that finds no Terminal window
on the current desktop keeps the last reading. When two reads in a row find none although Terminal is the app in front,
the last reading is sent with `"empty": true`, which tells devTopBars that Terminal's tabs are no longer being followed, until a read
finds a window again:

```
"tabs": {"read_at": 1792700000, "windows": [[{"n": "alpha:fix_parser", "f": "alpha"}]], "empty": true}
```

When a read fails, `tabs` says so instead of windows; after a refusal or a timeout, the next reads come every 30 seconds
until one works:

```
"tabs": {"read_at": 1792700000, "refused": "accessibility"}
"tabs": {"read_at": 1792700000, "refused": "automation"}
"tabs": {"read_at": 1792700000, "failed": "timeout"}
"tabs": {"read_at": 1792700000, "windows": [[{"n": "alpha:fix_parser", "f": "alpha"}]], "stalled": "timeout"}
```

`accessibility` means Terminal's switch is off in System Settings > Privacy & Security > Device Control and Data Access;
`automation` means Terminal may not control System Events; `failed` is a read that timed out or could not run, sent only
before any read has worked (`error` is the other word); `stalled` is sent beside the last good windows while reads time
out, as when another app's permission prompt for System Events is open.

What it needs: Terminal's switch in Device Control and Data Access, and, the first time, the answer Allow to macOS's
question whether Terminal may control System Events. Without them the sessions are listed in the order their tabs were
opened and nothing else changes. A title is never logged, never written to disk and never sent whole; the reading is kept
in the session's memory only, and, like everything the mod sends, it goes only to devTopBars on your Mac.

### A click on a session's row

When devTopBars' reply to a session's update says `"wait":true`, that session's mod keeps one `GET /v1/wait` open to
devTopBars, which answers `{}` after about 25 seconds (the mod then asks again) or `{"select":true}` when you click that
session's row in devTopBars' panel. On `{"select":true}` the mod brings that session's Terminal tab to the front. A
refusal, an error, no answer, or an empty answer within a second of asking (devTopBars holding too many waits) ends the
waiting until a later reply says `"wait":true` again, and never sooner than 10 seconds after.

It works only in Terminal. Once, on the first send that needs it, in any session, Terminal or not (devTopBars' first
answer to a session that runs in a terminal, a reply that says `"wait":true` or `"cmds": 1`, or a handoff to offer), the
mod runs

```
/bin/sh -c 'printf "%s %s\n" "$TERM_PROGRAM" "$(ps -o tty= -p $PPID)"'
```

with a 1.5 second limit: the parent of that shell is the Claude Code process, so this gives the program it runs in and
its tty. Only when the program is exactly `Apple_Terminal` and the tty is `ttys` and one to four digits is the tty kept,
in the session's memory; otherwise the mod never waits. On a click it runs `/usr/bin/osascript` with a script that tells
Terminal to bring forward the window whose tab has that tty and to activate (3 second limit):

```
tell application "Terminal"
  repeat with w in windows
    if tty of tab 1 of w is "/dev/ttys007" then
      set index of w to 1
      activate
      return "ok"
    end if
  end repeat
  return "none"
end tell
```

The tty is the only input of the script, and only after the check above. The result is dropped; no title or tty is
logged, stored or sent. The first run may make macOS ask whether Terminal's child may control Terminal.

The same tty tells which tab is in front. Claude Code reports when a session's tab gains or loses focus, but says
nothing until the first change. So once, when devTopBars first answers and Claude Code has not yet said, a session
whose tty was kept runs `/usr/bin/osascript` with this script (1.5 second limit):

```
tell application "Terminal" to get {frontmost, tty of selected tab of front window}
```

Only the answer `true` with this session's own tty counts as in front; `false`, or another tab's tty, counts as not in front; any other answer, an error or no answer sends nothing until Claude Code first reports a change. From the first report on, only Claude
Code's word is sent. The script takes no input. Its answer is kept in the session's memory as one word, never logged,
stored or sent in any other form. This run, too, may make macOS ask whether Terminal's child may control Terminal.

### A handoff started from your iPhone

This is for a setup in which a hook of your own queues the next session's prompt, prints the line "To load it in this
terminal: `/clear`, then `go`." when it does, and answers a first message of `go` in a cleared session by loading that
prompt. Without such a hook no button is ever offered, and nothing in this section changes what a session does.

In a session whose main thread ran a Bash call that printed that line on a line of its own, a reply that names
`/clear` and then `go` in one sentence that is not negated, whatever else the sentence says, reads as a handoff unless it says its
request is finished, and the mod makes an id of 16 hex digits for it. Any prompt ends the offer while its turn runs. After a turn that another
agent's or another session's message, a background task's notice or a Notify from your iPhone started, the handoff is offered again, under a new
id; after a turn you started, or a question or tool request of the main thread in any turn, it is not. The id is
offered only while the session is idle, with no background work and no question or tool request open (the main
thread's or a subagent's), only in Apple's Terminal (the same check as for a click on a session's row, above) and
with Claude Code 2.1.339 or later. It is sent only to a devTopBars that said
`"hand": 1`, which it does only while its switch "Hand off sessions from your iPhone" is on.

When you tap the button on your iPhone, devTopBars answers that session's `GET /v1/wait` with `{"handoff":"<the id>"}`.
Only if that is the id the mod holds and the offer still stands, the mod takes the id out of its memory, clears the
conversation and then submits the one word `go`, as if you had typed `/clear` and then `go`. The word is a constant in
the mod's source: nothing from devTopBars, from the network or from a reply is ever submitted. An id acts once.

The mod does not check what is queued, so what `go` loads is your hook's choice. With nothing queued for the session,
the conversation is cleared and Claude Code gets the word `go` alone. The cleared conversation stays saved, and
`/resume` brings it back.

### Commands from your iPhone

Since 1.14.0, devTopBars can pass a command from a button on your iPhone to one session, when its switch
"Send commands from your iPhone" is on (off by default; it needs "Answer questions from your iPhone", which needs the
switch that sends your sessions to your iPhone) and
the session runs in Apple's Terminal (the same check as for a click on a session's row, above) on Claude Code 2.1.341
or later. devTopBars says so in its reply to the mod's update with `"cmds": 1`.

**Only a word and an id travel.** devTopBars answers the session's `GET /v1/wait` with
`{"cmd":"<word>","id":"<the id>"}`: those two keys, the word one of the five below, the id 16 lowercase hex digits.
Since 1.16.0 the words are these five; the other seven that devTopBars once sent are refused.
Any other reply is refused whole. What the mod then submits or runs is a constant in its source: nothing from
devTopBars, from the network or from a reply is ever submitted. The words, and what each does:

- `stop`: aborts the turn that runs, then, once two seconds have passed with no new turn begun and none still running
  (ten at most), submits a prompt that asks the session to stop any background command it started in that turn and to
  wait until told `continue`. Aborting a turn ends the turn but leaves a command that was running to carry on in the
  background, which is why the prompt asks the session to stop it. Until the stop prompt's own turn begins, the mod also
  aborts any other turn of the main thread that begins (a subagent's is let be): when that command ends soon after the
  abort, its notice would begin a turn in which the session carries on with the task. A turn still running when two
  seconds are up is aborted again. While only background work is listed and no turn runs, the prompt alone is
  submitted, under the same watch. The watch ends at the latest twenty seconds after the stop. If you send a prompt
  of your own before the stop prompt is sent (typed at the Mac, or by Remote Control or another client), the watch ends,
  your turn runs, and the stop prompt is not sent.
- `continue` submits the word `continue`; it is accepted only while no turn runs, and it ends a stop's hold.
- `quiet`: submits a prompt that asks the session not to send you push notifications until told otherwise; the
  session decides whether it obeys, and nothing in the mod blocks a tool call. `notify` submits the opposite.
- `remote` runs the slash command `/remote-control`.

Every prompt is submitted as the user's (`asUser`); while a turn runs it enters that turn at its next step, and at
idle it starts a turn of its own.

**An id acts once, and only where the word fits.** The id is made by the mod, offered in `cid` while the session is
interactive, in a terminal, with no question or tool request open (the main thread's or a subagent's), and replaced
at the start and at the end of each main turn, when the main thread asks a question or asks to run a tool, at a clear,
and when a command arrives (whether or not it acts). A tool call that asks nothing, or a subagent that asks nothing,
does not replace it; while a subagent's question or tool request is open none is offered, and a new one is made after it.
So a tap made in one turn does nothing in the next. When a word arrives with the id held, the mod checks it again
against the session as it stands: no question or tool request of the main thread open; and for each word whether a turn
runs or background work is listed, whether the session is stopped, and whether another command of the mod's
own is still pending. `stop` is the one word that passes while another is pending (except another `stop`).
A word that does not fit is dropped, the id spent, and `cdone` is left as it was; one that acts sets `cdone`
to its id. Where a prompt or command is submitted, the mod does not wait for it: the next command can arrive at once.
`remote` is accepted once: the mod notes that Remote Control is on when its own `/remote-control` ends, or when a
`/remote-control` is typed in the session, and never runs it a second time, since a second one opens a dialog that
waits for someone at the Mac.

**A stop holds the session.** After `stop` the mod accepts only `continue` (while no turn runs), `stop` (while something still runs)
and `notify`, until the hold ends. A hold ends with `continue`, at a clear, at the session's end, or when you type a prompt at the Mac yourself. A message
from another session, a background task's notice and any other kind of prompt keep it. A hold lasts only as long as the
model keeps to the prompt; it is the mod's own record that the session was told to wait, not something Claude Code
enforces.

The id, the hold and the marks are kept in the mod's memory, and a reload of the mod forgets them. The mod writes no
log line for a word that acts. Since 1.16.0, when one of the five words is refused, because its id is not the one the
mod holds or because the word does not fit the session, the mod gives Claude Code's debug log one line. It names the
word and the id, and then either the id the mod holds (or that it holds none), or what the mod checked: whether a turn
runs, whether background work is listed, whether a question or tool request of the main thread is open, the hold,
whether Remote Control is on, and the earlier word still pending, if any. It holds no text of a prompt, a reply, a
question or a shell command. Claude Code writes that log to disk only while its debug logging is on (`--debug`, or
`/debug` in a session). A reloaded mod does not know a turn that was already running, so until the next turn begins it
refuses `stop` unless background work is listed.

## Updates

devTopBars can tell you that a newer usage-feed exists and ask whether to update it. Only when you answer Update, devTopBars
sends one session at a time, at most three, a token (16 hex digits) in the reply to that session's own update, and that session's mod runs two
commands, one after the other, each with a 120 second limit:

```
claude plugin marketplace update halfmarble --json
claude plugin update usage-feed@halfmarble --json
```

The second runs only if the first did not fail. The commands fetch from the `halfmarble` marketplace (GitHub) and
change your Claude Code plugin files the way running them yourself does: the first refreshes the `halfmarble` marketplace's
copy if Claude Code knows that marketplace, the second changes only the installed usage-feed.
The mod runs them at most once per token and never two at once, outside the hooks, so a slow update delays no event and
no message. It needs the mod to be installed from the `halfmarble` marketplace (the install above); a copy from another
marketplace, or `claude` not on your PATH, ends as a failure, reported as below, and that plugin is not changed.

Of the commands' output the mod keeps only a result and sends it, in every update until the session ends, as
`update_result`:

```
"update_result": {"token": "0123456789abcdef", "outcome": "updated", "old_version": "1.2.0", "new_version": "1.2.1"}
```

`outcome` is `updated`, `up_to_date` or `failed`. The versions (`1.2.3` form, at most 32 bytes) come with the first two;
`failure_code` (lowercase letters and `_`, at most 32 bytes) comes with `failed`: the update command's own code, such as
`not_found`, or `marketplace_` and the marketplace command's code, `unreadable` for output the mod could not read,
`timeout` for a command past its limit, `not_started` for one that could not run. A field that does not fit these forms
is left out. No other text of the output is stored, sent or logged. A session that already runs keeps its old version
until you restart it; the update takes effect in new sessions and after a restart.

Apart from the handoff in "A handoff started from your iPhone" above, the commands in "Commands from your iPhone" above
and the two cases in "Answering a question from your iPhone" and "Allowing or denying a tool from your iPhone" below,
the mod only observes: it passes every event on as it received it and never answers a permission or changes a prompt.
The one other exception is the block that `/usage-feed-tasks on` adds to the system prompt ("The task table", below).
It reads and writes no file itself, and calls only `$.session`, `$.http`, `$.clock`, `$.state`, `$.env`,
`$.command.register` for `/usage-feed-tasks`, `$.prompt.submit` for the handoff's `go` and for a command's prompt, `$.turn.abort` and `$.command.run` for a command,
and, for the tab titles, the update, the click, the tab in front and the handoff's and the commands' Terminal checks
above, `$.process.run`, and, since 1.16.0, `$.ui.log` for the one debug line about a refused command ("Commands from your
iPhone" above). It also listens to the prompts and slash commands of the session, reading only whether a prompt asks for a handoff (since 1.31.0), a prompt's or a
slash command's origin kind (to end a hold when you type, since 1.24.0 to tell whether a turn is yours, for "Paused" below, and, since 1.15.0, to start the time spent at a slash command
you type that runs a turn), whether a prompt entered (since 1.15.0; never the reason Claude Code gives when it did not),
and whether a slash command is `/remote-control`, and, while a stop's guard is up (up to
20 seconds after a stop from your iPhone), whether the text that starts a turn of the main thread holds the stop's own
prompt, and, since 1.24.0, at every turn of the main thread, whether that text is the mod's own Notify ON or OFF prompt;
it compares that text and keeps, sends and logs none of it. Since 1.24.0 it also reads the reason Claude Code gives for a
main turn's end, only to tell an API error or a refusal from an Esc.

## Answering a question from your iPhone

Since 1.8.0 the mod's permission-request hook can answer one kind of request: a question Claude Code asks you with its
question tool (AskUserQuestion), with the options you tapped on your iPhone. It does so only when all of these hold:

- the question is the main session's own, not a subagent's;
- the session runs in a terminal (`surface` is `terminal`, above) on Claude Code 2.1.337 or later;
- devTopBars' switch "Answer questions from your iPhone" is on (off by default; it needs the switch that sends your
  sessions to your iPhone), and devTopBars says so in its reply to the mod's update with `"asks": 3`;
- every question has a non-empty text and one to four options, each with a non-empty text label, there are at most four questions, no two questions
  have the same text, and a question that takes several answers has no option whose label contains a comma and a space.

No free text is ever answered: only the options of a question. A permission to run a tool is answered only as the
next section says.

The hook first lets the hooks beneath it run, as usual. If one of them answered, the mod does not wait, and takes the
id off the question in what it sends next. If none of them answered, it asks devTopBars for your answer with
`GET /v1/answer/<id>`, where `<id>` is 16 hex digits the mod makes for that question (it sends the id to devTopBars with
the question, and only to a devTopBars that said `"asks": 3`). devTopBars holds each request up to 25 seconds and
answers `{}` (the mod asks again), `{"gone":true}` (devTopBars no longer takes an answer for that question) or
`{"pick":[[1],[0,2]]}`, one list of option numbers for each question. The mod waits like this for as long as the
question is open and for two hours at most. A refusal, an error, a reply it cannot read, `{"gone":true}` or an empty
`{}` that comes back within a second, from every devTopBars it asks, ends the waiting (one that answers so is no longer
asked, and the others still are). When the waiting ends like this, or after the two hours, while
the question is still open, the mod takes the id off the question in what it sends next, so that devTopBars stops
offering the question for an answer; it can still be answered in the terminal.

While the mod waits, every update it sends to that devTopBars carries the question with its id, also after an update
that got an error, a refusal or no answer: one update that fails does not end the waiting. Only a reply from that
devTopBars that no longer says `"asks": 3` takes the id off the next update.

- **The terminal stays usable and the first answer wins.** Claude Code shows its own question dialog the whole time. If
  you answer there, that answer is used, and the mod stops waiting when the question's tool finishes or fails, the
  turn ends (an Escape included), the session ends, or a new question comes. An answer from the phone that arrives after
  that is dropped and never used.
- **Only option numbers travel from the phone.** The mod maps them back to the labels of the question's own options, as
  Claude Code gave them to the mod (not the cut texts it sent to devTopBars, which are shorter), and returns them as
  that question's answers. A pick that does not fit the question (a wrong number of questions or picks, a number out of
  range, picks out of order or repeated) is not used, and the question stays with the terminal.
- It adds no file, no setting and no other network use: the same socket as above.

## Allowing or denying a tool from your iPhone

Since 1.9.0 the same hook can answer a second kind of request: Claude Code asking your permission to run a tool, with
the Allow or the Deny you sent from your iPhone. It does so only when all of these hold:

- the request is the main session's own, not a subagent's (while a hook waits on a subagent's request Claude Code shows
  no dialog on your Mac, so there the answer stays with the Mac);
- the session runs in a terminal on Claude Code 2.1.337 or later;
- devTopBars' switch "Allow or deny tools from your iPhone" is on (off by default; it needs "Answer questions from your
  iPhone"), and devTopBars says so in its reply to the mod's update with `"asks": 4`;
- the tool is `Bash`, `Write` or `Edit`. Every other tool, and always `ExitPlanMode` and `EnterPlanMode`, stays with the
  dialog on your Mac, and so does a request whose input is empty or is not an object;
- everything an Allow would approve can be shown whole: at most 2,000 UTF-16 code units, the folder at most 300, and the
  text shown and the folder hold none of these kinds of character: a control character (a newline and a tab are allowed
  in the text shown, never in the folder), a format character, a line or paragraph separator, right-to-left text, half
  of a surrogate pair, a space other than the plain one (such as a no-break, narrow no-break or ideographic space), the
  four Hangul fillers, the Braille pattern blank, the object replacement character, or a character that Unicode marks as
  default-ignorable, which a screen is meant to show as nothing. The variation selectors are among those, so a request
  with an emoji that carries one (a warning sign followed by U+FE0F, say) stays on your Mac. Where the text shown is the
  input as JSON (a `Write`, an `Edit`, or a `Bash` request with any key but its command and its description), JSON
  writes a control character from U+0000 to U+001F, and half of a surrogate pair, as an escape (`\u001b`, say), so one
  of those inside the input does not keep the request on your Mac. A request that fails any of these is sent by its
  tool's name only and cannot be answered from the phone.

The phone shows, for a `Bash` request that holds nothing but a command (and its description), the command, as it is;
for any other, the tool's whole input as JSON; and the folder the tool would run in.

The waiting is the question's (above): the hooks beneath run first and their answer stands; then
`GET /v1/answer/<id>` to a devTopBars that said `"asks": 4`, held up to 25 seconds each, for two hours at most. The
answers are `{"allow":true}` and `{"allow":false}`.

- **Allow approves this one call and nothing else.** The mod returns `allow` with no changed input, no rule and no
  mode: the next request asks again. There is no "always allow" from the phone.
- **Deny** returns `deny` with the message "Denied from the phone. Do not do this another way; if it is needed, say
  so." The tool does not run and the session goes on with what does not need it.
- **The id names one request**, not a command: the same command asked again has another id, and an answer is used only
  for the request it was fetched for.
- **The terminal stays usable and an answer there wins.** A No or an Escape there ends the turn and the waiting. After
  a Yes there, nothing tells the mod until the tool has finished or failed; the waiting ends then, by the tool's name
  and input. An answer from the phone that arrives after that is not used.
- **A failure never allows.** A refusal, an error, a reply the mod cannot read, `{"gone":true}`, an empty `{}` within a
  second, or an answer of the other kind (a question's pick), from every devTopBars it asks, ends the waiting and leaves the request to the dialog on
  your Mac; the text, the folder and the id then leave what the mod sends next.
- A devTopBars that says `"asks": 3` or less is never sent the text, the folder or the id, and is never asked for an
  answer to a tool request.


## The task table

- **The key**: an app whose reply to an update says `"tasks":1` (after `"steps":1`) is sent `state.tasks`, last in
  `state`: `{"text": "<Markdown>", "at": <epoch seconds>}`, in every update while the session has one. `text` is the bold
  Progress line (its `**` marks kept) if one stands within 12 lines above the table, the header, the separator and the
  rows, joined by `\n`: at most 40 body rows (past that, rows 1-39 and a row `| … | <n> more rows | | |`) and 4,000
  UTF-16 units, whole rows dropped from the end. A `\r` is removed, a tab becomes a space, and every other control or
  invisible character but the newline, and any right-to-left text, is removed. `at` is when the table was read. It is kept after the session comes
  to rest, replaced by a later table, and forgotten by a clear or the session's end. A table in a subagent's reply is not
  read. When a body is over its limit, `tasks` is the first thing left out.
- **Whether it is on** (since 1.21.0): until the conversation has had a table, the same app is also sent
  `state.tasks_on`, `true` while `/usage-feed-tasks on` is set in the session and `false` otherwise, in every update,
  right before `tasks`, so that it can tell a session that has the setting off from one that has it on and has written
  no table yet. Once the mod has held a table at a send, the key is left out until a clear or a resume, even after the
  table is emptied (no app asking any more, a reload of the mod, a body over its limit): the snapshot keeps that a table
  was had. It is also left
  out where the engine refused the command's name. devTopSessions shows, where a session's table would be, a line that
  says how to turn it on, only while the key says `false` and the session has no table.
- **The table as a call** (since 1.20.0): a main-session Bash call whose whole command is `echo '<text>'` or
  `echo "<text>"`, the text over any number of lines, is read as a reply's text is: the table found in it is kept and
  sent as above, and while a prompt is running the Progress line above that table also sets `state.prompt.pct`. Only
  spaces, tabs, carriage returns and newlines may stand before `echo` or after the closing quote; the text holds no quote of either kind,
  no `$`, backtick or backslash, and the command is at most 8,000 characters. Any other command, a call with no table in
  it, and a subagent's call are not read for it. The later of a call's table and a reply's table wins.
- **`/usage-feed-tasks on | off`**: `on` gives Claude a block of about 5,250 characters (roughly 1,300 to 1,900 tokens,
  an estimate, not measured); the block asks Claude to number its tasks and to report with the table when it finishes a
  task, when it stops to wait, and when it is asked where it is; while a turn goes on, to state its progress at each
  10% step as a Bash call `echo 'Progress: <done>/<total> tasks (<percent>%)'` (see 1.19.0 under "Changes"); and to send
  the table itself as such a call over several lines when a new task begins, at each task boundary, and as its last call
  before the reply that ends its turn (see 1.20.0). While the setting is on, the mod adds the block to the system
  prompt. Claude Code keeps a conversation's system prompt as it was first sent, and sends a changed one only after a
  compaction or in a new conversation, such as after `/clear` (Claude Code's mod documentation). So `on` reads the
  conversation's messages, as Claude Code lists them to the mod: once the conversation has made a request (it holds a
  reply of Claude's, a prompt, or the summary a compaction left), `on` also sends the block with the command's answer,
  so that Claude has it at once; that copy stays in the conversation, part of every later request until the
  conversation is compacted, and from then on the system prompt carries the block. This holds after
  `claude --continue` (tried), and by the same reading of the conversation after `claude --resume`, `/resume`, a
  branch or a reload of the mod (not tried); after a rewind to before the first prompt, `on` sends only its note, as in
  a new conversation, and the block then goes out only if Claude Code sends the system prompt anew there (not tried). In a new
  conversation before its first prompt, or after `/clear` and before the next prompt, `on` sends only its one-line
  note, and the block goes out in the system prompt with the next request. The block can be sent twice: each repeat
  `on` after the conversation's first request sends one more copy; an `on` after a compaction, a resume, a branch or a rewind may add a copy beside the one in
  the system prompt until the next compaction; and so may an `on` after a prompt that was stopped before Claude
  answered, or one where Claude Code does not let the mod read the conversation. `off` tells Claude to follow none of the block's
  instructions and to send no table or progress calls for it, and takes the block out of the system prompt from the next
  compaction or `/clear`; it cannot take back a copy already sent in the conversation.
  The setting is per session and is off in a new one, unless the option `tasksDefault` is `on` (Options): then each
  session but a scripted run (`claude -p`, or a session started through the Agent SDK) starts with it on, set before the
  session's first prompt, so the block goes out in the system prompt with the first request, as when `on` is typed
  before it; `off` typed in a session keeps that session off, a clear included (a resume in a new process not tried). A
  resumed conversation that never had the setting is set on too (not tried), but its system prompt was sent before, so
  the block reaches Claude there from the next compaction or `/clear`; type `/usage-feed-tasks on` in it to send the
  block at once. Reading the table does not depend on the command: a session that
  prints such a table without it is read too. If Claude Code refuses the command's name, the command is not offered and
  nothing is added to the prompt.

### Paused

The mod sends `paused` with an idle session whose last request is not done:

- its last reply shows a task table (the shape "The task table" describes) with a row whose State starts with "next" or
  holds "in progress". The last such table of the reply counts, and all its rows are read. A table shown only in an
  earlier reply of the turn, or only in an `echo` call, is not seen;
- or its last turn ended with no end of its own: you pressed Esc, or stopped it from your iPhone. An API error or a
  refusal is not paused.

A turn you did not start (another session's message, a background task's notice) and one begun by Notify ON or OFF on your
iPhone keep what stood before when their reply shows no such table and does not say the request is finished (since 1.28.0). After a stop from your iPhone the session stays
paused until you press Continue, type or send a prompt, or clear it, whatever its replies say meanwhile. A prompt that a
hook drops ends neither paused nor such a stop. Known gaps: Notify tapped while another session's message is being answered counts as a
prompt of yours, and so paused is lost; so does a scheduled task's or a `/loop`'s own prompt; a Stop hook that continues a turn you did not start makes that turn read as yours; Esc pressed after a Stop hook continued a turn, before a tool of the main thread has ended or asked your permission in the continued part, can show idle; Esc pressed while an
earlier turn's background work still runs shows paused, not that work; a prompt that a hook drops while such work
runs leaves the session busy until its next turn; and a hook slow enough to drop a prompt only after the turn it was
typed in has ended, or after your next prompt entered, can leave paused wrong until your next prompt.

### Your turn

The mod sends `your_turn` with an idle session that waits for you to do something and report back. It reads the last task
table of the last reply: the State of the rows that hold "in progress", or, with none, of the first row that does not start with
"done" or "dropped". It is your turn when that State says so in words such as "waits on you", "waiting for your print", "needs
you", "blocked on your run", "on your word", "your step" or "until you decide". A row you had paused or stopped does not count,
nor does a later row that waits for you, nor a reply that says it with no such table, or with one in fenced code. Your next message ends it; a turn you did
not start keeps it, unless its reply has a table or says the request is finished. A stop from your iPhone, or Esc, shows paused.

### After a restart

A session that is resumed or restarted has the state its conversation was left in: since 1.30.0 the mod reads the conversation's newest messages (200, or a
few more) when the session starts, and about half a second after a `/resume` typed in a running one, by the rules above, and sends handoff, your turn, paused,
done or idle before your next prompt. A turn that was cut before its reply (Esc, or a process that ended in the middle of it) shows paused, and so does one that ended on an API error, which the conversation does not keep. A compaction
takes the replies before it away, so after one the session shows what the replies kept or made since say, else idle. The time beside the state counts from
the restart. A handoff put back this way is shown but not offered to your iPhone. A message from another session, a task's notice and a compaction's
summary are told by their first words, so a Claude Code that words them otherwise can make such a turn read as yours. A new session, and a `claude -p` run,
starts with no state, as before.

## Changes

- **1.31.0**: a session is sent as a handoff only while its own request is unfinished: a finished session that queues or proposes a new task is sent as done, and has no
  handoff to start from your iPhone. One you asked for stays a handoff. One queued for another folder counts only until your next request is answered.
- **1.30.0**: a resumed or restarted session is sent with the state its last replies left it in ("After a restart", above), where it had none until your next prompt.
- **1.29.0**: a session whose current task waits for you is sent as your turn (`state.your_turn`), beside paused when that task is "next" or "in progress". A full
  count written after a percentage ("100% (6/6 tasks)") now counts as finished, as "Progress: 6/6 tasks" does.
- **1.28.0**: a session whose last reply says its request is finished is sent as done (`state.done`). A handoff is
  recognised in more wordings ("type `/clear` here then `go`", "`/clear` and `go`", "then type `go`", bold ones), and one
  queued for another folder is sent as a handoff too, with no id. Queuing one for another folder after one for this
  terminal ends the iPhone's button for the first, which `go` would no longer load.
- **1.27.0**: when macOS stops giving Terminal's windows after a good reading, the mod says so (`"empty": true` beside the
  last windows, above), so that devTopBars can say that Terminal's tabs could not be read. The read also asks System
  Events whether Terminal is the app in front.
- **1.26.0**: the CPU time that 1.25.0 added is gone. The mod no longer reads it and sends no `state.cpu`, also to an app
  that still asks for it (`"cpu":1`). Nothing else changes.
- **1.25.0**: an app that asked for it (`"cpu":1`) was sent the session's CPU time, `state.cpu`, read with `/usr/bin/perl`
  at most every 10 seconds. Removed in 1.26.0.
- **1.24.0**: a session that stopped before your request was done says so (`paused`, "Paused" above). A session also
  turns busy when a prompt you typed during its last turn starts a turn of its own; until now it showed the state
  before it until its first tool call ended.
- **1.22.2**: a fix. When Claude sends a tool call and a question in the same reply, the tool call can end while the
  question is on screen; it no longer turns the session busy. The session stays at ask (waiting for your answer), and the
  question can still be answered from your iPhone. Only the question's own answer, or the turn's end, moves it on; a
  permission prompt works as before. Nothing else changes.
- **1.22.1**: two fixes. When the mod feeds more than one devTopBars and waits for an answer from your iPhone, one that
  refuses or fails no longer ends the waiting: that app is no longer asked, and the others still are. And a bundle ID
  in `extraBundleIds` takes a dot only between two other characters, so an ID such as `com..example` or `.example` is
  not fed. Nothing else changes.
- **1.22.0**: a new option, `tasksDefault` (Options): set to `on`, every new session but a scripted one (`claude -p`, or
  one started through the Agent SDK) starts with `/usage-feed-tasks on` already set, so the task-table block goes out in
  the system prompt with the first request; a session where `off` is typed stays off. It is `off` by default, and nothing
  else changes. Measured in new conversations, asked in their first turn whether the system prompt asks for a numbered
  task table: with the option on, Claude quoted the block's first words; with it off, it answered that there is none.
- **1.21.0**: an app that asks for the task table is also told whether `/usage-feed-tasks on` is set in the
  session (`state.tasks_on`, "The task table"), until the conversation has had a table, so that devTopSessions can say
  how to turn it on where a session has never had one. Nothing else changes.
- **1.20.0**: a session can send its task table on purpose with a Bash call. A reply in the middle of a turn can reach
  Claude Code's record as a short summary that drops the table, so the table was not kept. The mod now also reads a
  main-session Bash call whose whole command is `echo '<text>'` or `echo "<text>"` over several lines (no quote, `$`,
  backtick or backslash in the text, at most 8,000 characters in all), keeps the task table found in it as it does a
  reply's, and takes the percentage from that table's Progress line while a prompt is running. Nothing else of the command
  is kept. It also changes how the block that `/usage-feed-tasks on` adds reaches Claude. Claude Code keeps a
  conversation's system prompt as it was first sent, so the block, added only to the system prompt, reached Claude only
  when `on` was typed before the conversation's first prompt; typed later, it did not (measured on 1.20.0's first build,
  whose delivery was 1.19.0's: in two task turns after `on` Claude sent no table call and said it held no such block).
  `on` now also sends the block with its answer whenever the conversation has made a request, which it reads from the
  conversation's own messages (so after a resume or a reload of the mod too), and the system prompt carries it from the
  next compaction; in a new conversation before its first prompt, or after `/clear`, `on` sends only its note, and the
  block goes out in the system prompt (see `/usage-feed-tasks on | off` under "The task table"). In a second run, a new conversation with
  the block sent with `on`'s answer, Claude then sent the table call five times in one task. `off` now also tells Claude to send no table or progress calls. The block now
  also asks for that call when a new task begins, at each task
  boundary, and as the last call before the reply that ends the turn, placed ahead of a check whose result will be
  reported; the reply that ends the turn still holds the table. Its cost: the block grows from about 4,100 to about 5,250
  characters, each table call costs about twice its length in tokens (once written, once read back as the call's
  output), there are about three such calls per task, and a call sent in a message of its own when a turn stops costs one
  more model request (all estimates, not measured). A table sent ahead of a final check cannot show that check's result.
  Whether a permission mode other than auto asks before each multi-line echo is not measured.
- **1.19.0**: a session can state its percentage on purpose with a Bash call. A session's reply in the middle of a turn
  can reach Claude Code's record as a short summary that drops its numbers, so the line was never read. The mod now also
  reads a main-session Bash call whose whole command is `echo 'Progress: 3/5 steps (60%)'` (single or double quotes, with
  no quote, `$`, backtick or backslash in the line, on one line, at most 400 characters in all), through the same reading of the line, and keeps only the number,
  sent as `state.prompt.pct` as before. Anything else in a command is not read for it. The block that
  `/usage-feed-tasks on` adds now also asks, while a turn goes on, for that echo at each 10% step, as a call of its own
  after the next tool call in the same message; the reply that ends the turn keeps the bold Progress line. The echo was seen to run with no permission
  question with auto mode on; whether another permission mode asks before each echo is not measured.
- **1.18.0**: the session's task table can go to your iPhone, and a command asks Claude Code to keep one. The mod reads a
  Markdown table headed `| # | Task | State | Time left (...) |` from the session's own reply (the last one in a reply wins,
  with the bold "Progress" line above it, if there is one), keeps the latest, and sends it as `state.tasks` to an app
  whose reply said `"tasks":1` (see "The task table" below). `/usage-feed-tasks on` adds a block of text to the
  session's prompt that asks for such a table when a task finishes, when the session stops to wait, and when you ask where
  it is; `/usage-feed-tasks off` takes it out.
- **1.17.0**: the percentage a session states is also read from a line that starts with the word "Progress" and holds a
  count, as "Progress: 3/8 tasks (38%)": the first whole percentage after the word marked "overall" or "of the
  request", else the first one, which can be a part's ("task 5 is about 40% done"). A line that starts with the
  percentage is read as before.
- **1.16.0**: devTopBars can pass five commands from your iPhone, not twelve: `stop`, `continue`, `quiet`, `notify` and
  `remote`. The mod no longer accepts `summary`, `progress`, `pause`, `resume`, `compact`, `prepare` or `exit`, and submits
  no prompt for them. When it refuses one of the five, it gives Claude Code's debug log one line, which Claude Code
  keeps only while its debug logging is on: the word, the id, and the id it holds or what it checked.
- **1.15.0**: a slash command you type that runs a turn starts the time spent, as a typed prompt does; one that runs
  none does not. A prompt that does not enter (a hook blocks it) no longer leaves the session marked busy when it was
  at rest, and no longer leaves behind the note that it came at rest, which a later prompt could take. Past 64 agents
  an update keeps the waiting ones first, so a session waiting at an agent's question still sends no step. For the first two the
  mod reads a slash command's origin kind and whether a prompt entered (above).
- **1.14.0**: commands from your iPhone (above): when devTopBars' switch "Send commands from your iPhone" is on, a
  button on the phone makes the mod submit one of its own prompts to the session, abort its turn and ask it to stop
  what it left running, or run `/compact`, `/remote-control` or `/exit`. Only a word and an id travel. The update
  carries `cid`, `cdone` and `cflags`, only to a devTopBars that says `"cmds": 1`; what the mod sends to one that does
  not is unchanged but for the version. While a stop's guard is up (up to 20 seconds), the mod compares the text that
  starts each turn of the main thread with the stop's own prompt (above): the one exception to 1.11.0's "never its
  text"; it keeps, sends and logs none of that text.
- **1.13.0**: for a session in Apple's Terminal, sends whether its tab is the one in front (`focus`), from Claude
  Code's own report and one read of Terminal when devTopBars first answers (above). The tty read that the click uses
  now runs at that first answer, for every session in a terminal, rather than at devTopBars' first `"wait":true`. A
  devTopBars that does not read `focus` shows what it showed before.
- **1.12.0**: sends, with each 5-hour and weekly usage figure, the second the mod first saw that figure (`read_at`).
  A devTopBars that does not read it shows what it showed before; nothing else the mod sends changes.
- **1.11.0**: a handoff can be started from your iPhone when devTopBars' switch "Hand off sessions from your iPhone" is
  on (above): on devTopBars' word, and only in Apple's Terminal, the mod clears the conversation and submits the one
  word `go`. A reply that says to type `/clear` and then `go`, in a session where the line named above was printed, now
  reads as a handoff (`handoff`), to every devTopBars. To see that line the mod reads the standard output of each `Bash`
  call the main session makes, whatever devTopBars' switches, and keeps only whether the line was there; of each prompt
  or message delivered to the main session it reads only where it came in, its kind and whose it is, never its text, to
  tell yours from another session's or a task's. The id of the offer (`state.hid`) is sent only to a devTopBars that
  says `"hand": 1`; what the mod sends to one that does not is unchanged but for that reading.
- **1.10.0**: while devTopBars asks (`"steps": 1`, above), sends the session's current step and the prompt's progress,
  `state.step` and `state.prompt`; every update says `"reply_max": 128`, and the mod reads a reply of up to 128 bytes. What
  the mod sends to a devTopBars that does not say `"steps"` is unchanged but for `"reply_max"`. To find the step and
  the progress, while devTopBars asks, the mod reads the prompt, reply and tool-result entries the session adds; while
  it does not, it reads nothing of their text.
- **1.9.0**: allows or denies a main-session tool request (`Bash`, `Write`, `Edit`) from your iPhone when devTopBars' switch
  "Allow or deny tools from your iPhone" is on (above). Only then, and only to that devTopBars, the request's text and
  folder are sent; what the mod sends to a devTopBars that does not say `"asks": 4` is unchanged.
- **1.8.0**, the first version here since 1.6.0:
  - answers a main-session question from your iPhone when devTopBars' switch "Answer questions from your iPhone" is on
    (above). The permission-request hook now waits for that answer, and the hooks that see the question answered at
    your Mac, or the turn or session end, stop that wait; no other hook waits or answers;
  - sends a question whole, up to 2,000 UTF-16 code units, in a message of up to 64,000 bytes, to a devTopBars whose
    reply says `"asks": 2` or more ("Long questions", above); 1.6.0 cut every question to 300 and kept every message
    under 16,000 bytes;
  - to a devTopBars whose reply says nothing of `"asks"`, sends each question cut to 300 code units in a message under
    16,000 bytes, the limits 1.6.0 kept; where a message is still too long, it cuts the main session's questions
    shorter before it drops their text, where 1.6.0 dropped it at once.

## Options

`extraBundleIds`: a comma-separated list of other devTopBars builds' bundle IDs to feed as well, four at most, each made
of letters, digits, dots and dashes,
a dot only between two other characters. Empty by default; the release app's ID is always fed. Set it at install:

```
claude plugin install usage-feed --marketplace halfmarble/mods --config extraBundleIds=com.example.build
```

`tasksDefault`: `on` makes every new session start with `/usage-feed-tasks on` already set (see "The task table"), except
a scripted one: a session that is not interactive and was started through `claude -p` or the Agent SDK;
`off`, the default, leaves it off until you type it. `true` counts as `on`, case and spaces aside; any other value is
`off`. Set it at install with `--config tasksDefault=on`, or on an install you have already, after updating to 1.22.0
or later, from a shell (the options you leave out keep their values), then start a new session:

```
echo '{"tasksDefault":"on"}' | claude plugin configure usage-feed@halfmarble --values-stdin
```

Claude Code's own install message also names `/plugin configure usage-feed@halfmarble`, run inside a session, for
setting the options.

## Development

`claude plugin validate --profile directory .` and `claude plugin test .` run in this folder. The pure part is
`hooks/model.ts`; `hooks/register.ts` holds the hooks and the sender.

## License

MIT, Copyright (c) 2026 Halfmarble LLC.
