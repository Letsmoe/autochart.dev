# Rankings

Players who agree to it send their results from the headset, with a recording of the play. The site checks each result, puts it on the board of the level, and adds up points over all levels.

This page holds the decisions that are hard to undo. Thresholds live in one place each, in `src/lib/shared/rankings/`.

## Words

| Word         | Meaning                                                                   |
| ------------ | ------------------------------------------------------------------------- |
| Chart        | One difficulty of one exact version of a level                            |
| Stars        | How hard a chart is, estimated from its notes                             |
| Groove       | The points of the site                                                    |
| Play         | One finished run through a chart that the headset reported                |
| Best play    | The play with the highest score of a player on a chart                    |
| Ranked chart | A chart that gives groove                                                 |
| Entry        | A chart or a play that a person has to look at, in the verification queue |

## Stars

A small model reads features of the notes and returns stars. Training and server use the same feature code on the `Level` of the site, so they cannot differ. The weights are a file in the repository and carry a version; stars are stored with the version that made them. A job recalculates every chart with another version.

Stars are bounded from above by simple measures of the chart, so that odd charts cannot get more than the model has evidence for: at most `2 + 0.65 × sustained effort` and 15, and obstacles add at most 0.5.

`tools/rating/` holds the feature extraction and the training. Compared on 5,870 charts with ScoreSaber stars, in five folds split by mapper and without songs that both sides share:

| Model                                           | Mean error | Rank correlation |
| ----------------------------------------------- | ---------- | ---------------- |
| Notes per second                                | 1.283      | 0.864            |
| Features of the notes, linear                   | 0.772      | 0.947            |
| **Features of the notes, small network** (used) | 0.641      | 0.959            |
| Features of the chart model's encoder, network  | 0.770      | 0.941            |
| Both together, network                          | 0.642      | 0.956            |

## Groove

```
groove(play)  = stars × 40 × curve(accuracy)
total(player) = sum of groove(play n) × 0.965^n, best first, n from 0
```

Accuracy is the score divided by the highest possible score of the chart. The curve is linear between these points:

| Accuracy | 50 % | 60 % | 70 % | 80 % | 85 % | 90 % | 93 % | 95 % | 97 % | 98 % | 99 % | 100 % |
| -------- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ----- |
| Factor   | 0    | 0.18 | 0.36 | 0.58 | 0.70 | 0.85 | 0.97 | 1.08 | 1.25 | 1.38 | 1.58 | 1.90  |

A chart is ranked when all of this holds:

- its level is public, visible, not taken down, and the chart belongs to the current version;
- it lasts at least 45 seconds from the first to the last note and has at least 50 notes;
- at least three consenting players other than the author have finished it;
- no person has excluded it, and it is not waiting in the verification queue.

A play gives groove when its chart is ranked, its player is not the author of the level and not excluded, and the play itself is neither waiting nor removed.

## Verification queue

Entries are made by the site, never by hand. `/admin/verification` lists them.

**Charts** get an entry when they fulfil every other condition for being ranked and

- have 8 stars or more, or
- are among the 50 ranked charts with the most players, with at least 10 players.

**Plays** get an entry when

- a plausibility check flags them, on any chart;
- they are among the first three of a ranked chart;
- they are the player's play with the most groove, and give 200 or more; or
- they would bring the player's total among the first 20 of the site.

An entry keeps every reason that applied. Places are worked out as if waiting plays counted, or a waiting play would hide the next one.

| State     | Chart                                           | Play                                                         |
| --------- | ----------------------------------------------- | ------------------------------------------------------------ |
| waiting   | Gives no groove; its board says "being checked" | On the board of its chart, marked "being checked"; no groove |
| postponed | As waiting, listed under its own filter         | As waiting, listed under its own filter                      |
| confirmed | Ranked                                          | Counts                                                       |
| rejected  | Excluded from the ranking; the board stays      | Removed from all boards                                      |

- While a better play waits, the player's earlier counting play on the chart goes on giving groove. Improving a score therefore never costs points.
- A report by a player also makes an entry, but the play goes on counting while it waits. Otherwise a report would be a weapon.
- The key of an entry is the chart or the play, and it is unique. A new version of a level has new charts and a better play is a new play, so both get new entries. A decided entry stays decided; a chart comes back only if a new star version moves it by more than one star.
- Every decision needs a reason and is written to `moderationLog` with the name of who made it. Undoing is a decision too: it puts the entry back to waiting and is logged as well.
- Two people deciding at once: the second gets an error, because a decision names the state it was made on.

