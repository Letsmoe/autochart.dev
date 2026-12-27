# /// script
# requires-python = ">=3.11"
# dependencies = ["UnityPy==1.25.4", "numpy>=2"]
# ///
"""Makes a stage pack for the website from a player's own copy of the game. See README.md."""

import argparse
import json
import re
import shutil
import struct
import sys
import tempfile
import zipfile
from pathlib import Path

import numpy
import UnityPy
from UnityPy.classes import PPtr
from UnityPy.helpers.MeshHelper import MeshHandler

APK_DATA_PREFIX = "assets/bin/Data/"
# Stages lit by the classic events. The others build their lamps while the game runs.
GROUP_LIT_MARKER = "LightColorGroupEffectManager"
EVENT_TYPES = range(5)
RING_TURN_EVENT = 8
LASER_SIDES = {12: "left", 13: "right"}
MIRRORED_Z = numpy.diag([1.0, 1.0, -1.0, 1.0])
# Glows, fog and particles are drawn by the game's shaders and would be solid blocks here.
EFFECT_NAMES = re.compile(r"glow|fog|particle|shadow|mirror|bloom|smoke|dust", re.IGNORECASE)

BOX_CORNERS = numpy.array(
    [[x, y, z] for x in (-1, 1) for y in (0, 1) for z in (-1, 1)], dtype=numpy.float64
)
BOX_FACES = numpy.array(
    [
        [0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5],
        [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6],
        [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3],
    ]
)


class Part:
    """Triangles that share one material in the pack."""

    def __init__(self):
        self.vertices = []
        self.triangles = []
        self.vertex_count = 0

    def add(self, vertices, triangles, matrix):
        transformed = vertices @ matrix[:3, :3].T + matrix[:3, 3]
        transformed[:, 2] *= -1
        # Mirroring turns the triangles inside out, as does an odd number of negative scales.
        if numpy.linalg.det(matrix[:3, :3]) > 0:
            triangles = triangles[:, ::-1]
        self.vertices.append(transformed)
        self.triangles.append(triangles + self.vertex_count)
        self.vertex_count += len(transformed)


def script_name(reader):
    try:
        return reader.parse_monobehaviour_head().m_Script.read().m_ClassName
    except (FileNotFoundError, KeyError, ValueError, AttributeError):
        return ""


def fields_of(reader):
    """The serialized fields of a script component, after what every component starts with.

    The offsets read from them follow the field order of the game's classes in the version the converter was
    tried with (see README.md).
    """
    raw = reader.get_raw_data()
    name_length = struct.unpack_from("<i", raw, 28)[0]
    return raw[32 + (name_length + 3) // 4 * 4 :]


def pointed_at(reader, fields, offset):
    file_id, path_id = struct.unpack_from("<iq", fields, offset)
    if path_id == 0:
        return None
    return PPtr(m_FileID=file_id, m_PathID=path_id, assetsfile=reader.assets_file).deref()


def components_of(game_object):
    components = {}
    for entry in game_object.m_Component:
        pointer = entry.component
        try:
            reader = pointer.deref()
        except (FileNotFoundError, KeyError):
            continue
        name = reader.type.name
        if name == "MonoBehaviour":
            name = script_name(reader)
        components[name] = reader
    return components


def matrix_of(transform):
    rotation = transform.m_LocalRotation
    x, y, z, w = rotation.x, rotation.y, rotation.z, rotation.w
    turn = numpy.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )
    scale = transform.m_LocalScale
    position = transform.m_LocalPosition
    matrix = numpy.identity(4)
    matrix[:3, :3] = turn @ numpy.diag([scale.x, scale.y, scale.z])
    matrix[:3, 3] = [position.x, position.y, position.z]
    return matrix


