// Turns the player through a finished chart.
#include "autochart/turning.hpp"
#include "requests.hpp"

#include <emscripten.h>

using namespace autochart;

namespace {

TurningKind turningKind(const Json& request) {
    if (request.at("isQuarter")) {
        return TurningKind::Quarter;
    }
    return TurningKind::Circle;
}

Json turn(const Json& request, StereoAudio audio) {
    const TurningRequest turning{.instants = instantsFrom(request.at("instants")),
                                 .difficulty = difficultyNamed(request.at("difficulty")),
                                 .kind = turningKind(request),
                                 .seed = request.at("seed")};
    const CancellationToken cancellation;
    GenerationContext context{.cancellation = cancellation, .reportProgress = reportToPage, .timings = {}};
    return Json{{"turns", turnPlayer(audio, turning, {.directory = "/models", .quantized = true, .threadCount = 1}, context)}};
}

}

extern "C" EMSCRIPTEN_KEEPALIVE const char* autochart_turn(const char* requestText, const float* left, const float* right, int sampleCount,
                                                          int sampleRate, int channelCount) {
    return answerTo(requestText, pageAudio(left, right, sampleCount, sampleRate, channelCount), turn);
}
