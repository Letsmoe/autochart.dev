# Takedowns

**Needs legal review.** The statements, mails, deadlines and legal pages were written from the texts
of the laws below, not by a lawyer. The operator has to have them checked before uploads are opened.

Code: `src/lib/server/takedowns/`. Statement and mail texts: `texts.ts` (replaceable with
`TAKEDOWN_TEXTS_FILE`, a JSON object with the same keys). Deadlines and limits: `rules.ts`, see
`.env.example`.

## Course of a notice

| State         | Meaning                                                          | Level |
| ------------- | ---------------------------------------------------------------- | ----- |
| `unconfirmed` | Sent, waiting for the sender to follow the mailed link           | up    |
| `expired`     | Not confirmed within 48 hours                                    | up    |
| `held`        | Waiting for the operator: unusual sender, or wrong before        | up    |
| `active`      | Taken down, a counter-notice is possible                         | down  |
| `countered`   | Counter-notice passed on, the level returns on the set day       | down  |
| `upheld`      | Court action reported, or no counter-notice in time (files gone) | down  |
| `restored`    | Returned after an unanswered counter-notice                      | up    |
| `withdrawn`   | Withdrawn by its sender                                          | up    |
| `rejected`    | Rejected by the operator                                         | up    |

A level is down while any notice against it is `active`, `countered` or `upheld`.

**Sabers and shapes** go through the same process. `subjects.ts` tells what a notice is about:
`subjectKind` is `level` (also if it is missing), `saber` or `shape`, and `levelId` and `levelTitle`
then name that saber or shape. The texts say `{kind}` where they mean any of them.

**Strikes** (`strikes.ts`): one for each level, saber or shape with an `active` or `upheld` notice, and those that
moderators give, with a reason, on the account's admin page. Each counts for a year. Three suspend the
account, and the suspension is lifted when the count drops. A moderator who lifts it forgives the
strikes so far. Moderators can also ban an account for a time or for good. Admins get neither, since
false notices could otherwise lock out the only one who can reject them. Everybody sees their own
strikes in the settings.

**Staydown** (`staydown.ts`): while a level is down, uploads with the song of any of its versions are
refused, and so are songs a moderator blocked on `/admin/songs`. Songs are compared by a fingerprint
of their sound (`src/lib/server/songs/`, Chromaprint), so another file, format, quality or volume, or
a cut-off start, does not get past it. A song that was sped up by more than about one percent,
pitched or played anew does. The operator's queue lists other levels with the same recording.

The model of a saber or shape is refused while a notice stands against it, or while a moderator has it removed. It
is compared by the hash of the file the site made from the upload, so the same mesh is recognised
however the `.glb` was packed, but any change to the mesh gets past it.

Only publishing is refused, and a refusal is no strike. The editor takes any song. Accounts keep the
songs of unfinished levels for their owner alone (`progressSongs.ts`); a blocked file is neither taken
nor given back, and then the song stays in the visitor's browser. These private songs are compared by
their hash, not by their sound. The page for publishing asks ahead (`GET /api/songs/<hash>`) and switches its
button off for a song file the site knows as blocked; another file with the recording is found when it
is uploaded. The maker of a level that is down can still open its charts in the editor
(`ownCharts.ts`): they come without song and cover, so nothing under a notice is served.

Deadlines run in a job every 30 seconds. All state is in the database and each step is written
together with its mails in one transaction, so a restart neither loses nor repeats a step. A mail
can be sent twice if the server stops between sending and recording it. Run one instance of the app.

Business days are Monday to Friday except `TAKEDOWN_HOLIDAYS`, counted in UTC.

## How long records are kept

`takedowns/retention.ts` deletes old notices, `server/retention.ts` everything else the privacy
notice gives a time for.

| Record                                             | Kept                                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Unconfirmed notice                                 | 30 days (`TAKEDOWN_UNCONFIRMED_DAYS`)                                                                 |
| Notice that was withdrawn, rejected or countered   | 3 years after its last step (`TAKEDOWN_RECORD_YEARS`)                                                 |
| Final notice                                       | the same, then only the level and its songs or the saber or shape and its model, so they stay blocked |
| Notice with a reported court action                | until the operator rejects it once the case is over, then as above                                    |
| Strikes, decisions of moderators, resolved reports | 3 years (`TAKEDOWN_RECORD_YEARS`)                                                                     |
| Expired sessions and links, counters against abuse | an hour, a day                                                                                        |

