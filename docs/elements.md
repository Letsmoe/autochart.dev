# Light shows

A light show is a list of glowing lines, dots and shapes, and of what they do during the song. You normally build one in the editor. This page describes the file behind it, for people who write their own tools or work on the mod.

## The file

Each difficulty can have its own show, next to its beatmap: `ExpertStandard.dat` goes with `ExpertStandard.elements.dat`. Without the mod, the game ignores it.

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
			"id": "cross",
			"members": ["a", "b"],
			"position": [0, 3, -20],
			"cues": [
				{ "beat": 16, "duration": 2, "easing": "outBack", "each": true, "scale": [0.05, 9, 0.05] },
				{ "beat": 20, "duration": 8, "rotation": [0, 0, 360] }
			]
		}
	]
}
```

This is a cross made of two lines, 20 metres in front of the player. At beat 16 both lines grow, and at beat 20 the cross makes a full turn.

Only `version` and `elements` are required. There can also be `groups`, `paths` and `stage`. Leave out any field that has its default value.

To use the same show for several difficulties, store it once and point to it from the others: `{ "version": 1, "sameAs": "ExpertStandard" }`.

## Positions

Everything is in metres, seen from the player: x goes right, y goes up, and notes come from negative z. The origin is on the floor between the player's feet. Rotations are in degrees and turn around z first, then x, then y.

The game's z axis points the other way, so the mod flips z and the rotations around x and y.

Notes need the space up to 1.45 m to each side and 3 m up. The editor warns you if something gets in the way.

## Elements

| Field         | What it does                                                            | Default           |
| ------------- | ----------------------------------------------------------------------- | ----------------- |
| `id`          | Up to 100 characters, not used by any other element or group            |                   |
| `kind`        | What it is, see [Kinds](#kinds)                                         |                   |
| `position`    | x, y, z                                                                 | `[0, 0, 0]`       |
| `rotation`    | x, y, z                                                                 | `[0, 0, 0]`       |
| `scale`       | x, y, z                                                                 | `[1, 1, 1]`       |
| `brightness`  | How bright it is. 0 hides it.                                           | 1                 |
| `color`       | One colour for all of it, or a list with one per channel                | from its channels |
| `look`        | `light`, `lamp` (hides what's behind it), `solid` or `glass`            | `light`           |
| `glow`        | How strong the haze around it is                                        | 1                 |
| `channels`    | Which lights it follows, see [Channels](#channels)                      | always on, white  |
| `arrangement` | Repeats it, see [Copies and motion](#copies-and-motion)                 | no copies         |
| `mirror`      | `none`, `same`, or `swapped` for the opposite colours on the other side | `none`            |
| `motion`      | Keeps it moving, see [Copies and motion](#copies-and-motion)            | none              |
| `cues`        | What it does during the song, see [Cues](#cues)                         | none              |

### Kinds

- **Pieces** are one metre in size, so `scale` is their real size: `dot`, `line`, `bar`, `plate`, `floor`, `triangle`, `disc`, `box`, `sphere`, `cylinder`, `capsule`, `arc` (a quarter of a ring) and `corner`. Only pieces have a `look`.
- **Ready-made shapes** such as `helix`, `portal` or `equalizer`. The full list is in `src/lib/elements/kinds.ts`.
- **`uploaded`** shows a shape from the site. Put its id in `shape`. [sabers.md](sabers.md) explains how to make one.
- **`stageObject`** changes something in the game's stage, see [Changing the stage](#changing-the-stage).

### Colours

A colour is `left`, `right`, `white`, `leftBoost`, `rightBoost` or a hex value like `#ff8800`. `light` takes the colour of the light the channel follows.

### Copies and motion

An `arrangement` has a `type`:

- `row` places copies next to each other. `spacing` is the distance, and `twist` turns each copy a bit more than the last.
- `ring` places them in a circle.
- `fan` spreads them out from one point.

`count`, `radius` and `degrees` set how many there are, how far out they are and how far around they go.

A `motion` runs through the whole song. Its `type` is `spin`, `sway` or `float`, with an `axis`, a `speed` in turns per beat, and an `amount` in degrees or metres. `rings`, `leftLasers` and `rightLasers` turn together with those of the stage. With `each`, every copy moves by itself.

## Channels

A channel connects an element to a light in the level. Pieces and uploaded shapes can have two, and pieces blend from one to the other.

| Field        | What it does                                                                       | Default    |
| ------------ | ---------------------------------------------------------------------------------- | ---------- |
| `light`      | `"always"`, `{ "event": 0 }` for basic lights or `{ "group": 0 }` for light groups | `"always"` |
| `color`      | A colour                                                                           | `white`    |
| `brightness` | How bright it is                                                                   | 1          |
| `rest`       | How much stays on while the light is off, 0 to 1                                   | 0          |
| `effect`     | `steady`, `pulse`, `breathe`, `chase`, `sweep` or `flow`                           | `steady`   |
| `speed`      | How often the effect runs per beat                                                 | 0.5        |
| `offset`     | Where the effect starts, 0 to 1                                                    | 0          |