## Playing and sending

1. The headset asks for up to ten **tickets** when the menu opens. The site gives out the open ones again, so the headset keeps none: it asks once more before it sends and uses the oldest first. A ticket belongs to one headset, works once and lasts 14 days, so levels can be played offline.
2. A finished play is stored on the headset and sent when there is a connection. The mod records nothing before the site said that the player has agreed, and deletes what waits when the site says that they have not, or when the headset is signed out.
3. The site accepts it if the time suffices. It keeps `playedUntil` for each player:

   ```
   start = later of (ticket issued, playedUntil)
   accept if start + length of the song ≤ now, then playedUntil = start + length of the song
   ```

   Nobody can report more music than time has passed, however many tickets they hold.

| Endpoint                              | For                                                          |
| ------------------------------------- | ------------------------------------------------------------ |
| `GET /api/v1/headset/ranking`         | Whether the player has agreed, and whether they are excluded |
| `POST /api/v1/headset/plays/tickets`  | New tickets, up to ten open ones                             |
| `POST /api/v1/headset/plays`          | One recording as the body, up to 3 MB                        |
| `GET /api/v1/levels/[id]/leaderboard` | A page of the board of a chart                               |
| `GET /api/levels/[id]/leaderboard`    | The same for the site's pages, for whoever is signed in      |
| `POST /api/plays/[id]/report`         | Reporting a play                                             |
| `GET /api/plays/[id]/replay`          | The recording of a play on a board, for everybody            |

A refused play answers `425` when too little time has passed and `410` when the ticket is not valid; the headset tries both again. After `404` (no such version), `409` (known movement), `413` and `422` it drops the play.

The tickets are asked for with `{}` as JSON and a recording goes as `application/octet-stream`: the framework refuses requests without a type, since a form of another site could send them.

Without consent the first answers `{"agreed": false}` and the next two refuse.

Plays with modifiers, in practice mode, with no-fail, with another speed, failed or left early are not sent.

## Recording

Little endian. Everything after the first eight bytes is one raw deflate stream; the reader stops at 12 MB unpacked.

| Part   | Content                                                                                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start  | `ACRP`, uint16 format version (1), uint16 zero; not compressed                                                                                                                      |
| Head   | uint32 length, then JSON: ticket, levelHash (sha256 of the archive), characteristic, difficulty, score, isLeftHanded, modVersion, gameVersion, startSeconds, frameCount, eventCount |
| Frames | 22 columns of frameCount values: the time since the last frame in 0.1 ms, then for the head, the left and the right saber x, y, z in millimetres and a rotation in four columns     |
| Events | 28 bytes each                                                                                                                                                                       |

There are at most 60 frames a second and at least 20. Of walls only the start matters; the mod leaves out the end. The time of a frame is rounded to 0.1 ms before the difference is taken: rounded differences would add up to a drift of half a second in a long song. The first frame has the difference 0 and is at `startSeconds`. A column holds differences to the value before (the first one to 0) as 16 bits, zigzag coded, all low bytes before all high bytes. That packs far better than plain numbers.

A rotation is a quaternion without its largest part: the index of that part (x, y, z, w), then the other three in their order, from -√½ to √½ in 2047 steps. The largest part is made positive.

An event:

| Bytes | Content                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------- |
| 0     | uint8 kind: cut, bad cut, miss, bomb hit, wall start, wall end                                      |
| 1     | uint8 colour of the note (0 left, 1 right), plus 2 for a link of a chain                            |
| 2     | int8 column, int8 row                                                                               |
| 4     | float32 when the note was due, float32 when it was hit, in song time                                |
| 12    | float32 speed of the saber                                                                          |
| 16    | 3 × int16 cut point in millimetres                                                                  |
| 22    | uint16 distance of the cut to the middle of the note in 0.1 mm                                      |
| 24    | uint16 swing before the cut, uint16 swing after it, in 0.01 % of a full one, as the game rates them |

The site looks up the note of an event by its time, place and colour in the stored level. For left-handed players the game mirrors the level, and so does the site.

## Checks

The client is open source. Nothing in it is secret, and no signature would prove anything. **Refused** are plays that contradict themselves:

- the score worked out from the events and the level's own notes is more than 1 % away from the reported one; the site's own number is the one that counts;
- notes without an event (more than 2 %, since the game leaves out the last ones of some songs) or with two, an event without a note, times outside the window in which a note can be cut;
- more than a quarter of the cuts (and at least five) that the recorded saber did not make: blade too far from the cut point, or speed that does not match the path. From 8 % on the play is flagged;
- frames that run backwards, have long gaps, or do not span the notes;
- no valid ticket or not enough time;
- a recording whose movement equals one that is already known.

**Flagged** for the queue, never punished automatically, are plays that are consistent but unusual: timing or accuracy with too little spread, speed or jerk beyond what people reach, perfectly repeated swings, a head that does not move.

What this does not catch:

- a recording made by a careful program that imitates human movement and spreads its errors;
- a real play by somebody else, or a play helped by slowed-down music when the times are rewritten and real time is waited out;
- a changed game that shows notes earlier, larger or in other colours;
- a copied play with enough noise added to its movement.

The queue exists because of these: whoever reaches the top is looked at by a person.

## Tables

| Table               | Holds                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `chart`             | level, author, versionNumber, archiveHash, characteristic, difficulty, stars, starsVersion, maxScore, noteCount, playerCount, verification     |
| `rankingPlayer`     | user, consentedAt, consentVersion, country, excluded, groove, countingPlays, playCount, averageAccuracy, pastPlaces, placeTakenAt, playedUntil |
| `rankingExclusion`  | user; outlives a withdrawn consent                                                                                                             |
| `playTicket`        | headset, user, issuedAt; deleted when used                                                                                                     |
| `play`              | chart, level, user, score, accuracy, groove, isBest, isCounting, verification, flags, measures, recording, movementHash, signature, receivedAt |
| `verificationEntry` | kind, subject, reasons, state, decidedBy, decidedAt, note, decidedStars; its key names the subject                                             |
| `playReport`        | play, reporter, text                                                                                                                           |
| `friendship`        | pair (unique), requester, addressee, state; one record for each pair                                                                           |
| `playerBlock`       | blocker, blocked                                                                                                                               |
| `suggestionOptOut`  | user; exists for players who do not want to be suggested                                                                                       |
| `activity`          | user, action, at, subjectKind, subject                                                                                                         |
| `activityObjection` | user; exists for accounts that objected to the log                                                                                             |

`rankingPlayer` also holds `trainingAllowedAt`, set while the player allows training the saber movement on their recordings. That is a choice of its own: recordings of anybody else must not be used for it.

`groove` on a play and on a player is worked out when something changes, so boards only read an index. The places of all players are taken once a day, in UTC, and the last seven are kept, for the arrows that show who moved up or down.

## Recordings and storage

An hourly job decides which recordings stay (`recordingRules`):

- a player's best or counting play keeps its recording while it is among the player's 30 best, among the first ten of its chart, or waiting in the queue; other best plays keep it for 7 days;
- a play the same player has beaten loses it with the next run;
- removed plays keep it for 30 days after the decision, plays of excluded players for 30 days after they came in, so that the decision can be explained.

Everybody can watch a play while it is on a board, has its recording, and its player agreed to the current text (`consentVersion`). The 3D preview plays the recording itself, so watching means downloading it. That makes copying a play easier: equal movement is refused, similar movement is flagged.

The scores stay. Withdrawing consent, deleting the level and deleting the account delete the recordings at once.

**Size.** Real recordings take 48 KB a minute at 45 frames a second, so about 64 KB at the usual 60, or 190 KB for a song of three minutes. A player with 30 best plays needs 5.7 MB. Per 1,000 players that is **about 6 GB if every one of them has 30 best plays**, and less than 1 GB if they have three on average. First places of charts and the plays of the last week come on top; 1,000 players who each set two new best plays a day add at most 2.7 GB for that week. The limit for one recording is 3 MB.

**Load.** Checking a play takes 2 to 37 ms of one core, a rating about 2 ms for 3,000 notes. A play is checked while nothing else changes the rankings, so one core takes a few dozen a second.

## Rights

`src/lib/server/rankings/rankingGuards.ts` holds two guards: `requireRankingModerator` for the queue, removals and exclusions, and `requireActivityReader` for the activity log and statistics per account. Every page and action uses one of them and nothing else.
