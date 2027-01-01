#include "requests.hpp"

#include "autochart/errors.hpp"
#include "autochart/tokens.hpp"

#include <emscripten.h>

#include <utility>

namespace autochart {
namespace {

EM_JS(void, jsProgress, (const char* stage, double fraction), { Module.bridge.progress(UTF8ToString(stage), fraction); });

std::optional<Note> noteFrom(const Json& note) {
    if (note.is_null()) {
        return std::nullopt;
    }
    const Note given{.column = note.at(0), .row = note.at(1), .direction = note.at(2)};
    const int index = noteIndex(given);
    if (index < 0 || index >= rowCount * columnCount * directionCount || noteFromIndex(index) != given) {
        throw UserError("The level has a note outside the grid.");
    }
    return given;
}

}

StereoAudio pageAudio(const float* left, const float* right, int sampleCount, int sampleRate, int channelCount) {
    return StereoAudio{.sampleRate = sampleRate,
                       .channelCount = channelCount,
                       .left = {left, left + sampleCount},
                       .right = {right, right + sampleCount}};
}

const char* answerTo(const char* requestText, StereoAudio audio, const std::function<Json(const Json& request, StereoAudio audio)>& work) {
    static std::string answer;
    try {
        answer = work(Json::parse(requestText), std::move(audio)).dump();
    } catch (const std::exception& failure) {
        answer = Json{{"error", failure.what()}}.dump(-1, ' ', false, Json::error_handler_t::replace);
    }
    return answer.c_str();
}

void reportToPage(const std::string& stage, double fraction) {
    jsProgress(stage.c_str(), fraction);
}

Difficulty difficultyNamed(const std::string& name) {
    for (Difficulty difficulty : allDifficulties) {
        if (difficultyName(difficulty) == name) {
            return difficulty;
        }
    }
    throw UserError("Unknown difficulty: " + name);
}

std::vector<Instant> instantsFrom(const Json& instants) {
    std::vector<Instant> result;
    for (const Json& instant : instants) {
        result.push_back(Instant{.frame = instant.at(0), .left = noteFrom(instant.at(1)), .right = noteFrom(instant.at(2))});
    }
    return result;
}

}
