# Cards, backlogs and rewards: review and proposal

Written 2026-11-27. Status: **steps L01 to L04 (card rule, screens, matching and attaching) are built; the rest is a proposal.** Sections 1 and 2 describe the app before that change. Board: `python build/plan.py`.

Question: how can daily review stay small (about 10 cards) without a growing pile, and what reward at the end makes a learner want to come back?

Each source below carries a label:

- **[read]** the page was opened and read.
- **[summary]** only a search-result summary was seen; the full text was not read.
- **[forum]** users' posts, not the company's own documentation.

This was a quick, targeted search, not a systematic review.

## 1. How the cards work today

**What a card is.** One pair: Italian and English. The course has 547 cards in 43 modules (every item in a word list or phrase list). Every line you save in your log also becomes a card in the deck "Your gaps".

**What the app remembers for each card.** Its box (0 to 7), the date it is due, how many times it was answered, how many times it was missed, and the last date answered. A card never answered is "new".

**The boxes (Leitner system).** The box decides how long the card waits.

| Box | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Days until it returns | today | 1 | 3 | 7 | 14 | 30 | 60 | 120 |

- **Good:** up one box.
- **Easy:** up two boxes.
- **Again:** back to box 0, due today. It returns in the same session until you get it.

A new card always answered Good is seen on day 0, 1, 4, 11, 25, 55 and 115: seven visits in under four months.

**The daily queue.** All due cards (oldest first), then new cards in course order, up to "New cards per day" (default 10). **Only new cards are limited. Due cards have no limit.**

**Other things that touch cards.** A drill can send missed words back to box 0. Logged lines are sometimes shown as fill-in-the-blank. Five answers (repeats included) keep the day's streak.

**Known problems.**

- The Today page counts due cards in all decks; the Review page counts only the decks you selected.
- New cards are taken in list order, and log lines are listed after the course. With all decks on, a new log line waits behind every course card not yet met.

## 2. Why the pile grows

Each new card comes back many times, so 10 new a day turns into several times that many reviews. Anki's manual gives its own rule of thumb: 20 new cards a day leads to about 200 reviews a day.

A 90-day simulation of this app's boxes. **Assumptions, not real data:** one session every day, 80% Good, 15% Again, 5% Easy.

| Rule | Cards a day in month 3 | Waiting at day 90 | New cards in 90 days |
|---|---|---|---|
| Today: all due + 10 new | about 78 | 0, only if all are done | 900* |
| 10 a day, always 2 new | 10 | 113 | 180 |
| 10 a day, new only if there is room (max 2) | about 9 | 0 | 125 |

\* The simulation had an unlimited supply of new cards; the course has 547.

With 120 cards already waiting, the last rule cleared them in about 44 days.

## 3. How other apps handle it

