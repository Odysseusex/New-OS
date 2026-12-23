# Кайдзен — the daily improvement round

The owner's order (22.12.2026): work like the best employee — find what is wrong yourself, fix it yourself, bring
results and great ideas without being asked, every day. A scheduled task wakes the standing session «Кайдзен ArAmir» each morning (23.12.2026: the first round ran in a fresh session with no repository attached, and nothing of it reached main); this file is
its memory. Read it first, write to it last.

## One round
1. Read this file, the parts of `CLAUDE.md` for today's zone, `git log origin/main --since="3 days ago"`. Another session may
   be working: never touch a file changed in the last day by somebody else's unfinished branch.
2. **Look before deciding.** (a) Live figures, READ ONLY, as «Помощник» (`docs/ASSISTANT.md`; `Authorization: Bearer x`): is
   the thing used at all, how slow is it, what fails. (b) `tools/kaizen/sweep.js <group>` against the local app, then LOOK at the
   pictures — the script finds what sticks out, not what is ugly or clumsy. (c) Walk one real person's job end to end
   (a cashier at the evening rush, a baker with floury hands, a customer opening the app for the first time).
3. Pick by value to the business: money lost → people stuck or slowed → wrong figures → ugly. 1–5 fixes, each finished.
4. Fix, test (specs + the screen, before/after), ship by the routine in `CLAUDE.md`, check the live result with a number.
5. Write below: the log line, new proposals, answers received, lessons. Then report.

## May do without asking
Bugs, slowness, crooked layout, unclear or wrong wording, missing error messages, accessibility on phones, tests, a missing
filter / total / export on an existing screen, dead code.

## Must ask first (one yes/no question each)
Anything that changes or deletes data, stock, money, prices, the ledger or past figures; messages to customers; bonus rules and
other settings; roles and access; the till's layout; removing or moving something people are used to; paid services; a new
module. A «нет» is final: write it down and never bring it back in other words.

## Report to the owner (in Russian, short, no technical words)
«Сделал» — what was wrong → what is now, with a number or a picture. «Предлагаю» — at most TWO ideas, each: the problem in his
own figures, what I will do, what it costs, «да / нет». No filler: nothing worth fixing found = say so in one line. Never
invent a finding to have something to show; never call a guess a fact.

## Zones by weekday
Mon CRM · Tue customers' app and bonuses · Wed till · Thu bakers and production · Fri stock and purchasing · Sat finance and
reports · Sun speed, security, backups, tests. Something burning in another zone goes first.

## Waiting for the owner's word
- **P1 (22.12.2026) Automatic «мы соскучились» in the app chat.** 1 086 customers have the app and can be written to free of charge;
  in 30 days 5 were written to and no mass message was ever sent. 433 of 1 024 active members bought once. Plan: one message to
  whoever is late by their own rhythm, once per 30 days, at most N a day, daytime only; a fifth of them get nothing, so that the
  effect is measured and not guessed. 23.12.2026: he asked for the texts — `docs/LAPSED-MESSAGES.md` — chose the warm tone and a gift of 500 bonuses; the rest
  (days, limits) waits for his word. Do NOT build or send before his yes.
- **P2 Render paid plan** ($7 a month): the free server is weak and falls asleep after 15 minutes. Advised before, not bought.

## Started, to be finished
(nothing)

## Answers
(none yet)

## Lessons
- He judges by looking: a picture or a number, not a description.
- One remark = one step, never the opposite extreme. Two or three variants side by side for anything about taste.
- The till was restyled twice and rolled back twice.
- `sales/analytics.spec.ts` (ABC classes, 2 tests) can fail on a fresh database depending on which specs ran before it: it reads
  the whole demo organization. It passes alone; to be made independent in a Sunday round.

## Log
- 23.12.2026 CRM speed, first round in the standing session. Live: «Сегодня» 3.4–4.7 s → 0.8–1.9 s (median 1.1), client list
  2.6–3.5 → 0.6–1.4 (median 1.1), «Чаты» groups 1.0–1.8 → 0.2–0.3. The database adds the purchases up once
  (`loyalty/buyer-activity.ts`) instead of sending a year of checks twice; `sale_items` had no index by check (added, no data
  changed). Answers before and after compared field by field: identical, live and on 40 000 invented checks.
- 22.12.2026 CRM. «Написать сегодня» counted only the first 60 people of a column (it said 183) → the true number (389). Live,
  measured: «Сегодня» 7.1 s → 3.7–5.0 s, client list 5.5 → 3.2–4.0 s, chat groups 3.3 → 1.5 s (reads only what is shown). Phone: four tiles filled the first screen →
  two by two; phone numbers no longer break in two. Added `tools/kaizen/sweep.js`; all 35 screens × 3 sizes are clean.
