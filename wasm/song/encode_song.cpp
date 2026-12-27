// A module of its own that writes the level's song file, so that the page can do it while the generator works.
#include "autochart/vorbis_writer.hpp"

#include <emscripten.h>

#include <string>

using namespace autochart;

// Returns what went wrong, or an empty text. The samples are copied.
extern "C" EMSCRIPTEN_KEEPALIVE const char* autochart_encode_song(const float* left, const float* right, int sampleCount,
                                                                 int sampleRate, int channelCount, const char* path) {
    static std::string failure;
    failure.clear();
    try {
        const StereoAudio audio{.sampleRate = sampleRate,
                                .channelCount = channelCount,
                                .left = {left, left + sampleCount},
                                .right = {right, right + sampleCount}};
        writeVorbisFile(audio, path, CancellationToken());
    } catch (const std::exception& error) {
        failure = error.what();
    }
    return failure.c_str();
}
