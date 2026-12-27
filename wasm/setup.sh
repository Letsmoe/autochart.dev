#!/usr/bin/env bash
# Installs the pinned Emscripten SDK and the C++ sources the generator needs into .tools.
set -euo pipefail

projectRoot="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
toolsDirectory="$projectRoot/.tools"
downloadDirectory="$toolsDirectory/downloads"
emsdkVersion="7.0.5"
userAgent="generic-client"

# fetch <url> <sha256> <fileName>
fetch() {
    local url="$1" checksum="$2" filePath="$downloadDirectory/$3"
    mkdir -p "$downloadDirectory"
    if [ ! -f "$filePath" ]; then
        curl -sSfL -A "$userAgent" -o "$filePath" "$url"
    fi
    echo "$checksum  $filePath" | sha256sum --check --quiet
}

# unpack <fileName> <directory>
unpack() {
    local directory="$toolsDirectory/$2"
    if [ -d "$directory" ]; then
        return
    fi
    mkdir -p "$directory"
    tar -xf "$downloadDirectory/$1" -C "$directory" --strip-components=1
}

fetch https://downloads.xiph.org/releases/ogg/libogg-1.3.6.tar.xz \
    5c8253428e181840cd20d41f3ca16557a9cc04bad4a3d04cce84808677fa1061 libogg.tar.xz
fetch https://downloads.xiph.org/releases/vorbis/libvorbis-1.3.7.tar.xz \
    b33cc4934322bcbf6efcbacf49e3ca01aadbea4114ec9589d1b1e9d20f72954b libvorbis.tar.xz
fetch https://github.com/nlohmann/json/releases/download/v3.12.0/json.hpp \
    aaf127c04cb31c406e5b04a63f1ae89369fccde6d8fa7cdda1ed4f32dfc5de63 json.hpp
unpack libogg.tar.xz libogg
unpack libvorbis.tar.xz libvorbis
mkdir -p "$toolsDirectory/json/nlohmann"
cp "$downloadDirectory/json.hpp" "$toolsDirectory/json/nlohmann/json.hpp"

fetch "https://github.com/emscripten-core/emsdk/archive/refs/tags/$emsdkVersion.tar.gz" \
    919b7bfd409fcf53f1f438c94b6247b3331c33c0e92e51f8000d1bbe9441795f emsdk.tar.gz
unpack emsdk.tar.gz emsdk
"$toolsDirectory/emsdk/emsdk" install "$emsdkVersion"
"$toolsDirectory/emsdk/emsdk" activate "$emsdkVersion"