def tube_of(fields):
    """The box of a tube light: it has a width, and a length along its y axis."""
    width = struct.unpack_from("<f", fields, 24)[0]
    length = struct.unpack_from("<f", fields, 32)[0]
    center = struct.unpack_from("<f", fields, 36)[0]
    vertices = BOX_CORNERS * [width / 2, length, width / 2]
    vertices[:, 1] -= center * length
    return vertices, BOX_FACES


def mesh_of(components):
    if "MeshFilter" not in components or "MeshRenderer" not in components:
        return None
    renderer = components["MeshRenderer"].read()
    if not renderer.m_Enabled or is_effect(renderer):
        return None
    try:
        handler = MeshHandler(components["MeshFilter"].read().m_Mesh.read())
        handler.process()
        triangles = [triangle for submesh in handler.get_triangles() for triangle in submesh]
    except (FileNotFoundError, KeyError, ValueError, AttributeError):
        return None
    if not triangles:
        return None
    vertices = numpy.array(handler.m_Vertices, dtype=numpy.float64)[:, :3]
    return vertices, numpy.array(triangles)


def material_name(pointer):
    try:
        return pointer.read().m_Name
    except (FileNotFoundError, KeyError, ValueError):
        return ""


def is_effect(renderer):
    return any(EFFECT_NAMES.search(material_name(pointer)) for pointer in renderer.m_Materials)


def lamp_event_of(components, events_by_light):
    for name in ("TubeBloomPrePassLightWithId", "InstancedMaterialLightWithId", "MaterialLightWithId"):
        if name in components:
            light_id = struct.unpack_from("<i", fields_of(components[name]), 0)[0]
            return events_by_light.get(light_id)
    return None


def shape_of(game_object, components, events_by_light):
    """The part a game object adds to, and its triangles; None for what is not drawn."""
    event = lamp_event_of(components, events_by_light)
    if event is not None and "TubeBloomPrePassLight" in components:
        return f"event-{event}", tube_of(fields_of(components["TubeBloomPrePassLight"]))
    if EFFECT_NAMES.search(game_object.m_Name) or "ParametricBoxController" in components:
        return None
    mesh = mesh_of(components)
    if mesh is None:
        return None
    if event is not None:
        return f"event-{event}", mesh
    return "static", mesh


def collect(transform, path_id, matrix, events_by_light, parts, lasers):
    """Adds what hangs on a transform to the parts; what turns as a laser goes to that laser."""
    laser = lasers.get(path_id)
    if laser is not None:
        laser["matrix"] = matrix
        # Lasers inside a laser turn with it.
        parts, lasers, matrix = laser["parts"], {}, numpy.identity(4)
    game_object = transform.m_GameObject.read()
    components = components_of(game_object)
    shape = shape_of(game_object, components, events_by_light)
    if shape is not None:
        name, (vertices, triangles) = shape
        parts.setdefault(name, Part()).add(vertices, triangles, matrix)
    for child in transform.m_Children:
        child_transform = child.read()
        if child_transform.m_GameObject.read().m_IsActive:
            child_matrix = matrix @ matrix_of(child_transform)
            collect(child_transform, child.m_PathID, child_matrix, events_by_light, parts, lasers)


def transform_of(game_object):
    components = components_of(game_object)
    return components["Transform"].read()


def world_matrix(transform):
    matrix = matrix_of(transform)
    while transform.m_Father.m_PathID != 0:
        transform = transform.m_Father.read()
        matrix = matrix_of(transform) @ matrix
    return matrix


def events_by_light_of(scripts):
    events = {}
    for reader in scripts.get("LightSwitchEventEffect", []):
        light_id, event = struct.unpack("<ii", fields_of(reader)[-8:])
        if event in EVENT_TYPES:
            events[light_id] = event
    return events


def zooms_of(scripts):
    """By rings manager: the closest and the farthest spacing, and how fast rings move there."""
    zooms = {}
    for reader in scripts.get("TrackLaneRingsPositionStepEffectSpawner", []):
        fields = fields_of(reader)
        manager = pointed_at(reader, fields, 0)
        if manager is not None:
            zooms[manager.path_id] = struct.unpack_from("<fff", fields, 16)
    return zooms


