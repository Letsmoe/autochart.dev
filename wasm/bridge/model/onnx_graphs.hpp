#pragma once

// The core's interface of the three note graphs, over the bridge.

#include "model/onnx_session.hpp"

#include <filesystem>
#include <span>
#include <vector>

namespace autochart {

struct EncodedWindow {
    std::vector<float> onsetProbabilities;
    std::vector<float> beatProbabilities;
    std::vector<float> memory;
    Tensor crossKeys;
    Tensor crossValues;
};

struct DecoderCache {
    Tensor keys;
    Tensor values;
};

class OnnxGraphs {
public:
    OnnxGraphs(const std::filesystem::path& directory, bool quantized, int threadCount);

    std::vector<float> listen(std::span<float> stereoSamples);

    EncodedWindow encode(std::span<float> featureWindow, int bands, float instantsPerSecond);

    std::vector<float> decode(EncodedWindow& window, DecoderCache& cache, std::span<const int> tokens);

private:
    Session features;
    Session encoder;
    Session decoder;
};

}
