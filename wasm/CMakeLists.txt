cmake_minimum_required(VERSION 3.21)
project(autochart_generator C CXX)

# Needs AUTOCHART_ROOT (the generator's sources), TOOLS_DIR (see setup.sh) and OUTPUT_DIR.

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(generatedDir ${CMAKE_BINARY_DIR}/generated)
set(INCLUDE_INTTYPES_H 1)
set(INCLUDE_STDINT_H 1)
set(INCLUDE_SYS_TYPES_H 1)
set(SIZE16 int16_t)
set(USIZE16 uint16_t)
set(SIZE32 int32_t)
set(USIZE32 uint32_t)
set(SIZE64 int64_t)
set(USIZE64 uint64_t)
configure_file(${TOOLS_DIR}/libogg/include/ogg/config_types.h.in ${generatedDir}/ogg/config_types.h @ONLY)

set(vorbisSources
    analysis bitrate block codebook envelope floor0 floor1 info lookup lpc lsp mapping0 mdct psy
    registry res0 sharedbook smallft synthesis vorbisenc vorbisfile window)
list(TRANSFORM vorbisSources PREPEND ${TOOLS_DIR}/libvorbis/lib/)
list(TRANSFORM vorbisSources APPEND .c)

add_library(vorbis STATIC ${TOOLS_DIR}/libogg/src/bitwise.c ${TOOLS_DIR}/libogg/src/framing.c ${vorbisSources})
target_include_directories(vorbis SYSTEM PUBLIC ${generatedDir} ${TOOLS_DIR}/libogg/include ${TOOLS_DIR}/libvorbis/include)
target_include_directories(vorbis PRIVATE ${TOOLS_DIR}/libvorbis/lib)
target_compile_options(vorbis PRIVATE -w -O3 -msimd128)

file(GLOB_RECURSE coreSources ${AUTOCHART_ROOT}/core/src/*.cpp)
# Replaced by the files in bridge/, or needing what a page does not have (threads, native ONNX Runtime, zlib, signatures).
list(FILTER coreSources EXCLUDE REGEX "/(onnx_graphs|onnx_session|event_graphs|parallel|import_queue|level_archive|mod_update|zip_reader|community_levels|play_file_reader|play_recording|play_sync)\\.cpp$")
file(GLOB bridgeSources ${CMAKE_CURRENT_SOURCE_DIR}/bridge/*.cpp)

add_executable(generator ${coreSources} ${bridgeSources})
# bridge/ comes first, so that its model headers are found before the core's.
target_include_directories(generator PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/bridge ${AUTOCHART_ROOT}/core/include ${AUTOCHART_ROOT}/core/src)
target_include_directories(generator SYSTEM PRIVATE ${TOOLS_DIR}/json)
# bridge/song_file.cpp stands in for the core's encoder, which song_encoder has.
set_source_files_properties(${AUTOCHART_ROOT}/core/src/vorbis_writer.cpp TARGET_DIRECTORY generator
    PROPERTIES COMPILE_DEFINITIONS "$<$<STREQUAL:$<TARGET_PROPERTY:NAME>,generator>:writeVorbisFile=unusedVorbisWriter>")

add_executable(song_encoder ${CMAKE_CURRENT_SOURCE_DIR}/song/encode_song.cpp ${AUTOCHART_ROOT}/core/src/vorbis_writer.cpp
    ${AUTOCHART_ROOT}/core/src/resampler.cpp)
target_include_directories(song_encoder PRIVATE ${AUTOCHART_ROOT}/core/include)
target_link_options(song_encoder PRIVATE -sEXPORTED_FUNCTIONS=_autochart_encode_song,_malloc,_free)

target_link_options(generator PRIVATE
    -sASYNCIFY -sASYNCIFY_STACK_SIZE=65536
    -sEXPORTED_FUNCTIONS=_autochart_generate,_autochart_turn,_malloc,_free)

foreach(module generator song_encoder)
    # onset_selection.cpp uses std::back_inserter without including its header, which libc++ does not forgive.
    target_compile_options(${module} PRIVATE -O3 -msimd128 -fexceptions "SHELL:-include iterator")
    target_link_libraries(${module} PRIVATE vorbis)
    target_link_options(${module} PRIVATE
        -O3 -fexceptions --no-entry
        -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker
        -sALLOW_MEMORY_GROWTH -sMAXIMUM_MEMORY=4GB -sINITIAL_MEMORY=64MB -sSTACK_SIZE=1MB
        -sFORCE_FILESYSTEM
        -sEXPORTED_RUNTIME_METHODS=ccall,FS,HEAPF32)
    set_target_properties(${module} PROPERTIES SUFFIX .mjs RUNTIME_OUTPUT_DIRECTORY ${OUTPUT_DIR})
endforeach()
