#pragma once

// Takes the place of the core's ONNX Runtime wrapper: tensors and sessions live in the page's JavaScript, where
// onnxruntime-web runs, and are referred to by numbers. Large tensors never enter this module's memory.

#include <cstdint>
#include <filesystem>
#include <span>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

// The core catches this type; failures of the page's runtime reach the page directly.
namespace Ort {
class Exception : public std::runtime_error {
public:
    using std::runtime_error::runtime_error;
};
}

namespace autochart {

class Tensor {
public:
    Tensor() = default;
    Tensor(std::span<const float> data, std::span<const int64_t> shape);
    Tensor(std::span<const int64_t> data, std::span<const int64_t> shape);
    static Tensor adopt(int id);
    Tensor(Tensor&& other) noexcept : id(std::exchange(other.id, 0)) {}
    Tensor& operator=(Tensor&& other) noexcept {
        std::swap(id, other.id);
        return *this;
    }
    Tensor(const Tensor&) = delete;
    Tensor& operator=(const Tensor&) = delete;
    ~Tensor();

    explicit operator bool() const {
        return id != 0;
    }
    int handle() const {
        return id;
    }
    std::vector<float> values() const;
    // The same shape with one dimension emptied.
    Tensor emptyAlong(int dimension) const;

private:
    int id = 0;
};

struct NamedTensor {
    const char* name;
    const Tensor* tensor;
};

class Session {
public:
    Session() = default;
    explicit Session(const std::filesystem::path& graphPath);

    std::vector<Tensor> run(std::span<const NamedTensor> inputs, std::span<const char* const> outputNames) const;
    std::vector<int64_t> inputShape(int input) const;

private:
    int id = 0;
};

}
