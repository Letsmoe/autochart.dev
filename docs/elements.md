# Light elements

A light show made of pieces: from single dots and lines up to ready-made shapes, put together in groups and moved with the song. `src/lib/elements/` holds the format, the shapes and the maths; it runs in the browser and on the server and needs neither DOM nor three.js. The mod plays the same shows.

## The files

Every difficulty has a show of its own. It lies next to the beatmap: `ExpertStandard.dat` has `ExpertStandard.elements.dat`, whatever the characteristic. Without the file there is no show. The unmodded game and other tools ignore these files, and they are not part of the hash by which scores find a level. `Info.dat` stays as it is; only the saber a mapper recommends is in it, see `sabers.md`.

```json
{
	"version": 1,
	"elements": [ … ],
	"groups": [ … ],
	"paths": { … },
	"stage": { "cues": [ … ] }
}
```

Only `version` and `elements` have to be there. **Whatever has its default is left out**, here and everywhere below; the tables name the defaults.

If two difficulties share a show, one file has it and the others name that one's beatmap without its ending:

```json
{ "version": 1, "sameAs": "ExpertStandard" }
```

`sameAs` may only name a difficulty whose file has a show itself. Upper and lower case do not matter in file names.

A small show: a cross of two lines that grow one after the other, then turn together.

```json
{
	"version": 1,
	"elements": [
		{ "id": "a", "kind": "line", "scale": [0.05, 3, 0.05], "color": "left" },
		{
			"id": "b",
			"kind": "line",
			"rotation": [0, 0, 90],
			"scale": [0.05, 3, 0.05],
			"color": "right"
		}
	],
	"groups": [
		{
			"id": "wheel",
			"members": ["a", "b"],
			"position": [0, 3, -20],
			"cues": [
				{
					"beat": 16,
					"duration": 2,
					"easing": "outBack",
					"delay": 0.25,
					"each": true,
					"scale": [0.05, 9, 0.05]
				},
				{
					"beat": 20,
					"repeat": 1000,
					"rotation": [
						[0, 0, 0, 0],
						[8, 0, 0, 360]
					]
				}
			]
		}
	]
}
```

## Places

As the player sees them, in metres: x to the right, y up from the floor, and notes come from negative z. `rotation` is in degrees and turns around z first, then x, then y, as in the game and the tools mappers know. The game's z points the other way: the mod negates z and the angles around x and y.

The origin is the floor between the player's feet. The platform is 3 m wide and 2 m deep, and notes need the space up to 1.45 m to each side and 3 m up. Half of the game's stages begin within 2.5 m of the middle; a typical one reaches 25 m to each side, 15 m up and 90 m ahead.

What is done to an element, from the outside to the inside:

mirror · move · Ry · Rx · Rz · motion · arrangement · motion with `each` · scale

And to a group: move by `position` · move to `pivot` · Ry · Rx · Rz · motion · scale · move back from `pivot`.

Only one of an element's two motions exists. Spacing and radius are metres, which `scale` does not change.

## Elements

| Field         | Values                                                                                              | Default                      |
| ------------- | --------------------------------------------------------------------------------------------------- | ---------------------------- |
| `id`          | 1 to 100 characters, once among all elements and groups                                             |                              |
| `kind`        | A piece, a ready-made shape, `uploaded` or `stageObject`                                            |                              |
| `position`    | x, y, z                                                                                             | `[0, 0, 0]`                  |
| `rotation`    | x, y, z in degrees                                                                                  | `[0, 0, 0]`                  |
| `scale`       | x, y, z; any number, also 0 and below                                                               | `[1, 1, 1]`                  |
| `brightness`  | 0 and up; at 0 the element is not there at all, whatever it is made of                              | 1                            |
| `color`       | See below; replaces the colours of all channels                                                     | that of each channel         |
| `look`        | Pieces only: `light`, `lamp`, `solid`, `glass`                                                      | `light`                      |
| `glow`        | How strong the haze around it is                                                                    | 1                            |
| `channels`    | What lights it, see below                                                                           | one that is always on, white |
| `arrangement` | `type` `single`, `row`, `ring`, `fan`; `count`, `spacing`, `twist`, `radius`, `degrees`             | `single`                     |
| `mirror`      | `none`, `same`, `swapped` (also on the other side of the lane)                                      | `none`                       |
| `motion`      | `type`, `axis`, `speed` (turns in a beat), `amount`, `each`; goes on around the place the cues give | none                         |
| `cues`        | What happens to it in the song                                                                      | none                         |

