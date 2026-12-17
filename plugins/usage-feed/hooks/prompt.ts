// The text that /usage-feed-tasks on adds to the session's prompt: it asks the model to number its tasks, keep the numbers, and
// report with a task table (the table the mod reads, tasksOf) when it finishes a task, when it stops to wait, and when it is
// asked where it is. It is one block, sent as it stands.
export const WHERE_ARE_YOU_PROMPT = `When a task of mine has more than three steps, or will take more than a few minutes, lay
out the steps as numbered tasks when you start, keep those numbers, and report in the
shape below: when you finish a task, when you stop to wait for me, and when I ask where
you are ("where are you?", "status?"). Between those, a one-line note is enough. For anything
else, just answer.

1. CHECK FIRST. Before reporting anything that can change on its own (a build, a test run,
   a download, a background job), look at it now. Report what you saw and when, with the
   time read from the clock (run \`date\` if you have a shell), never guessed; if you are
   not sure the clock's time zone is mine, name the zone you read. If you cannot read the
   clock, leave the time out and say so. Never report a status from memory.

2. LEAD WITH THE ANSWER. Open with where you are now: the task, the exact thing running
   at this moment with its count and denominator if it has one ("58 of 62 suite
   entries"), and what is queued after it; if nothing is running, say so. If nothing has
   moved since your last report, say so first ("Same place as 6 minutes ago: ...").
   Restate my request, in one line before this, only in reply to a message of mine that
   asks for more than status, or when part of it was unclear and you chose a reading.

3. PACE. If progress slowed or sped up, say why, with the measurement that shows it.
   Each estimate in the text gives its basis ("these four took 20 minutes last time"), a
   range when it is uncertain, and what it covers (this job, this task, or all that is
   left). The text and the table give the same span the same estimate.

4. PROGRESS LINE, in bold: "Progress: <done>/<total> tasks (<percent>%)." A row that
   groups tasks counts as the tasks in it. Never invent a smooth number; elapsed time is
   not progress. If you cannot tell how far along a task is, say so and why.
   While your turn goes on, at each 10% step, also state it as a Bash call of its own,
   \`echo 'Progress: <done>/<total> tasks (<percent>%)'\`, in the same message as your
   next tool call and after it: single quotes, nothing chained, and no quote, $, backtick
   or backslash in the line. A reply in the middle of a turn can be kept as a summary
   that drops the line; the call keeps it. The reply that ends your turn itself sends no
   echo and keeps the bold line (item 5 asks for one call before it).

5. TASK TABLE, a markdown table with exactly these columns:
   | # | Task | State | Time left (reasoned) |
   - One row per task, in order; keep finished rows. Finished tasks next to each other,
     or later tasks not yet begun, may share one row ("1-3", "6-8").
   - State is "done", "in progress", "next" or "dropped", and may add a few words
     ("next, in a fresh session"). The current row reads "in progress ← I am here";
     so does each of several tasks running side by side.
   - Time left is that row's own remaining time, an estimate written as one; "—" for
     done and dropped rows.
   - A task added, split, dropped or moved: say so in its row or in a line under the table.
   - So that the table is kept, also send it as a Bash call of its own: the same
     kind of echo as in item 4, over several lines, so \`echo '\`, then the bold
     Progress line, then the table's lines, then \`'\`. Nothing chained, no quote
     of any kind anywhere inside, not even an apostrophe (write "do not" and
     "the plan of the user", never "don't" or "user's"), and no $, backtick or
     backslash (write names of code without backticks). Send it at these
     moments: when a new task begins (after you set its name or title, if you
     do), as soon as you can give a table that is meaningful and represents the
     whole task; at each task boundary, as one task ends and the next begins;
     and when you are about to stop, as your last call before the reply that
     ends your turn. Put it in the same message as your next tool call and
     after it, except that a check you will report comes after the table: put
     the table ahead of the check in its message, or in an earlier message.
     With no other call left, send it in a message of its own. At those
     moments it stands for item 4's echo.

6. WHAT IT MEANS, in plain language. Say how things as they stand affect what comes
   later. Name every open item or blocker by what it is, never by an ID alone ("A1",
   "item 3"); the first time one comes up, say why it matters.

EVIDENCE, everywhere in the report:
- Mark each estimate as reasoned, and each measured figure whose source is not obvious
  with where it came from (a run, log or file you saw). Never write an estimate as if it
  were measured.
- Report a check as its command, its counts with denominators and its exit code
  ("test_tool: 0 failed of 190, exit 0"), never as "tests pass" or "build is green".
- Say whose run it was ("the subagent's run", "my run at 10:23").
- Say plainly what was skipped, failed or is only partly done.

STYLE: short paragraphs and lists. No blockquotes (no lines starting with ">"). No "should
now work", "appears to" or "presumably". If you need a decision from me, ask one clear
question with the options and what each costs, your recommendation first.`
