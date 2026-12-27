#include "model/onnx_session.hpp"

#include <emscripten.h>

namespace {

EM_JS(int, jsLoadSession, (const char* fileName), { return Module.bridge.session(UTF8ToString(fileName)); });

EM_JS(int, jsCreateFloats, (const float* data, int count, const int64_t* shape, int rank), {
    const dimensions = Array.from(HEAP64.subarray(shape >> 3, (shape >> 3) + rank), Number);
    return Module.bridge.create('float32', HEAPF32.slice(data >> 2, (data >> 2) + count), dimensions);
});

EM_JS(int, jsCreateIntegers, (const int64_t* data, int count, const int64_t* shape, int rank), {
    const dimensions = Array.from(HEAP64.subarray(shape >> 3, (shape >> 3) + rank), Number);
    return Module.bridge.create('int64', HEAP64.slice(data >> 3, (data >> 3) + count), dimensions);
});

EM_JS(int, jsSize, (int tensor), { return Module.bridge.data(tensor).length; });

EM_JS(void, jsRead, (int tensor, float* target), { HEAPF32.set(Module.bridge.data(tensor), target >> 2); });

EM_JS(int, jsEmptyAlong, (int tensor, int dimension), { return Module.bridge.emptyAlong(tensor, dimension); });

EM_JS(void, jsRelease, (int tensor), { Module.bridge.release(tensor); });

EM_JS(int, jsInputRank, (int session, int input), { return Module.bridge.inputShape(session, input).length; });

EM_JS(void, jsInputShape, (int session, int input, int64_t* target), {
    Module.bridge.inputShape(session, input).forEach((size, index) => {
        HEAP64[(target >> 3) + index] = BigInt(size);
    });
});

EM_ASYNC_JS(void, jsRun,
            (int session, const char* const* inputNames, const int* inputs, int inputCount, const char* const* outputNames,
             int* outputs, int outputCount),
            {
                const textAt = (pointers, index) => UTF8ToString(HEAPU32[(pointers >> 2) + index]);
                const feeds = [];
                for (let index = 0; index < inputCount; index++) {
                    feeds.push([textAt(inputNames, index), HEAP32[(inputs >> 2) + index]]);
                }
                const wanted = [];
                for (let index = 0; index < outputCount; index++) {
                    wanted.push(textAt(outputNames, index));
                }
                const results = await Module.bridge.run(session, feeds, wanted);
                HEAP32.set(results, outputs >> 2);
            });

}

namespace autochart {

Tensor::Tensor(std::span<const float> data, std::span<const int64_t> shape)
    : id(jsCreateFloats(data.data(), data.size(), shape.data(), shape.size())) {}

Tensor::Tensor(std::span<const int64_t> data, std::span<const int64_t> shape)
    : id(jsCreateIntegers(data.data(), data.size(), shape.data(), shape.size())) {}

Tensor Tensor::adopt(int id) {
    Tensor tensor;
    tensor.id = id;
    return tensor;
}

Tensor::~Tensor() {
    if (id != 0) {
        jsRelease(id);
    }
}

std::vector<float> Tensor::values() const {
    std::vector<float> result(jsSize(id));
    jsRead(id, result.data());
    return result;
}

Tensor Tensor::emptyAlong(int dimension) const {
    return adopt(jsEmptyAlong(id, dimension));
}

Session::Session(const std::filesystem::path& graphPath) : id(jsLoadSession(graphPath.filename().c_str())) {}

std::vector<Tensor> Session::run(std::span<const NamedTensor> inputs, std::span<const char* const> outputNames) const {
    std::vector<const char*> names;
    std::vector<int> handles;
    for (const NamedTensor& input : inputs) {
        names.push_back(input.name);
        handles.push_back(input.tensor->handle());
    }
    std::vector<int> results(outputNames.size());
    jsRun(id, names.data(), handles.data(), handles.size(), outputNames.data(), results.data(), results.size());

    std::vector<Tensor> tensors;
    for (int result : results) {
        tensors.push_back(Tensor::adopt(result));
    }
    return tensors;
}

std::vector<int64_t> Session::inputShape(int input) const {
    std::vector<int64_t> shape(jsInputRank(id, input));
    jsInputShape(id, input, shape.data());
    return shape;
}

}