`shape` belongs to `uploaded`; `find`, `where`, `duplicates` and `relit` belong to `stageObject`.

An element is not drawn at brightness 0, or if two of its three scales are 0. A plate is still a plate with a single scale of 0.

**Pieces** are 1 metre in every direction they have, with their middle at the position. `scale` therefore is their size.

| Kind                                   |                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `dot`                                  | A round point of light that always faces the player                                 |
| `line`, `bar`                          | Upright, thin with a soft edge, and four-sided                                      |
| `plate`, `floor`                       | A square standing upright, and one lying flat                                       |
| `triangle`, `disc`                     | Flat and upright; the triangle's corners are lower left, lower right and top middle |
| `box`, `sphere`, `cylinder`, `capsule` | Solid shapes; the capsule's ends are pressed to a quarter of its height             |
| `arc`                                  | A quarter of a ring from the top to the right, 0.04 wide                            |
| `corner`                               | The upper right corner of a square, 0.04 wide                                       |

**Ready-made shapes** are the 20 of `kinds.ts`, such as `helix`, `portal` or `equalizer`. The neon bar and the neon triangle are `neonBar` and `neonTriangle`, since pieces have the short names.

**Looks:** `light` is added to whatever is behind it. `lamp` is added too, but hides what is behind it. `solid` is a plain surface in its colour. `glass` lets half of what is behind it through.

**A colour** is `left`, `right`, `white`, `leftBoost`, `rightBoost` or `#rrggbb`. In a list, there is one for each channel. In a channel, `light` stands for the colour of the light it follows. Colours are blended number by number in red, green and blue. More than full brightness is said by `brightness`. With `mirror` `swapped`, the other side has left and right swapped, both in the colours and in the lights 2 and 3.

**An arrangement** repeats the element. A `row` goes on by `spacing` and turns by `twist` from copy to copy; it is centred in x and begins at the element in y and z. A `ring` turns by `degrees / count` from copy to copy if `degrees` is 360 or more, otherwise by `degrees / (count − 1)`. A `fan` is centred around the element.

**Motions** are `spin`, `sway` (by `amount` degrees) and `float` (by `amount` metres) around or along `axis`, and `rings`, `leftLasers` and `rightLasers`, which turn as those of the stage do.

## Channels

| Field        | Values                                                                                          | Default    |
| ------------ | ----------------------------------------------------------------------------------------------- | ---------- |
| `light`      | `"always"`, `{ "event": 0–4 }` (a basic light), or `{ "group": 0–255 }` (a light group)         | `"always"` |
| `color`      | One colour                                                                                      | `white`    |
| `brightness` | 0 and up                                                                                        | 1          |
| `rest`       | 0 to 1, what is left of the brightness while the light is off                                   | 0          |
| `effect`     | `steady`, `pulse`, `breathe`, `chase` (from copy to copy), `sweep` and `flow` (along the shape) | `steady`   |
| `speed`      | Runs in a beat                                                                                  | 0.5        |
| `offset`     | 0 to 1, where in its run the effect starts                                                      | 0          |

A piece and an uploaded shape have one channel or two. The second one makes a gradient on pieces: from the lower to the upper end, on the floor from near to far, on arc and corner from start to end. A ready-made shape has as many as its kind says.

What a channel shows is its colour · (`rest` + (1 − `rest`) · the light), or for the colour `light` the light itself, times its `brightness`, the effect and the brightness of the element. The formulas of the effects are in `effects.ts`.

A light the stage does not have is replaced: event `n` by the coloured group number `n` modulo their count, a group by the event of its id modulo 5. So elements stay lit after a change of the stage. An effect that would run more than three times in a second runs at half its speed, or half of that.

## Uploaded shapes

`"kind": "uploaded", "shape": "<id>"` shows a 3D model from `/shapes`. `sabers.md` says how one is made, checked and stored. It has one channel or two, no `look`, and everything else other elements have.

- Its parts that shine take the first or the second colour and look like a `lamp`. Painted parts take the first colour like paint, never brighter than full.
- Parts with a colour of their own keep it. The light they give off by themselves follows the first channel: it is multiplied by the channel's luminance, up to 1.
- `sweep` and `flow` run through the shining parts from the shape's lowest to its highest point.
- For the flash limit, its light is the area of all its parts by six, as for the other shapes. A part with its own colour counts by its `glow` times the luminance of that colour; pictures are not looked at.
- The website draws at most 2,000,000 triangles of all copies of one uploaded shape together, so 100 copies of the largest ones. Further copies are left out, in the order of the file.
- Whoever may see the shape on the site sees it in the show, so that of a draft only its maker does. While a shape is loading or if it is gone, the rest of the show goes on without it.