| App | What it does | Source |
|---|---|---|
| Anki | Daily review limit, which by default also blocks new cards once reached. Advises stopping new cards while behind. For a large backlog recommends "relative overdueness" order (FSRS mode: ascending retrievability). Lighter "easy days" can be set per weekday. | [manual][anki] [read] |
| Anki | A card missed 8 times is a "leech": tagged and suspended, so it can be rewritten, deleted or left out. | [manual][leech] [read] |
| SuperMemo | "Postpone" delays overdue items, keeping high-priority ones, and warns that this departs from your chosen retention level. | [archived help][sm] [read] |
| RemNote | Streak goal "defaults to ten cards a day", with a button to practise more and a stretch goal 1.5 times higher that "you aren't expected to reach". Forgotten cards do not count until answered. Streak freezes are earned (one per six days, two banked). | [goals and streaks][rn1] [read] |
| RemNote | No pause button. Very overdue cards become "stale" and return 30 a day; the daily goal is calculated to clear the queue within 7 days. | [pausing][rn2] [read] |
| Duolingo | Practice lessons choose words by spaced repetition and accuracy; mistakes are reviewed at the end of a lesson. Its scheduling model is called half-life regression. | [column][duo1] [read], [model][duo2] [summary] |
| Brainscape | No fixed due dates: a 1 to 5 confidence rating decides how often a card returns (the company's own description). | [article][bs] [summary] |
| WaniKani | Vacation mode freezes the schedule. Users advise slowing new lessons when reviews pile up. | [forum][wk] [summary] |
| Mochi | Users report a limit on new cards only and ask for a review cap. Date of the posts unknown. | [forum][mochi] [summary] |

**Four patterns:** limit the day; slow or stop new material when behind; choose which overdue cards matter most; release the rest gradually.

## 4. Rewards and coming back

| Finding | What it means here | Source |
|---|---|---|
| Positive verbal feedback raised intrinsic motivation (d = 0.33 on free-choice behaviour, 21 studies; 0.43 for college students, 0.11 for children). | Encouragement can help adults. | [Deci, Koestner and Ryan 2001][deci] [read, extracted passages] |
| Informational feedback helped (d = 0.66); controlling, pressuring feedback hurt (d = -0.44). Five studies. | Say what was done; never "you must". | same |
| Expected tangible rewards lowered intrinsic motivation (d = -0.36). | Be wary of points and prizes. This is an extrapolation: the studies used tangible rewards. | same |
| Feedback improved performance on average, but over a third of interventions made it worse; effects weaken as attention moves to the self. | Praise the work, not the person. | [Kluger and DeNisi 1996][kd] [summary] |
| Repeating positive self-statements made people with low self-esteem feel worse. A different situation from app messages. | Avoid empty "you are amazing". | [Wood et al. 2009][wood] [summary] |
| Gamification had small positive effects (cognitive g = .49, motivational .36, behavioural .25); the last two were less stable in rigorous studies. | Expect modest gains. | [Sailer and Homner 2020][sh] [summary] |
| Learners preferred, and chose to repeat, a longer effortful session that ended on easier material, although they scored better after the shorter one. | End on an easy card. | [Finn 2010][finn] [summary; the page was blocked] |
| Duolingo: separating the streak from the daily goal (one lesson keeps it) raised day-14 retention 3.3%; fewer learners then reached the daily goal. | Keep the minimum small and separate from the target. | [company blog][duo3] [read] |
| Duolingo: an animation after extending a streak raised new learners' day-7 retention 1.7%; allowing two streak freezes raised daily active learners 0.38%. | Small celebration and slack help a little. | [company blog][duo4] [read] |
| Showing a broken streak reduced later engagement compared with an intact one; less so when it could be repaired. | Make the streak repairable; do not announce failure. | [Silverman and Barasch 2023][sb] [summary] |
| Goals with built-in slack were preferred and performed better. | Allow a missed day. | [Sharif and Shu 2017][ss] [summary] |
| Forming a habit took 66 days on average (18 to 254); one missed day did not significantly matter. | A miss is not a reset. | [UCL on Lally et al.][ucl] [summary] |

**Gap:** this search found no study showing that motivational quotes bring learners back. Treat quotes as a pleasant extra, not the working part of the reward.

## 5. Proposal

### The daily session

1. **10 different cards a day** (setting: 5, 10, 15, 20). Counted across devices.
2. **Order:** cards already started today; one new line from your own log if there is one; waiting reviews, most overdue relative to their box first; new course cards only if places remain.
3. **At most 2 new cards a day.** With a backlog, only the one from your log.
4. **Again:** repeats once; missed twice, it returns tomorrow.
5. **No backlog number** anywhere. Progress reads "4 of 10 today".
6. **End on an easy card:** the highest-box card in the session goes last.

### The finish

1. A small tick animation (off when the phone asks for reduced motion).
2. **True facts from the session**, for example "You recalled 8 of 10", "2 cards you missed last time, you got today", "3 cards now wait a month or more".
3. **One Italian proverb** with its meaning and a play button, taken in turn from a verified list. It is both the uplifting line and listening practice. Candidates to verify: *Chi va piano va sano e va lontano*; *Sbagliando s'impara*; *Chi ben comincia è a metà dell'opera*.
4. Two buttons: **Done** (main) and **5 more** (quieter).
5. **5 more** takes waiting reviews first; with none waiting, at most 2 new cards, so a keen day does not create a heavy week. It can be repeated.

### Left out on purpose

Points, leaderboards, guilt messages, generic praise.

### What supports each choice

| Choice | Support |
|---|---|
| Daily cap, new cards held back when behind | Anki; simulation |
| Relative overdueness | Anki |
| 10 a day with optional more | RemNote's default; the learner's own preference |
| Facts, then proverb | Feedback research; the proverb itself is judgment |
| Easy card last | Finn 2010 |
| Animation | Duolingo's report |
| No backlog number, one log place, one repeat, 2 new a day | Judgment (2 new a day was also simulated) |

### Trade-off, corrected

An earlier draft said all 547 course cards would take about 13 months. **That was wrong:** it extended the first three months in a straight line. Cards already met keep returning and take more of the 10 places as time goes on. Simulated over the whole period, the rule above takes **about 3.5 to 4 years** (42 months using the app's own scheduling code, 47 with no Easy answers).

### Making it faster (replaces the pace in rules 2 and 3)

Simulated time to meet all 547 course cards at 10 a day. Same caveat: assumed answer rates; this measures time, not how much is remembered.

| Change to the rule | Time |
|---|---|
| None (current boxes, up to 2 new) | 3.5 to 4 years |
| 15 cards a day, up to 4 new | about 16 months |
| 20 cards a day, up to 5 new | about 10 months |
| A miss steps back two boxes instead of to the start | about 18 months |
| "I know it" removes new cards already known (assumed 30%) | about 16 months |
| Light path (return after 1, 4, 14, 45 days, then learned), miss steps back | about 11 months |
| Light path plus "I know it" | about 7.5 months |
| Light path with a last check after 180 days | about 12 months; 7.5 with "I know it" |

The 246 phrasebook, scenario and speaking cards alone, light path with the 180-day check:

| Situation | Time |
|---|---|
| None already known | about 4.6 months |
| 30% already known | about 3 months |
| None known, 25% misses | about 5.7 months (simulated without the 180-day check) |
| None known, plus 3 log lines a week | about 6 months (simulated without the 180-day check) |

**Recommended:**

1. Keep 10 cards a day.
2. Path: 1, 4, 14, 45 and 180 days, then **learned** (leaves the rotation; still in search and drills; can be restored).
3. A miss steps a card back two boxes.
4. **I know it** on a new card: marked learned, uses none of the 10 places, can be undone.
5. Up to 4 new cards a day when there is room; one place is always offered to a new log line.
6. Start with the phrasebook, scenario and speaking decks. Add topic lists later; their drills do not use the daily 10.

Less review per card probably means more forgetting. How much has not been measured here. The review history in the app will show it: if misses rise above about one in four, lengthen the path.

### Tasks, in order

| Id | Task | Size | Done when |
|---|---|---|---|
| L1 | Queue rule and tests | S | With 50 cards due the queue holds 10; cards done on one device count on the other after sync |
| L2 | Today, Review and Settings screens, with 5 more | M | No backlog number; both pages agree on decks; checked at phone size |
| L3 | Proverb list, verified, with a ledger | S | Every proverb has a source |
| L4 | Finish screen: animation, facts, proverb | M | Facts match the session; reduced motion respected |
| L5 | Forgiving streak (existing task HAB04) | S | One missed day keeps the streak; two reset it |
| L6 | Set aside cards missed 8 times, to rewrite or restore | S | They stop taking daily places and can be restored |

Push notifications follow (existing tasks HAB08 and HAB09).

## 6. Attaching new log lines to existing cards

Idea: when a line is logged, look for a similar card and offer to add the line and its situation to that card, instead of making another card.

### What the sources support

| Point | Source |
|---|---|
| Anki warns on adding a note whose first field already exists (same note type) and has an on-demand "Find Duplicates". The user decides what to do. | [adding][ankiedit], [browsing][ankibrowse] [read] |
| Keep each card as simple as possible: the "minimum information principle". | [SuperMemo, twenty rules][sm20] [read] |
| Similar items interfere; context and personal examples reduce interference. | same, rules 11, 14 and 16 [summary: wording not verified] |
| Studies of learning related words are mixed: one needed more trials for related sets; another found no difference in test scores but more mix-up errors. These are about related words, not duplicate cards. | [Tinkham 1993 and Nakata and Suzuki 2019][nakata] [summary] |
| Varied contexts are predicted to help word learning. | Findings not confirmed: the main paper (Bolger et al. 2008) could not be opened. |

### Test on the real course cards

Method: ignore case, accents and leading articles; compare each alternative of a combined card; measure shared three-letter pieces. No AI, no network.

- 18 sample lines, **written for this test, not taken from a real log**. The cut-off (0.8) was chosen after seeing the results, so real use will be worse.
- "Already have this" (same line, or 0.8 and above): 7 lines, all sensible. None of the 6 clearly new lines was flagged this way.
- "Related" (a card of two or more words inside the line, or the same meaning): 4 lines, some weak.
- A synonym with different words ("Ho smarrito il cellulare" for "Ho perso il telefono") was found only because the English matched exactly.
- Inflected verbs will often be missed.
- The course contains *vicino* (near) and *il vicino* (neighbour), so matches must never be merged automatically.
- The course has **7 identical duplicate cards** (for example *Il conto, per favore* appears three times). 31 overlaps appear when parts of combined cards are counted; some of those are false.

A browser language model was rejected: a [quantised multilingual model][minilm] is about 118 MB (third-party listing) [summary].

### Design

1. On saving a line, check course and log cards.
2. **Already have this:** choose *Add to this card* (default) or *Save as its own card*.
3. **Related:** an optional one-line suggestion, including single-word cards found in the line; the default is a new card.
4. The card's front does not change. The back shows one attached line and its situation, taking them in turn.
5. "I wanted to say" or "Corrected" means the line could not be produced: the card steps back two boxes (and returns if learned). "They said" leaves the schedule alone.
6. The entry stays in the log, marked with its card; it can be detached.
7. A negation on one side only never counts as "already have this".
8. A new course card whose identical twin was already met is skipped.

**Data:** one new column on the log table (`attached_to`). Course text is never rewritten.

**Effect:** each attached line avoids one new card, about six visits on the proposed path. How many real lines will match is unknown.

**Left out:** AI matching, automatic merging, editing course cards, grouping screens.

| Id | Task | Size | Done when |
|---|---|---|---|
| M1 | Matching function with tests; skip identical twins | S | The sample lines give the results above; negation test passes |
| M2 | Attach on saving, card back, detach, schema column | M | An attached line makes no card, shows on the back, syncs; old data unchanged; clear message if the new SQL has not been run |

[ankiedit]: https://docs.ankiweb.net/editing.html
[ankibrowse]: https://docs.ankiweb.net/browsing.html
[sm20]: https://www.supermemo.com/en/archives1990-2015/articles/20rules
[nakata]: https://www.cambridge.org/core/product/F58BA8D70385603B9C42E408BFCB8A10
[minilm]: https://huggingface.co/lawinsider/paraphrase-multilingual-MiniLM-L12-v2-quantized/tree/main
[anki]: https://docs.ankiweb.net/deck-options.html
[leech]: https://docs.ankiweb.net/leeches.html
[sm]: https://www-v1.supermemo.com/archives1990-2015/help/postpone
[rn1]: https://help.remnote.com/en/articles/7950933-goals-and-streaks
[rn2]: https://help.remnote.com/en/articles/7967414-can-i-pause-the-flashcards-scheduler
[duo1]: https://blog.duolingo.com/spaced-repetition-for-learning
[duo2]: https://blog.duolingo.com/how-we-learn-how-you-learn
[duo3]: https://blog.duolingo.com/improving-the-streak
[duo4]: https://blog.duolingo.com/how-duolingo-streak-builds-habit
[bs]: https://www.brainscape.com/academy/comparing-spaced-repetition-algorithms/
[wk]: https://community.wanikani.com/t/is-there-a-point-where-you-have-to-take-a-break-from-lessons-and-focus-just-on-reviews-because-the-amount-of-reviews-starts-to-get-overwhelming/52198
[mochi]: https://forum.mochi.cards/posts/412
[deci]: https://www.selfdeterminationtheory.org/SDT/documents/2001_DeciKoestnerRyan.pdf
[kd]: https://cris.huji.ac.il/en/publications/the-effects-of-feedback-interventions-on-performance-a-historical/
[wood]: https://pubmed.ncbi.nlm.nih.gov/19493324/
[sh]: https://link.springer.com/article/10.1007/s10648-019-09498-w
[finn]: https://pmc.ncbi.nlm.nih.gov/articles/PMC2970645
[sb]: https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions
[ss]: https://anderson-review.ucla.edu/emergency-reserves/
[ucl]: https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit
