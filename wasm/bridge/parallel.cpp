// The module has no threads, so tasks run one after the other.
#include "autochart/parallel.hpp"

namespace autochart {

// Such work is done once its result is asked for.
std::launch besideCaller() {
    return std::launch::deferred;
}

void runInParallel(std::size_t taskCount, int, const std::function<void(std::size_t)>& task) {
    for (std::size_t index = 0; index < taskCount; index++) {
        task(index);
    }
}

}
