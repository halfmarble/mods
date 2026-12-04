# usage-feed

A Claude Code mod that tells devTopBars (the paid macOS menu-bar app) how much of your Claude Code plan you have used
and what each of your running sessions is doing. devTopBars shows the 5-hour and weekly limits and one bar per session,
and a session's state: busy, ask (it waits for your answer; it can also be ask when another plugin's hook answers for you, below), idle, busy-bg (its reply is done but a background shell command (a Monitor that watches a command or a WebSocket, started by the session, too), subagent,
workflow or cloud session it started is still running, or it has a wake-up scheduled; Claude Code's own housekeeping tasks do not count), or handoff (idle, and either its last reply hands
off to a new session, or past 250,000 tokens of context or 16 hours: time for a new session).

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

If the install says that 1 userConfig option is not yet set, that is `extraBundleIds` (Options, below): it is empty
by default and can be left so.

New sessions send from their start; a session that is already running starts after `/reload-plugins`. To remove the
mod: `claude plugin uninstall usage-feed@halfmarble`.

The mod does not run when Claude Code starts with `--safe-mode` or when its settings turn off all hooks.

## What it sends

Only to devTopBars, on your Mac, through a Unix socket inside devTopBars' own folder
(`~/Library/Containers/com.halfmarblellc.upmonitor/Data/m.sock`; the bundle ID keeps the app's earlier name).
It sends only to the app on this Mac and writes nothing to disk. If you turn on the app's switch to send sessions to
your iPhone, the app sends each session's name, project, model, effort, state and its agents' states, where it runs
(Terminal or the desktop app) and its Terminal tab position, its context, cost, duration and prompt-cache figures, your
usage limits, and each waiting question with its options, or the name of the tool it asks to run, to your own iCloud.
When devTopBars is not running the mod's attempt is
refused at once and costs next to nothing.

For each session, about every 10 seconds and at each change:

- the session id, its name (which Claude Code may make from your first prompt), and the last part of its project
  folder (not the full path);
- the model id, the effort level, the context window use (tokens, window, percent), the cost so far and the time since
  the session started;
- the plan's 5-hour and weekly usage and when each resets;
- Claude Code's version;
- the session's state (busy, waiting, idle) and that of each subagent, by the subagent's id (an id that is not
  1 to 64 letters and digits is sent as a hash), each with the second it began, and whether the session's last reply
  handed off to a new session (`handoff`), which the mod tells from Claude Code's last reply when a turn ends: a line
  ending in ":" right before a plain or text code block (the prompt to start it with) that names a new, fresh or next
  session, a session to start or one started in a folder, a start in a folder (Claude Code or `claude` opened or run in
  one included), or a prompt to start, use, paste, copy or queued (Claude Code's own input prompt, as in "Paste this at
  the prompt", does not count), and names no Terminal tab unless it names a new, fresh or next session in a folder,
  and no "without" followed by "session" in one sentence, or ends "with:" and says start, session or fresh, and
  whether, when its last turn ended, Claude Code listed background work still running or a scheduled wake-up
  (`background`; only yes or no is sent, nothing of the work itself);
- whether the session is interactive (a `claude -p` run is not; a background session that Claude Code's daemon
  runs is, and the mod tells one from `CLAUDE_CODE_SESSION_KIND` being `bg`);
- where the session runs (`surface`): `terminal`, `desktop` (the Claude desktop app) or `daemon` (a
  background session that Claude Code's daemon runs), from
  `CLAUDE_CODE_ENTRYPOINT` or, where that does not say, the session's surfaces; none for a `claude -p` run;
- while the session or one of its subagents waits for you (`ask`, and `agent_asks` by the subagent's id, eight at most;
  they can also be sent when another plugin's hook answers for you, below): for a question, each question (four at most,
  300 characters each), its options' labels (four at most, 80 characters each) and whether it takes several answers, but
  not its header or the options' descriptions; for a permission, the name of the tool only (80 characters at most),
  never its command or anything else of its input. It is kept in the mod's memory only, never on disk, and is cleared
  once the session or subagent no longer waits, or, for a tool you allow, once that tool has finished;
- whether the mod can read Terminal's tab titles (`reads_tabs`, below) and whether it can run an update (`can_update`, in
  Updates, below);
- the mod's version, the message format's version, a sequence number and the time the message was made.

It sends no prompt text, no transcript and no file contents. When a session waits for you, it sends the question and
its options, or the name of the tool it asks to run, and clears them once you answer, or, for a tool you allow, once that
tool has finished. It sends a question and its options, or a tool's name, as soon as Claude Code asks for your answer or
your permission, so when another plugin's hook answers that request for you, they can be sent too, until one of that
session's or subagent's tools finishes or its turn ends. It reads Claude's last reply when a turn ends only for that yes
or no, and keeps nothing of it. When a session ends it sends one message saying so.

### Terminal's tab titles

Only while devTopBars asks for it, the mod reads the titles of Terminal's tabs, so that devTopBars can list your sessions
in the order of Terminal's tab bar. devTopBars asks only when its switch "Sessions in Terminal's tab order" (in its
"Usage feed setup" window, which Settings' button "Usage feed setup…" opens; off by default) is on, and then of one
session at a time: the one whose tab opened first. It asks in the reply to the mod's own update, `{"tabs":true}`;
every other reply is `{}`, and a session that is not asked reads nothing. Every update says `"reads_tabs": true`, so
that devTopBars knows which sessions can be asked.

While asked, the mod runs `/usr/bin/osascript` about every 2 seconds, with a 1.5 second limit, one run at a time, and
asks System Events for the title of each tab of each Terminal window. When devTopBars stops asking, the reading stops and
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
are sent; an update that would pass 16,000 bytes with the tabs goes without them. A read that finds no Terminal window
on the current desktop keeps the last reading.

When a read fails, `tabs` says so instead of windows, and the next reads come every 30 seconds until one works:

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

It works only in Terminal. Once, on the first send that needs it, the mod runs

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

The mod only observes: it passes every event on as it received it and never answers a permission or changes a prompt.
It reads and writes no file itself, and calls only `$.session`, `$.http`, `$.clock`, `$.state`, `$.env` and, for the tab
titles, the update and the click above, `$.process.run`.

## Options

`extraBundleIds`: a comma-separated list of other devTopBars builds' bundle IDs to feed as well, four at most, each made
of letters, digits, dots and dashes. Empty by default; the release app's ID is always fed. Set it at install:

```
claude plugin install usage-feed --marketplace halfmarble/mods --config extraBundleIds=com.example.build
```

## Development

`claude plugin validate --profile directory .` and `claude plugin test .` run in this folder. The pure part is
`hooks/model.ts`; `hooks/register.ts` holds the hooks and the sender.

## License

MIT, Copyright (c) 2026 Halfmarble LLC.