## Parts of the stage

`"kind": "stageObject"` stands for something the game's stage already has, so that it can be hidden, moved or multiplied. This only fits the stage it was made for.

| Field        | Values                                                                          | Default |
| ------------ | ------------------------------------------------------------------------------- | ------- |
| `find`       | Its path in the game, with `*` for any number. Not the path of a file.          |         |
| `where`      | Where in the path that has to be: `whole`, `start`, `end`, `anywhere`           | `whole` |
| `duplicates` | Adds this many copies and leaves the original alone                             | 0       |
| `relit`      | `true`: `color` and `brightness` are those of its lamps, not of the part itself | `false` |

`position`, `rotation`, `scale`, `brightness`, `color`, `glow` and cues work as on other elements, with these differences:

- A field that is left out stays as the stage has it. So a field that is given counts even if it says what is the default elsewhere.
- `position` is a place in the world, not one within the part's parent.
- Brightness 0 hides the part, or with `relit` darkens its lamps.
- If several elements stand for one part, the last one in the file that says something about a field counts.
- Arrangement, mirror, motion, channels and look have no meaning here and are dropped.

**The mod** has the game's stages and changes all of this. **The website** has models of its own instead, built from the measures of the game's stages, and changes the parts that they have too (`src/lib/preview/stages/stageParts.ts`). These have the names and places of the game: what stands directly under `Environment`, everything that the lights move, and the rings, as in `BigTrackLaneRing(Clone)`. Parts deeper inside one of these are not told apart. Prism and Rock Mixtape 2 have no measures; there only `Environment`, `PlayersPlace`, `TrackMirror`, `TrackConstruction` and the edges of the track (`GlowLineL`, `NeonTubeDirectionalL`, `…R`) are known.

They can be hidden, moved, turned and scaled, also by groups, and `relit` with brightness 0 puts out their lamps. Not shown are colours, brightness between 0 and 1, and duplicates. Whatever the website's stage does not have, and all parts of a stage from the visitor's own copy of the game, appears as a frame of 1 m, only in the editor while elements are being edited.

## Groups

A group holds elements and other groups, and everything a cue can do to an element it can do to a group.

| Field                           | Values                                                                                                     | Default         |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------- |
| `id`                            | As for elements                                                                                            |                 |
| `members`                       | Ids, or `{ "id", "from", "to" }` for a member that is only in it between two beats                         |                 |
| `position`, `rotation`, `scale` | Moves all members together                                                                                 | changes nothing |
| `pivot`                         | The point it turns and grows around                                                                        | `[0, 0, 0]`     |
| `brightness`, `glow`            | Multiply those of the members                                                                              | 1               |
| `color`                         | Replaces that of the members                                                                               | none            |
| `motion`                        | As for elements                                                                                            | none            |
| `order`                         | In which order a delay goes through the members: `listed`, `middle`, `distance` (from the pivot), `random` | `listed`        |
| `seed`                          | A whole number for `random`, up to 4294967295                                                              | 0               |
| `cues`                          | As for elements                                                                                            | none            |

**An element may be in any number of groups**, such as "left half" and "every second one". These rules say what comes out:

1. **A group may only hold groups that stand above it in the file.** So nothing can contain itself, and the file has an order from the inside to the outside.
2. An element is moved by its own place first and then by every group it is in, directly or through other groups, in the order of the file. Each group counts once.
3. The brightness of all of them is multiplied, and so is the glow.
4. The last of them that has a colour decides.
5. A group that has not been moved changes nothing. So it does not matter for the look whether an element is in it.

**Timed members** are in the group for `from` ≤ beat < `to`. A member may be listed several times and is then in it during each of these spans, with the place in the order that the first one has. If groups hold each other, the spans of all of them have to hold. Cues with `each` reach a member at any time.

**Orders.** `middle` counts from the middle of the list to both ends. `distance` goes by the places at rest; members whose distances differ by less than a millimetre go together. `random` shuffles the list with `seed`, the same way everywhere (`memberOrder.ts`).

## Cues

A cue says: from this beat on, do this. What it does not mention stays as it is.

