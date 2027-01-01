#!/usr/bin/env bash
# Compiles the generator to WebAssembly and puts it, onnxruntime-web and the models into static/generation.
# AUTOCHART_ROOT: the AutoChart sources. AUTOCHART_MODELS: the exported model files.
set -euo pipefail

projectRoot="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
autochartRoot="$(cd "${AUTOCHART_ROOT:-$projectRoot/../beat-saber-mod}" && pwd)"
modelDirectory="$(cd "${AUTOCHART_MODELS:-$autochartRoot/models/beat-saber}" && pwd)"
toolsDirectory="$projectRoot/.tools"
buildDirectory="$projectRoot/wasm/build"
outputDirectory="$projectRoot/static/generation"
ortDirectory="$projectRoot/node_modules/onnxruntime-web/dist"
jobs="${JOBS:-10}"

if [ ! -x "$toolsDirectory/emsdk/upstream/emscripten/emcc" ]; then
    echo "Run wasm/setup.sh first." >&2
    exit 1
fi
export EMSDK_QUIET=1
# shellcheck disable=SC1091
source "$toolsDirectory/emsdk/emsdk_env.sh"

emcmake cmake -S "$projectRoot/wasm" -B "$buildDirectory" -DCMAKE_BUILD_TYPE=Release \
    -DAUTOCHART_ROOT="$autochartRoot" -DTOOLS_DIR="$toolsDirectory" -DOUTPUT_DIR="$buildDirectory/output" >/dev/null
cmake --build "$buildDirectory" --parallel "$jobs"

rm -rf "$outputDirectory"
mkdir -p "$outputDirectory"
for module in generator song_encoder; do
    cp "$buildDirectory/output/$module.mjs" "$buildDirectory/output/$module.wasm" "$outputDirectory/"
done
cp "$ortDirectory/ort.wasm.min.mjs" "$ortDirectory/ort-wasm-simd-threaded.mjs" "$ortDirectory/ort-wasm-simd-threaded.wasm" \
    "$outputDirectory/"
for model in manifest.json features.onnx encoder_int8.onnx decoder_int8.onnx extras_frames_int8.onnx extras_steps_int8.onnx \
    lights_frames_int8.onnx lights_steps_int8.onnx turning_frames_int8.onnx turning_steps_int8.onnx; do
    cp "$modelDirectory/$model" "$outputDirectory/$model"
done

# The list the page downloads by, with the hashes it checks against.
{
    printf '{"files":['
    separator=""
    for filePath in "$outputDirectory"/*; do
        fileName="$(basename "$filePath")"
        [ "$fileName" = "files.json" ] && continue
        printf '%s\n{"name":"%s","bytes":%s,"sha256":"%s"}' "$separator" "$fileName" "$(stat -c %s "$filePath")" \
            "$(sha256sum "$filePath" | cut -d ' ' -f 1)"
        separator=","
    done
    printf '\n]}\n'
} >"$outputDirectory/files.json"
du -sh "$outputDirectory"