def turns_of(scripts):
    """By rings manager: the turn and the most twist of an event, and how fast rings turn there."""
    turns = {}
    for reader in scripts.get("TrackLaneRingsRotationEffectSpawner", []):
        fields = fields_of(reader)
        effect = pointed_at(reader, fields, 0)
        event, turn, twist, _, _, rate = struct.unpack_from("<iffiff", fields, 12)
        if effect is None or event != RING_TURN_EVENT:
            continue
        manager = pointed_at(effect, fields_of(effect), 0)
        if manager is not None:
            turns.setdefault(manager.path_id, (turn, twist, rate))
    return turns


def laser_entry(side, number, vector, factor):
    # Mirroring z turns the axis' z around and reverses the direction of the turn.
    axis = [vector[0], vector[1], -vector[2]]
    return {"side": side, "number": number, "axis": axis, "factor": -factor, "parts": {}}


def lasers_of(scripts):
    """What the laser speed events turn, by the path id of its transform."""
    lasers = {}
    for number, reader in enumerate(scripts.get("LightPairRotationEventEffect", [])):
        fields = fields_of(reader)
        events = struct.unpack_from("<ii", fields, 0)
        vector = struct.unpack_from("<fff", fields, 12)
        for event, offset in zip(events, (40, 52)):
            transform = pointed_at(reader, fields, offset)
            if transform is not None and event in LASER_SIDES:
                entry = laser_entry(LASER_SIDES[event], number, vector, 1)
                lasers[transform.path_id] = entry
    pair_count = len(scripts.get("LightPairRotationEventEffect", []))
    singles = scripts.get("LightRotationEventEffect", [])
    for number, reader in enumerate(singles, start=pair_count):
        event, x, y, z, factor = struct.unpack_from("<iffff", fields_of(reader), 0)
        if event in LASER_SIDES:
            game_object = reader.parse_monobehaviour_head().m_GameObject.read()
            path_id = components_of(game_object)["Transform"].path_id
            lasers[path_id] = laser_entry(LASER_SIDES[event], number, (x, y, z), factor)
    return lasers


def rings_of(reader, events_by_light, zooms, turns):
    """The game copies one ring model into a row while it runs."""
    fields = fields_of(reader)
    ring = pointed_at(reader, fields, 0)
    if ring is None:
        return []
    count, spacing = struct.unpack_from("<if", fields, 12)
    close_spacing, far_spacing, move_rate = zooms.get(reader.path_id, (spacing, spacing, 1))
    turn, twist, turn_rate = turns.get(reader.path_id, (0, 0, 1))
    motion = {
        "turnDegrees": turn,
        "twistDegrees": twist,
        "turnRate": turn_rate,
        "moveRate": move_rate,
    }
    manager_object = reader.parse_monobehaviour_head().m_GameObject.read()
    manager_matrix = world_matrix(transform_of(manager_object))
    prefab = transform_of(ring.parse_monobehaviour_head().m_GameObject.read())
    shape = matrix_of(prefab)
    shape[:3, 3] = 0
    parts = {}
    collect(prefab, None, shape, events_by_light, parts, {})
    center = manager_matrix[:3, 3]
    return [
        {
            "center": [center[0], center[1], -(center[2] + index * spacing)],
            "index": index,
            "spacing": spacing,
            "closeSpacing": close_spacing,
            "farSpacing": far_spacing,
            "motion": motion,
            "parts": parts,
        }
        for index in range(count)
    ]


def scripts_of(level):
    scripts = {}
    for reader in level.objects.values():
        if reader.type.name == "MonoBehaviour":
            scripts.setdefault(script_name(reader), []).append(reader)
    return scripts


