# Sabers and shapes

You can upload your own sabers, and 3D shapes to use in light shows. Both are `.glb` files. This page explains how to make one, and what the converted file looks like if you want to read it in your own program.

## Making a saber

Export it from Blender as "glTF Binary", with PNG images and without compression.

- The origin is where the hand holds it. The blade points up, which is +z in Blender.
- The tip is 0.5 to 1.5 m above the origin. The game always cuts with the first metre, however long the blade looks.
- The handle can go down to 0.5 m below the origin, and nothing can stick out more than 0.4 m to the side.

The material names decide what takes the player's colours:

| Material      | What it does                          |
| ------------- | ------------------------------------- |
| `SaberColor`  | Painted in the colour of this hand    |
| `SaberGlow`   | Glows in the colour of this hand      |
| `OtherColor`  | Glows in the colour of the other hand |
| Anything else | Keeps its own look                    |

Use `SaberColor` or `SaberGlow` at least once, so players can tell their hands apart.

## Making a shape

A shape can reach up to 100 m from its origin. It faces the player along −y in Blender, and turns and grows around the origin.

| Material      | What it does                                     |
| ------------- | ------------------------------------------------ |
| `ShapeColor`  | Painted in the first colour of the light element |
| `ShapeGlow`   | Glows in the first colour                        |
| `OtherColor`  | Glows in the second colour                       |
| Anything else | Keeps its own look                               |

## Limits

Sabers and shapes can have up to 8 MB, 20,000 triangles, 30,000 vertices, 16 materials and 4 textures of 1024 × 1024 pixels. Bones, shape keys and loose lines don't work. Animations, lights and cameras are ignored.

## The converted file

The site turns every upload into a small format of its own, which the mod loads. All numbers are little-endian. The file has these parts, in this order:

**Header**, 32 bytes, eight values of 4 bytes. All but the first are `uint32`.

1. `ACSB` for a saber, `ACSM` for a shape
2. Version, currently 1
3. Size of the file in bytes
4. Number of vertices
5. Number of indices
6. Number of parts
7. Number of textures
8. Always 0

**Parts**, 32 bytes each. A part is a set of triangles with the same look.

| Offset | Type       | Meaning                                                 |
| ------ | ---------- | ------------------------------------------------------- |
| 0      | `uint8`    | Colour, see below                                       |
| 1      | `uint8`    | Which texture, or 255 for none                          |
| 2      | `uint16`   | Always 0                                                |
| 4      | `uint8` ×4 | Red, green, blue (sRGB), then 0                         |
| 8      | `uint32`   | First index                                             |
| 12     | `uint32`   | Number of indices                                       |
| 16     | `float32`  | Metalness, 0 to 1                                       |
| 20     | `float32`  | Roughness, 0 to 1                                       |
| 24     | `float32`  | How much it glows if it has a colour of its own, 0 to 4 |
| 28     | `uint32`   | Always 0                                                |

| Colour | On a saber              | On a shape             |
| ------ | ----------------------- | ---------------------- |
| 0      | Its own                 | Its own                |
| 1      | Painted, this hand      | Painted, first colour  |
| 2      | Glowing, this hand      | Glowing, first colour  |
| 3      | Glowing, the other hand | Glowing, second colour |

**Textures**, 8 bytes each: where the image starts in the file and how long it is, both `uint32`.

**Vertices**, 32 bytes each, all `float32`: position in metres (3), normal (3), texture position from the top left (2).

**Indices**, `uint16`, three for each triangle, counterclockwise from the front. The block is filled up to a multiple of 4 bytes.

**Images**, PNG with 8-bit RGB and no interlacing, each filled up to a multiple of 4 bytes.

The blade points along y here, but along z in the game, so the mod swaps the two. Shapes use the same directions as [light elements](elements.md#positions). Draw both sides of every triangle.
