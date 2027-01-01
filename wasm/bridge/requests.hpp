#pragma once

// What the module's entry points share. They take a request as JSON and the song as the page has decoded it, and answer
// with JSON that stays valid until the next call.

#include "autochart/audio.hpp"
#include "autochart/chart.hpp"

#include <nlohmann/json.hpp>

#include <functional>
#include <string>
#include <vector>

namespace autochart {

using Json = nlohmann::json;

// Copies the samples.
StereoAudio pageAudio(const float* left, const float* right, int sampleCount, int sampleRate, int channelCount);

// Failures become an answer with an error.
const char* answerTo(const char* requestText, StereoAudio audio, const std::function<Json(const Json& request, StereoAudio audio)>& work);

void reportToPage(const std::string& stage, double fraction);

Difficulty difficultyNamed(const std::string& name);

// An instant is [frame, left note, right note]. A note is [column, row, direction], or null while the hand rests.
std::vector<Instant> instantsFrom(const Json& instants);

}