| Field      | Values                                                                                         | Default                                          |
| ---------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `beat`     | When it begins, in the beats of the level                                                      |                                                  |
| `duration` | Beats until the value is reached, or how long one run of a path is                             | 0: at once; for a path: its last time            |
| `easing`   | One of the easings below, for the whole cue                                                    | `linear`                                         |
| `repeat`   | How many more times it runs                                                                    | 0                                                |
| `delay`    | Beats from copy to copy, or in a group from member to member; below 0 the last one goes first  | 0                                                |
| `turn`     | `short`: turns the shortest way from one rotation to the next                                  | each angle by itself, so 0 to 360 is a full turn |
| `each`     | Groups only: `true` sets the value of every member itself, as if the cue stood in its own list | `false`                                          |

What it changes: `position`, `rotation`, `scale`, `brightness`, `color`, `glow`, and for elements with copies `spacing`, `twist`, `radius` and `degrees`. Each of them is one of three things:

- **A value:** goes there from wherever it is at that moment. `"position": [0, 4, -30]`
- **A path:** a list of points, each with its time in beats since the cue began, the value, and if needed an easing for the way to it and `"spline"` for a smooth curve through the points around it (Catmull-Rom). `"position": [[0, 0, 4, -30], [2, 0, 9, -30, "outQuad"], [4, 0, 4, 0, "inSine", "spline"]]`. Before its first point and after its last one, the value stays that of the point. Two points may have the same time, for a jump.
- **A named path:** `{ "path": "wave" }`, from `paths`, a list of paths by name. Several cues can share one.

Easings are `linear`, `step`, and `in`, `out` and `inOut` with `Sine`, `Quad`, `Cubic`, `Quart`, `Quint`, `Expo`, `Circ`, `Back`, `Elastic` or `Bounce`, such as `inOutSine`: the same curves as in Noodle Extensions and Chroma without their `ease` in front (`easings.ts`).

Any moment follows from its beat alone:

- Every field goes by itself. The cue about it that began last counts, and cuts off the one before; it starts from the value that one had then.
- Of cues that begin at the same beat, one of the element itself comes before those of its groups with `each`, and those come in the order of the file; the last one counts.
- `each` replaces what the member has, while a group's other cues are added to it. So `each` with `scale` makes every line longer where it is; without it, the whole wheel grows.
- A group without a `color` has none until its first cue with one. That colour is there at once.
- `spline` between rotations goes angle by angle, also with `turn`.
- For visitors who prefer little motion, everything is at once where it goes; only its light fades.

Cues count beats, not seconds, on the site and in the mod alike: both follow the tempo changes of the difficulty.

## The stage's light and fog

`stage.cues` are cues with `brightness` from 0 to 1, which dims the lights of the stage; at 0 only the player's platform is left of it. Elements that follow a light still do. `fogDensity`, `fogOffset`, `fogFloor` and `fogHeight` change the fog and are the numbers the game knows as attenuation, offset, startY and height. The website only shows a `fogDensity` below 0.0005, by thinning its air in proportion; the other three only change the game.

## What is checked

There is no limit on how many elements, copies, groups, cues or points there are, nor on sizes, places or times. A file is refused only for these reasons:

| Check                                                                        | Why                                        | The most in 329 real shows |
| ---------------------------------------------------------------------------- | ------------------------------------------ | -------------------------- |
| 64 MB in one file, 128 MB in all of a level, shared ones once                | The server and the headset have to hold it | 23.9 MB and 41.6 MB        |
| 100,000 elements, each copy and duplicate counted                            | `"count": 1000000000` is a few bytes       | 6,270                      |
| 1,000,000 times that one of them is in a group, directly or not              | Groups in groups multiply                  | 126,371                    |
| Every number is finite, every word is known                                  | Anything else has no meaning               |                            |
| Every id exists once, every member, path and difficulty that is named exists |                                            |                            |
| Groups only hold what stands above them                                      | No circles                                 |                            |

Reading takes time in proportion to the size of the file. Unknown fields are dropped. The website refuses a level whose file is wrong; the mod checks again and then plays the level without its elements.

A published level may have 40 MB zipped and 200 MB unpacked, one that is being worked on 20 MB zipped without its song. The largest of the real shows took 7 MB zipped, over all difficulties.

## The flash limit

Flashing light can cause seizures. No place in the picture, and not the picture as a whole, may flash more than three times in a second, whatever the level asks for. The website and the mod apply the same rule to every frame of a running song, after everything else (`flashLimit.ts`):

