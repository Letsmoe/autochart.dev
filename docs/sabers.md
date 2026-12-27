# Sabers

Players choose what they hold. AutoChart brings its own designs (`src/lib/sabers/designs.ts`), and anybody with an account can publish more as `.glb` files at `/sabers/publish`. All of them take the colours of the player.

## Making a saber

- One `.glb` file with everything in it, up to 8 MB. Export from Blender as "glTF Binary" with images as PNG and without compression.
- The hand holds the origin. The blade points up (+y in glTF, +z in Blender) and ends 0.5 to 1.5 m above the origin; the game cuts along the first metre. The handle may reach 0.5 m below it. Nothing may be further than 0.4 m to the side.
- Up to 20,000 triangles, 30,000 corners, 16 materials and 4 textures of 1024 × 1024 pixels.
- The names of the materials say what takes a colour:

| Material     | Look                                                   |
| ------------ | ------------------------------------------------------ |
| `SaberColor` | Painted in the colour of the hand that holds it        |
| `SaberGlow`  | Shines in that colour                                  |
| `OtherColor` | Shines in the colour of the other hand                 |
| Any other    | Keeps its own colour, picture, metalness and roughness |

At least one part has to use one of the first two, so that players can tell their hands apart. Bones, shape keys and lines are refused; animations, lights and cameras are left out.

## Shapes for light shows

At `/shapes/publish`, anybody with an account can publish 3D models for the light shows of levels. They are uploaded, checked, stored and moderated exactly like sabers; the rest of this page holds for both. What differs:

- Nothing has to be upright or have a certain size: a shape may reach up to 100 m from its origin. It faces the player along +z in glTF (−y in Blender) and turns and grows around the origin.
- No part has to take a colour. The names of the materials are

| Material     | Look                                                                       |
| ------------ | -------------------------------------------------------------------------- |
| `ShapeGlow`  | Shines in the first colour of the light element                            |
| `OtherColor` | Shines in its second colour                                                |
| `ShapeColor` | Painted in the first colour                                                |
| Any other    | Keeps its own look; light of its own follows the brightness of the element |

- The names `SaberColor` and `SaberGlow` mean the same as `ShapeColor` and `ShapeGlow`.
- An account may have 50 of them besides 50 sabers.
- Who deletes a shape takes it out of the shows of all levels, and the question before says so.

`elements.md` says how a light element uses one.

## What happens to an upload

An upload is hostile until shown otherwise. `src/lib/sabers/glb/` reads it with an own small parser, in the browser for the preview and again on the server:

- Every index, offset and count is checked. The numbers of nodes, triangles and corners are limited by what would be drawn, not by the size of the file.
- References to other files, extensions a reader would have to know, and nodes met twice are refused.
- Pictures are unpacked by an own PNG reader that stops at the size their header states, and are written anew. JPEG is refused.
- Only shapes, colours and pictures are taken over into the site's own format. Names, comments and everything unknown stay behind.

The original file is never stored or served.

## The file format

`src/lib/sabers/format.ts` writes and reads it. The mod loads it without a library for glTF. Everything is little-endian.

**Header**, 32 bytes, all `uint32`: `"ACSB"` for a saber or `"ACSM"` for a shape, version (1), length of the file, number of vertices, of indices, of parts, of textures, and 0.

**Parts**, 32 bytes each:

| Offset | Type       | Meaning                                                                                                   |
| ------ | ---------- | --------------------------------------------------------------------------------------------------------- |
| 0      | `uint8`    | 0 own colour, 1 painted in the saber's colour, 2 shining in it, 3 shining in the colour of the other hand |
| 1      | `uint8`    | Number of the texture, or 255                                                                             |
| 2      | `uint16`   | 0                                                                                                         |
| 4      | `uint8` ×4 | Red, green and blue in sRGB, and 0                                                                        |
| 8      | `uint32`   | First index                                                                                               |
| 12     | `uint32`   | Number of indices                                                                                         |
| 16     | `float32`  | Metalness, 0 to 1                                                                                         |
| 20     | `float32`  | Roughness, 0 to 1                                                                                         |
| 24     | `float32`  | How much light an own colour gives off, 0 to 4                                                            |
| 28     | `uint32`   | 0                                                                                                         |

**Textures**, 8 bytes each: `uint32` offset from the start of the file, `uint32` length.

**Vertices**, 32 bytes each, `float32`: position in metres, normal, and the place in the texture, from its top left corner.

**Indices**, `uint16`, three to a triangle, counterclockwise from the front, filled up to a multiple of 4 bytes. Both sides of a triangle should be visible.

**Texture files**: PNG, 8-bit RGB without interlacing, each filled up to a multiple of 4 bytes.

For a shape, 1, 2 and 3 in the first field of a part stand for painted in the first colour, shining in it, and shining in the second colour.

In the file the blade points along y, in the game along z: the mod swaps the two and draws both sides of a triangle. The places in a shape are those of light elements, so there the mod negates z.

## Rights

The form asks for two statements: that the uploader made the saber or holds the rights to it, and a licence for the site to store it and hand it out. `src/lib/shared/saberLicence.ts` has their words and a version. The record of a saber keeps the version and the time of the consent; new words get a new version.

Reports, moderation, notices, strikes, counter-notices and the deletion with the account work as for levels. A notice names a level, a saber or a shape (`subjectKind`). While one stands against a saber or shape, or after a moderator removed it, the same model is refused, recognised by the hash of its file.

## API for the mod

- `GET /api/v1/sabers?query=&sort=new|downloads&page=0` answers `{ sabers: PublicSaber[], hasMore: boolean }`, 20 a page.
- `GET /api/v1/sabers/<id>` answers a `PublicSaber`, or `404`.

```ts
interface PublicSaber {
	id: string;
	title: string;
	description: string;
	maker: string;
	downloads: number;
	publishedAt: string; // ISO 8601
	modelUrl: string; // absolute; never changes its content
	modelBytes: number;
	modelSha256: string;
}
```

The designs of AutoChart are part of the mod and not in this list.

`GET /api/v1/shapes` answers `{ shapes: PublicSaber[], hasMore: boolean }`, and `GET /api/v1/shapes/<id>` one of them or `404`. `modelUrl` then ends in `.shape`.