def stage_of(level, scripts):
    events_by_light = events_by_light_of(scripts)
    lasers = lasers_of(scripts)
    parts = {}
    for reader in level.objects.values():
        if reader.type.name != "Transform":
            continue
        transform = reader.read()
        if transform.m_Father.m_PathID == 0:
            matrix = matrix_of(transform)
            collect(transform, reader.path_id, matrix, events_by_light, parts, lasers)
    rings = []
    zooms = zooms_of(scripts)
    turns = turns_of(scripts)
    for manager in scripts.get("TrackLaneRingsManager", []):
        rings.extend(rings_of(manager, events_by_light, zooms, turns))
    return parts, rings, [laser for laser in lasers.values() if laser["parts"]]


class Glb:
    """A binary glTF with positions and triangles only; the website chooses the materials."""

    def __init__(self):
        self.binary = bytearray()
        self.document = {
            "asset": {"version": "2.0"},
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "meshes": [],
            "accessors": [],
            "bufferViews": [],
        }

    def accessor(self, array, component_type, kind, **extra):
        data = array.tobytes()
        view = {"buffer": 0, "byteOffset": len(self.binary), "byteLength": len(data)}
        self.document["bufferViews"].append(view)
        self.binary += data + b"\0" * (-len(data) % 4)
        accessor = {
            "bufferView": len(self.document["bufferViews"]) - 1,
            "componentType": component_type,
            "count": len(array),
            "type": kind,
            **extra,
        }
        self.document["accessors"].append(accessor)
        return len(self.document["accessors"]) - 1

    def mesh(self, part):
        vertices = numpy.concatenate(part.vertices).astype("<f4")
        indices = numpy.concatenate(part.triangles).astype("<u4").ravel()
        bounds = {"min": vertices.min(axis=0).tolist(), "max": vertices.max(axis=0).tolist()}
        primitive = {
            "attributes": {"POSITION": self.accessor(vertices, 5126, "VEC3", **bounds)},
            "indices": self.accessor(indices, 5125, "SCALAR"),
        }
        self.document["meshes"].append({"primitives": [primitive]})
        return len(self.document["meshes"]) - 1

    def node(self, parent, **node):
        self.document["nodes"].append(node)
        index = len(self.document["nodes"]) - 1
        if parent is None:
            self.document["scenes"][0]["nodes"].append(index)
            return index
        self.document["nodes"][parent].setdefault("children", []).append(index)
        return index

    def data(self):
        self.document["buffers"] = [{"byteLength": len(self.binary)}]
        text = json.dumps(self.document, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        length = 12 + 8 + len(text) + 8 + len(self.binary)
        header = struct.pack("<4sII", b"glTF", 2, length)
        chunks = struct.pack("<I4s", len(text), b"JSON") + text
        chunks += struct.pack("<I4s", len(self.binary), b"BIN\0") + bytes(self.binary)
        return header + chunks


def add_nodes(glb, parts, meshes, parent, prefix, lamps):
    for part_name, part in parts.items():
        name = f"{prefix}{part_name}"
        if part_name not in meshes:
            meshes[part_name] = glb.mesh(part)
        glb.node(parent, name=name, mesh=meshes[part_name])
        if part_name.startswith("event-"):
            lamps.append({"node": name, "event": int(part_name.removeprefix("event-"))})


def add_lasers(glb, lasers, lamps):
    """A resting node per laser, and in it the node that turns."""
    entries = []
    for index, laser in enumerate(lasers):
        name = f"laser-{index}"
        matrix = MIRRORED_Z @ laser["matrix"] @ MIRRORED_Z
        rest = glb.node(None, name=f"{name}-rest", matrix=matrix.T.ravel().tolist())
        node = glb.node(rest, name=name)
        add_nodes(glb, laser["parts"], {}, node, f"{name}-", lamps)
        entry = {key: laser[key] for key in ("side", "number", "axis", "factor")}
        entries.append({"node": name, **entry})
    return entries


def packed_stage(environment, parts, rings, lasers):
    glb = Glb()
    lamps = []
    ring_entries = []
    add_nodes(glb, parts, {}, None, "", lamps)
    meshes_by_model = {}
    for number, ring in enumerate(rings):
        name = f"ring-{number}"
        node = glb.node(None, name=name, translation=ring["center"])
        meshes = meshes_by_model.setdefault(id(ring["parts"]), {})
        add_nodes(glb, ring["parts"], meshes, node, f"{name}-", lamps)
        keys = ("index", "spacing", "closeSpacing", "farSpacing", "motion")
        ring_entries.append({"node": name, **{key: ring[key] for key in keys}})
    stage = {
        "environment": environment,
        "model": f"{environment}.glb",
        "lamps": lamps,
        "rings": ring_entries,
        "lasers": add_lasers(glb, lasers, lamps),
    }
    return stage, glb.data()


def environments_of(game):
    """The scene files of the game's environments by the environments' names."""
    build_settings = next(item for item in game.objects if item.type.name == "BuildSettings")
    scenes = build_settings.read_typetree()["scenes"]
    for number, scene in enumerate(scenes):
        name = Path(scene).stem
        if name.endswith("Environment"):
            yield name, f"level{number}"


def level_file(game, file_name):
    for path, loaded in game.files.items():
        if Path(path).name == file_name:
            return loaded
    return None


def convert_environment(game, environment, file_name):
    """The stage's entry in the pack and its model; None for one that cannot be converted."""
    level = level_file(game, file_name)
    if level is None:
        return None
    scripts = scripts_of(level)
    if GROUP_LIT_MARKER in scripts:
        print(f"{environment}: skipped, lit by light groups")
        return None
    parts, rings, lasers = stage_of(level, scripts)
    lit_parts = [parts, *(laser["parts"] for laser in lasers)]
    if not any(name.startswith("event-") for names in lit_parts for name in names):
        print(f"{environment}: skipped, no lamps found")
        return None
    stage, model = packed_stage(environment, parts, rings, lasers)
    print(f"{environment}: {len(rings)} rings, {len(lasers)} lasers, {len(model) // 1024} KiB")
    return stage, model


def write_pack(data_folder, output):
    game = UnityPy.load(str(data_folder))
    stages = []
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as pack:
        for environment, file_name in environments_of(game):
            converted = convert_environment(game, environment, file_name)
            if converted is None:
                continue
            stage, model = converted
            pack.writestr(stage["model"], model)
            stages.append(stage)
        manifest = {"format": "autochart-stage-pack", "version": 1, "stages": stages}
        pack.writestr("pack.json", json.dumps(manifest))
    return len(stages)


def is_data_file(name):
    is_plain = "/" not in name and "\\" not in name and name not in ("", ".", "..")
    return is_plain and not name.endswith(".resource")


def extract(archive, entry, path):
    with archive.open(entry) as source, open(path, "wb") as target:
        shutil.copyfileobj(source, target)


def unpack_apk(apk, folder):
    """Copies the game's data out of an APK, without sounds. Only plain file names are taken."""
    with zipfile.ZipFile(apk) as archive:
        for entry in archive.infolist():
            name = entry.filename.removeprefix(APK_DATA_PREFIX)
            if name != entry.filename and is_data_file(name):
                extract(archive, entry, folder / name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", type=Path, help="the game's APK, or its Beat Saber_Data folder")
    parser.add_argument("-o", "--output", type=Path, default=Path("stage-pack.zip"))
    arguments = parser.parse_args()
    if arguments.game.is_dir():
        count = write_pack(arguments.game, arguments.output)
    else:
        with tempfile.TemporaryDirectory() as folder:
            unpack_apk(arguments.game, Path(folder))
            count = write_pack(Path(folder), arguments.output)
    if count == 0:
        sys.exit("No stage could be converted.")
    print(f"Wrote {count} stages to {arguments.output}")


if __name__ == "__main__":
    main()