1. The view around the player's eyes, 1.7 m above the floor, is divided into 384 fields of about 11 degrees: 8 × 8 on each side of a cube. The light of an element counts in the field it is seen in, by its brightness and by how large it looks from there. The whole picture is the sum of all fields, by sixteen. The dimming of the stage counts in the whole.
2. In each field and in the whole, a flash is a rise of the light by a tenth or more after a fall by as much, as in the guidelines for accessible web pages. Saturated red is counted once more by itself.
3. If a fourth rise would come within one second, it waits: what wants to become brighter there stays as it was. Whatever becomes darker or stays the same is left alone.

So thousands of dots may twinkle and lights may run along a line, because while one goes on another goes off. The same dots all together may not flash quicker than three times a second. The light show of the stage itself is not counted, nor are `sweep` and `flow`, which only move light along a shape.

## Test cases

`tests/cases/elements.json` says what comes out of shows, so that every program that plays them can be held against it. `bun tools/decoration/cases.ts` writes it from `tests/support/elementCases.ts`; the website's own tests and those of the mod read it.

| Part           |                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `surroundings` | The lights, colours and turns of the stage that all cases assume                                  |
| `shows`        | Shows, and for some beats the place and light of everything in them and what is left of the stage |
| `flashes`      | Shows frame by frame with what the flash limit leaves of them                                     |
| `ranks`        | Orders of members                                                                                 |
| `sizes`        | How much light each ready-made shape gives, for the flash limit                                   |
| `folders`      | Files of a level, and which difficulty gets which show                                            |
| `refused`      | Files that have to be refused                                                                     |

`bun tools/decoration/export.ts <folder>` writes the shapes for the mod: first the pieces, then the ready-made shapes. The triangles of pieces are counterclockwise as seen from outside.

## The play lane

`playLane.ts` knows the box notes fly through. The editor warns when an element comes into it at any time of the song while it can be seen. It does not refuse: an element may come close on purpose, and players see it before the level is played.

## Taking shapes apart

`src/lib/editor/takeApart.ts` replaces a ready-made shape, or a piece with copies, by single pieces in a group that has its place, its motion and its cues. It looks nearly the same. What cannot be kept exactly comes back as a list of `losses`, in words for the mapper. Uploaded shapes and parts of the stage cannot be taken apart.

## Shows from Chroma and Noodle Extensions

What a mapper has there, and what becomes of it here:

| There                                                            | Here                                                                                                         |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Geometry: Cube, Sphere, Cylinder, Capsule, Plane, Quad, Triangle | `box`, `sphere`, `cylinder` and `capsule` (twice as high), `floor` (ten times as large), `plate`, `triangle` |
| Standard, BTSPillar, Interscope…                                 | `solid`                                                                                                      |
| OpaqueLight, TransparentLight, BillieWater                       | `lamp`, `light`, `glass`                                                                                     |
| A track                                                          | Cues of the element, or a group with `each` if several objects are on it                                     |
| A parent track                                                   | A group                                                                                                      |
| A parent set during the song                                     | A member with `from` and `to`                                                                                |
| A child that stays where it is when it gets a parent             | One more group around it that undoes the parent's place at that beat                                         |
| AnimateTrack, point definitions, repeat, easings, splines        | Cues, paths, `repeat`, easings, `spline`                                                                     |
| A material's track, or its colour over time                      | A group with `each` and `color`                                                                              |
| Light events for single light ids                                | A group for each id, with cues for `brightness` and `color`                                                  |
| Environment objects: hidden, moved, duplicated                   | `stageObject`                                                                                                |
| Light ids given to environment objects                           | `stageObject` with `relit`                                                                                   |
| The fog                                                          | `stage.cues`                                                                                                 |
| The player flying through the scene                              | Two groups around everything else that move and turn the other way                                           |

A converter written for this comparison took 329 real shows over. Of 909,057 places at sampled moments, 0.16 % differ from an independent calculation, and of 653,129 colours 0.15 %; 312 shows have no difference at all.

Only approximately: a light fading between two colours of different brightness, places of environment objects within a parent, and colours blended in HSV, which become several points.

Not expressible: Vivify's own models, shaders and screen effects; surfaces lit by the lights of the level; the paths, sizes and dissolving of notes and walls, which belong to the notes and not to the lights; moving the head or the hands by themselves; and searches of stage objects by patterns that need more than `*`.