## What the law asks for, and where it is

### 17 U.S.C. 512 (United States, DMCA)

| Provision                                                                       | Here                                                                   |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| (c)(2) designated agent, published and registered with the Copyright Office     | `AGENT_*`, shown on `/legal/copyright`; registration is the operator's |
| (c)(3)(A)(i) signature of a person authorised to act                            | typed signature on the notice form                                     |
| (c)(3)(A)(ii) identification of the work                                        | "Which work is used"                                                   |
| (c)(3)(A)(iii) identification of the material and where it is                   | address of the level                                                   |
| (c)(3)(A)(iv) address, telephone number, mail address                           | notice form (telephone optional there, see open points)                |
| (c)(3)(A)(v) good faith belief                                                  | `goodFaithStatement`                                                   |
| (c)(3)(A)(vi) accuracy, and authority under penalty of perjury                  | `accuracyStatement`                                                    |
| (g)(2)(A) tell the uploader about the removal                                   | mail at takedown                                                       |
| (g)(2)(B) pass on the counter-notice, say that the material returns in 10 days  | mail with the whole counter-notice                                     |
| (g)(2)(C) return not less than 10 nor more than 14 business days later          | job, after the 10th; stays down if a court action is reported          |
| (g)(3)(A) signature of the subscriber                                           | counter-notice form                                                    |
| (g)(3)(B) identification of the material and where it was                       | the form belongs to one level                                          |
| (g)(3)(C) statement under penalty of perjury of mistake or misidentification    | `mistakeStatement`                                                     |
| (g)(3)(D) name, address, telephone, consent to jurisdiction, service of process | counter-notice form and `jurisdictionStatement`                        |
| (i)(1)(A) repeat infringer policy, told to users                                | strikes; `/legal/copyright` and `/legal/terms`                         |

### Regulation (EU) 2022/2065 (Digital Services Act)

| Provision                                                                             | Here                                                                    |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| art. 16(2)(a) substantiated explanation why the content is illegal                    | "Why the use is not allowed"                                            |
| art. 16(2)(b) exact electronic location                                               | address of the level                                                    |
| art. 16(2)(c) name and mail address of the sender                                     | notice form                                                             |
| art. 16(2)(d) statement of bona fide belief in accuracy and completeness              | `completenessStatement`                                                 |
| art. 16(4) confirmation of receipt                                                    | mail after confirmation                                                 |
| art. 16(5) decision told to the sender, with redress                                  | the same mail, or the held mail followed by it                          |
| art. 16(6) timely and diligent; say when automated means were used                    | automatic; `automatedMeans`                                             |
| art. 17(1), (3) statement of reasons: scope, facts, automation, legal ground, redress | uploader's mail at takedown; `moderationBody` for moderators' decisions |
| art. 20(1) internal complaint handling for at least six months                        | objection form behind the mailed links, 184 days                        |
| art. 20(4), (6) decide diligently, reverse, inform with reasons; not only by machine  | operator queue; a person answers, `complaintBody`                       |
| art. 21 out-of-court dispute settlement, to be named                                  | `redress`                                                               |

Article 19 exempts micro and small enterprises from the section that holds article 20; the
objection process is offered regardless. Whether articles 16 and 17 and the duties on points of
contact (11, 12), terms (14) and transparency reports (15) apply in the operator's case is for the
legal review.

## Open points for the review

- The notice form leaves the telephone number optional; 512(c)(3)(A)(iv) asks for it where
  available.
- Senders confirm by mail before anything happens. The operator is told of a notice that nobody
  confirmed in time, and can put it into effect from the queue, since it may count without the
  confirmation. A notice sent to the designated agent by other
  means has to be entered into the form on the sender's behalf; there is no separate entry for the
  operator.
- Whether the times in "How long records are kept" fit.
- "Three upheld ones" is read as: strikes count from the takedown and are given back when the notice
  is withdrawn, rejected or countered.
