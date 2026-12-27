#include "model/event_graphs.hpp"

#include <array>
#include <list>

namespace autochart {
namespace {

constexpr int64_t handCount = 2;

// Inputs by name; which ones a graph has depends on the model.
struct NamedInputs {
    std::list<Tensor> tensors;
    std::vector<NamedTensor> named;

    template <typename Element>
    void add(const char* name, const std::vector<Element>& data, const std::vector<int64_t>& shape) {
        tensors.emplace_back(std::span<const Element>(data), shape);
        named.push_back({name, &tensors.back()});
    }
};

int64_t sizeOf(const auto& values) {
    return static_cast<int64_t>(values.size());
}

std::string fileName(const std::string& graphName, bool quantized) {
    if (quantized) {
        return graphName + "_int8.onnx";
    }
    return graphName + ".onnx";
}

}

EventGraphs::EventGraphs(const std::filesystem::path& directory, const std::string& name, bool quantized, int)
    : frames(directory / fileName(name + "_frames", quantized)), steps(directory / fileName(name + "_steps", quantized)) {}

EventWindow EventGraphs::readWindow(std::vector<float>& memory, ChartInput& chart) {
    NamedInputs inputs;
    inputs.add("memory", memory, frames.inputShape(0));
    if (!chart.notes.empty()) {
        inputs.add("notes", chart.notes, {1, sizeOf(chart.notes) / handCount, handCount});
        inputs.add("condition", chart.condition, {1, sizeOf(chart.condition)});
    }
    const std::vector<Tensor> outputs = frames.run(inputs.named, std::array<const char*, 2>{"context", "moment_probabilities"});
    return EventWindow{.context = outputs[0].values(), .momentProbabilities = outputs[1].values()};
}

std::vector<float> EventGraphs::step(EventStep& step, std::vector<float>& state) {
    NamedInputs inputs;
    inputs.add("context", step.context, {1, sizeOf(step.context)});
    inputs.add("previous", step.previous, {1, sizeOf(step.previous)});
    inputs.add("gaps", step.gapFrames, {1, sizeOf(step.gapFrames)});
    inputs.add("state", state, {1, sizeOf(state)});
    if (!step.chart.notes.empty()) {
        inputs.add("notes", step.chart.notes, {1, sizeOf(step.chart.notes)});
        inputs.add("condition", step.chart.condition, {1, sizeOf(step.chart.condition)});
    }
    const std::vector<Tensor> outputs = steps.run(inputs.named, std::array<const char*, 2>{"scores", "next_state"});
    state = outputs[1].values();
    return outputs[0].values();
}

}
