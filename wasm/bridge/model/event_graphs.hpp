#pragma once

// The core's interface of the lights and extras graphs, over the bridge.

#include "model/onnx_session.hpp"

#include <filesystem>
#include <string>
#include <vector>

namespace autochart {

struct ChartInput {
    std::vector<int64_t> notes;
    std::vector<float> condition;
};

struct EventWindow {
    std::vector<float> context;
    std::vector<float> momentProbabilities;
};

struct EventStep {
    std::vector<float> context;
    std::vector<int64_t> previous;
    std::vector<float> gapFrames;
    ChartInput chart;
};

class EventGraphs {
public:
    EventGraphs(const std::filesystem::path& directory, const std::string& name, bool quantized, int threadCount);

    EventWindow readWindow(std::vector<float>& memory, ChartInput& chart);

    std::vector<float> step(EventStep& step, std::vector<float>& state);

private:
    Session frames;
    Session steps;
};

}