If the stage doesn't have that light, another one takes its place, so your show still works on other stages.

## Groups

A group moves, colours and dims everything in it. It has `position`, `rotation`, `scale`, `brightness`, `color`, `glow`, `motion` and `cues`, just like an element, and also:

| Field     | What it does                                                                      | Default     |
| --------- | --------------------------------------------------------------------------------- | ----------- |
| `members` | Ids of elements and other groups                                                  |             |
| `pivot`   | The point it turns and grows around                                               | `[0, 0, 0]` |
| `order`   | Who goes first when a cue has a delay: `listed`, `middle`, `distance` or `random` | `listed`    |
| `seed`    | Changes the shuffle for `random`                                                  | 0           |

An element can be in several groups. They apply in the order of the file: movements add up, brightness and glow multiply, and the last group with a colour wins. A group can only contain groups that come before it in the file.

To add a member for only part of the song, write `{ "id": "a", "from": 16, "to": 32 }`.

## Cues

A cue changes something from a certain beat on. Whatever it doesn't mention stays the same.

| Field      | What it does                                                        | Default                      |
| ---------- | ------------------------------------------------------------------- | ---------------------------- |
| `beat`     | When it starts                                                      |                              |
| `duration` | How many beats it takes                                             | 0, or the length of its path |
| `easing`   | How it speeds up and slows down                                     | `linear`                     |
| `repeat`   | How many more times it runs                                         | 0                            |
| `delay`    | Beats between one copy or member and the next                       | 0                            |
| `turn`     | `short` takes the shortest way to a rotation                        | full turns count             |
| `each`     | Groups only: changes every member itself instead of the whole group | `false`                      |

A cue can change `position`, `rotation`, `scale`, `brightness`, `color` and `glow`, and for copies also `spacing`, `twist`, `radius` and `degrees`. Each of them can be:

- **a value** to move to: `"position": [0, 4, -30]`
- **a path** through several points, each starting with its beat: `"position": [[0, 0, 4, -30], [2, 0, 9, -30, "outQuad"], [4, 0, 4, 0, "spline"]]`. The beats count from the start of the cue. An easing is optional, and so is `spline`, which makes the curve smooth.
- **a named path** from `paths`, to use it more than once: `{ "path": "wave" }`

If two cues change the same thing, the later one takes over from wherever the first one got to.

The easings are the ones you know from Noodle Extensions, without `ease` in front: `inOutSine`, `outBack` and so on. `linear` and `step` work too.

## Changing the stage

A `stageObject` hides, moves or copies something the game's stage already has. This only works on the stage you made it for.

| Field        | What it does                                                             | Default |
| ------------ | ------------------------------------------------------------------------ | ------- |
| `find`       | Its path in the game, with `*` for any number                            |         |
| `where`      | Which part of the path has to match: `whole`, `start`, `end`, `anywhere` | `whole` |
| `duplicates` | Adds copies and keeps the original                                       | 0       |
| `relit`      | Changes the object's lamps, not the object                               | `false` |

Fields you leave out stay as they are in the stage. The website has its own simpler stages, so some changes only show in the game.

`stage.cues` change the whole stage. `brightness` dims its lights, and `fogDensity`, `fogOffset`, `fogFloor` and `fogHeight` change the fog.

## Limits

A show can have up to 100,000 elements, counting every copy, and 64 MB per file. All shows of a level together can have 128 MB. Elements can be in groups up to 1,000,000 times in total.

Unknown fields are ignored. If something else is wrong with the file, the site refuses the level, and the mod plays it without the show.

## The flash limit

Fast flashing can cause seizures. So the elements of a show can't make the picture, or any part of it, flash more than three times per second. If something is about to flash a fourth time, it doesn't get any brighter until enough time has passed. The stage's own lights are not limited.

The site and the mod must do this in exactly the same way. The code is in `src/lib/elements/flashLimit.ts`. Don't change it in only one of them.

## Saved stages

A stage saved from the editor holds the stage of the game, the colours and the show as it is when a song begins: cues that start later and members that join later are left out. The code is in `src/lib/stages/`.

When a saved stage is used, its elements and groups get ids like `stage.<stage id>.<unique>`. The site reads them to name the maker on the level's page, and to keep others from sharing the stage as their own.

## Test cases

`tests/cases/elements.json` has example shows and what should come out of them. The tests of the site and the mod both use it. After changing `tests/support/elementCases.ts`, write it again with `bun tools/decoration/cases.ts`.
