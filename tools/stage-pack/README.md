# Stage packs

The site draws its own models of the game's stages. A player who owns the game can show the previews and
the editor with the game's stages instead: the converter here reads them from the player's own copy, and
the site keeps the result in that browser. Nothing is uploaded.

The game's models are copyrighted. Do not share a pack, and do not add one to this repository.

## Converting

With [uv](https://docs.astral.sh/uv/) installed:

```sh
uv run tools/stage-pack/convert.py path/to/game.apk -o stage-pack.zip
```

Instead of an APK, the `Beat Saber_Data` folder of a PC installation can be given. Then load the zip on
the site under "Stages from your own copy of the game".

The converter only reads plain game files. It does not decrypt anything.

### What is converted

- Tried with the Quest version 1.28.0. PC installations and other versions are untried. Later versions
  may lay out their components differently.
- Only stages lit by the classic light events. Stages with light groups build their lamps while the game
  runs and are skipped, as is Kaleidoscope, in which no lamps are found.
- Static scenery, tube lights, lamps with a mesh, the rings and the circling lasers.
- Not converted: textures and materials, glows, fog, particles, mirrors, spectrograms and sounds.

## Format

A zip file with `pack.json` and one binary glTF 2.0 file per stage:

```json
{
	"format": "autochart-stage-pack",
	"version": 1,
	"stages": [
		{
			"environment": "DefaultEnvironment",
			"model": "DefaultEnvironment.glb",
			"lamps": [
				{ "node": "event-1", "event": 1 },
				{ "node": "lamp-7", "group": 3, "lamp": 0 }
			],
			"rings": [
				{
					"node": "ring-0",
					"index": 0,
					"spacing": 8,
					"closeSpacing": 3,
					"farSpacing": 8,
					"motion": { "turnDegrees": 90, "twistDegrees": 5, "turnRate": 4, "moveRate": 5 }
				}
			],
			"lasers": [{ "node": "laser-0", "side": "left", "number": 0, "axis": [0, 1, 0], "factor": 1 }]
		}
	],
	"cutSounds": { "beatSeconds": 0.01, "short": ["short-1.wav"], "long": ["long-1.wav"] }
}
```

- `environment` is the name a level's `Info.dat` uses. The model replaces the site's own for it.
- Coordinates are in metres in glTF's right-handed system: the player stands at the origin, y points up
  and the notes come from negative z.
- Materials in the model are ignored. Meshes under a lamp's node shine in the lamp's colour, all others
  are dark scenery.
- A lamp follows either a basic event type (`event`, 0 to 4: back, ring, left, right and centre lights)
  or one lamp of a light group (`group` and `lamp`). The converter writes only the former.
- A ring turns around the z axis through its node's origin with the ring events. `index` counts from the
  nearest ring. `spacing` is the distance between rings at the start; zoom events switch it between
  `closeSpacing` and `farSpacing`. In `motion`, an event turns the rings by `turnDegrees` and each ring up
  to `twistDegrees` further than the one before; the rates say how fast rings turn and move there.
- A laser's node turns around `axis`, in the node's own directions, with the laser speed events of its
  `side`. Lasers of the same `number` mirror each other. `factor` multiplies the angle.
- `cutSounds` is optional and replaces the editor's own cut sounds with sound files in the zip. The cut is
  `beatSeconds` after a sound's start; `short` ones are for cuts in quick succession. The converter does
  not write any.
- Models must not refer to anything by address (`uri`). Limits: 100 MB zipped, 200 MB unpacked, 40 MB
  per file, 200 files.
