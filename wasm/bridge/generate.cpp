// The module's entry point: one level from a song the page has decoded.
#include "autochart/beat_tracker.hpp"
#include "autochart/chart_seed.hpp"
#include "autochart/errors.hpp"
#include "autochart/generation.hpp"
#include "autochart/tokens.hpp"

#include <nlohmann/json.hpp>

#include <emscripten.h>

#include <memory>
#include <string>

using namespace autochart;
using Json = nlohmann::json;

namespace {

EM_JS(void, jsProgress, (const char* stage, double fraction), { Module.bridge.progress(UTF8ToString(stage), fraction); });

class PageDecoder : public AudioDecoder {
public:
    explicit PageDecoder(StereoAudio audio) : audio(std::move(audio)) {}

    StereoAudio decode(const std::filesystem::path&, const CancellationToken&) override {
        return std::move(audio);
    }

private:
    StereoAudio audio;
};

// Keeps the beats the model hears, which the level does not hold.
class BeatRecordingModel : public ChartModel {
public:
    explicit BeatRecordingModel(std::unique_ptr<ChartModel> model) : model(std::move(model)) {}

    ModelDescription description() const override {
        return model->description();
    }

    SongCharts generate(const StereoAudio& audio, const ChartRequest& request, GenerationContext& context) override {
        SongCharts song = model->generate(audio, request, context);
        const ModelChart& first = song.charts.front();
        for (int frame : trackBeats(first.beatProbabilities, first.framesPerSecond)) {
            beatSeconds.push_back(static_cast<double>(frame) / first.framesPerSecond);
        }
        return song;
    }

    std::vector<double> beatSeconds;

private:
    std::unique_ptr<ChartModel> model;
};

Difficulty difficultyNamed(const std::string& name) {
    for (Difficulty difficulty : allDifficulties) {
        if (difficultyName(difficulty) == name) {
            return difficulty;
        }
    }
    throw UserError("Unknown difficulty: " + name);
}

// A note is [column, row, direction], or null while the hand rests.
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

// An instant is [frame, left note, right note].
std::vector<Instant> instantsFrom(const Json& instants) {
    std::vector<Instant> result;
    for (const Json& instant : instants) {
        result.push_back(Instant{.frame = instant.at(0), .left = noteFrom(instant.at(1)), .right = noteFrom(instant.at(2))});
    }
    return result;
}

std::optional<Continuation> continuationFrom(const Json& request) {
    if (!request.contains("continuation")) {
        return std::nullopt;
    }
    const Json& part = request.at("continuation");
    Continuation continuation{.given = instantsFrom(part.at("given")),
                              .firstFrame = part.at("firstFrame"),
                              .endFrame = part.at("endFrame"),
                              .examples = instantsFrom(part.at("examples")),
                              .instantsPerSecond = std::nullopt};
    if (part.contains("instantsPerSecond")) {
        continuation.instantsPerSecond = part.at("instantsPerSecond").get<double>();
    }
    return continuation;
}

ChartRequest chartRequest(const Json& request) {
    ChartRequest charts;
    for (const Json& name : request.at("difficulties")) {
        charts.difficulties.push_back(difficultyNamed(name.get<std::string>()));
    }
    const Json& extras = request.at("extras");
    charts.extras = ExtraSwitches{.arcs = extras.at("arcs"),
                                  .chains = extras.at("chains"),
                                  .bombs = extras.at("bombs"),
                                  .walls = extras.at("walls"),
                                  .lights = request.at("lights")};
    if (request.contains("amounts")) {
        const Json& amounts = request.at("amounts");
        charts.amounts = ExtraAmounts{.arcs = amounts.at("arcs"), .chains = amounts.at("chains")};
    }
    charts.seed = randomSeed();
    if (request.contains("seed")) {
        charts.seed = request.at("seed");
    }
    charts.continuation = continuationFrom(request);
    if (request.contains("densities")) {
        for (const auto& [name, density] : request.at("densities").items()) {
            charts.densities.emplace(difficultyNamed(name), density.get<double>());
        }
    }
    return charts;
}

std::vector<Color> coverPixels(const Json& request) {
    std::vector<Color> pixels;
    for (const Json& pixel : request.at("coverPixels")) {
        pixels.push_back(Color{.red = pixel.at(0), .green = pixel.at(1), .blue = pixel.at(2)});
    }
    return pixels;
}

GenerationRequest generationRequest(const Json& request) {
    return GenerationRequest{
        .songPath = request.at("songPath").get<std::string>(),
        .charts = chartRequest(request),
        .levelFolder = request.at("levelFolder").get<std::string>(),
        .coverPath = request.at("coverPath").get<std::string>(),
        .coverPixels = coverPixels(request),
        .stage = stageNamed(request.value("stage", "")),
    };
}

Json generate(const Json& request, StereoAudio audio) {
    PageDecoder decoder(std::move(audio));
    BeatRecordingModel model(loadChartModel({.directory = "/models", .quantized = true, .threadCount = 1}));
    const CancellationToken cancellation;
    const GenerationResult result = generateLevel(
        generationRequest(request), decoder, model, FixedTempoFitter(), cancellation,
        [](const std::string& stage, double fraction) { jsProgress(stage.c_str(), fraction); });
    const ModelTimings& timings = result.timings.model;
    return Json{
        {"beatTimes", model.beatSeconds},
        {"seconds",
         {{"features", timings.resampleSeconds + timings.melSeconds},
          {"notes", timings.encoderSeconds + timings.decoderSeconds},
          {"extras", timings.extrasSeconds},
          {"lights", timings.lightsSeconds},
          {"write", result.timings.writeSeconds},
          {"generate", result.timings.totalSeconds}}},
    };
}

}

// The samples are copied. The answer stays valid until the next call.
extern "C" EMSCRIPTEN_KEEPALIVE const char* autochart_generate(const char* requestText, const float* left, const float* right,
                                                              int sampleCount, int sampleRate, int channelCount) {
    static std::string answer;
    try {
        const Json request = Json::parse(requestText);
        StereoAudio audio{.sampleRate = sampleRate,
                          .channelCount = channelCount,
                          .left = {left, left + sampleCount},
                          .right = {right, right + sampleCount}};
        answer = generate(request, std::move(audio)).dump();
    } catch (const std::exception& failure) {
        answer = Json{{"error", failure.what()}}.dump(-1, ' ', false, Json::error_handler_t::replace);
    }
    return answer.c_str();
}
