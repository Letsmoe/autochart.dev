#include "model/onnx_graphs.hpp"

#include <array>
#include <string>

namespace autochart {
namespace {

constexpr int cachePositionDimension = 3;

}

OnnxGraphs::OnnxGraphs(const std::filesystem::path& directory, bool quantized, int) {
    std::string suffix = ".onnx";
    if (quantized) {
        suffix = "_int8.onnx";
    }
    features = Session(directory / "features.onnx");
    encoder = Session(directory / ("encoder" + suffix));
    decoder = Session(directory / ("decoder" + suffix));
}

std::vector<float> OnnxGraphs::listen(std::span<float> stereoSamples) {
    const std::array<int64_t, 2> shape{2, static_cast<int64_t>(stereoSamples.size()) / 2};
    const Tensor stereo(stereoSamples, shape);
    const std::vector<Tensor> outputs =
        features.run(std::array{NamedTensor{"stereo", &stereo}}, std::array<const char*, 1>{"features"});
    return outputs[0].values();
}

EncodedWindow OnnxGraphs::encode(std::span<float> featureWindow, int bands, float instantsPerSecond) {
    const std::array<int64_t, 3> featureShape{1, static_cast<int64_t>(featureWindow.size()) / bands, bands};
    const std::array<int64_t, 1> densityShape{1};
    const Tensor featureTensor(featureWindow, featureShape);
    const Tensor density(std::span<const float>(&instantsPerSecond, 1), densityShape);
    std::vector<Tensor> outputs = encoder.run(
        std::array{NamedTensor{"features", &featureTensor}, NamedTensor{"density", &density}},
        std::array<const char*, 5>{"onset_probabilities", "beat_probabilities", "cross_keys", "cross_values", "memory"});
    return EncodedWindow{
        .onsetProbabilities = outputs[0].values(),
        .beatProbabilities = outputs[1].values(),
        .memory = outputs[4].values(),
        .crossKeys = std::move(outputs[2]),
        .crossValues = std::move(outputs[3]),
    };
}

std::vector<float> OnnxGraphs::decode(EncodedWindow& window, DecoderCache& cache, std::span<const int> tokens) {
    if (!cache.keys) {
        cache.keys = window.crossKeys.emptyAlong(cachePositionDimension);
        cache.values = window.crossValues.emptyAlong(cachePositionDimension);
    }
    const std::vector<int64_t> tokenIds(tokens.begin(), tokens.end());
    const std::array<int64_t, 2> tokenShape{1, static_cast<int64_t>(tokenIds.size())};
    const Tensor tokenTensor(std::span<const int64_t>(tokenIds), tokenShape);
    std::vector<Tensor> outputs = decoder.run(
        std::array{NamedTensor{"token_ids", &tokenTensor}, NamedTensor{"past_keys", &cache.keys},
                   NamedTensor{"past_values", &cache.values}, NamedTensor{"cross_keys", &window.crossKeys},
                   NamedTensor{"cross_values", &window.crossValues}},
        std::array<const char*, 3>{"logits", "keys", "values"});
    cache.keys = std::move(outputs[1]);
    cache.values = std::move(outputs[2]);

    const std::vector<float> logits = outputs[0].values();
    return {logits.end() - logits.size() / tokenIds.size(), logits.end()};
}

}
