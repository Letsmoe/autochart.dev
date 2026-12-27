// Takes the song file from the page, where another worker encodes it meanwhile.
#include "autochart/vorbis_writer.hpp"

#include <emscripten.h>

namespace {

EM_ASYNC_JS(void, jsWriteSongFile, (const char* path), {
    const target = UTF8ToString(path);
    FS.writeFile(target, await Module.encodedSong());
});

}

namespace autochart {

void writeVorbisFile(const StereoAudio&, const std::filesystem::path& path, const CancellationToken&) {
    jsWriteSongFile(path.c_str());
}

}
