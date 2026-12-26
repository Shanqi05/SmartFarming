cmake_minimum_required(VERSION 3.16)
project(SmartFarmingIrrigation LANGUAGES CXX)
add_executable(irrigation_controller main.cpp)
target_compile_features(irrigation_controller PRIVATE cxx_std_17)
target_include_directories(irrigation_controller PRIVATE include)
set_target_properties(irrigation_controller PROPERTIES CXX_STANDARD 17 CXX_EXTENSIONS OFF)
if(MINGW)
    # Node-RED may run without the compiler runtime directories on PATH.
    target_link_options(irrigation_controller PRIVATE -static-libgcc -static-libstdc++)
    get_filename_component(compiler_dir "${CMAKE_CXX_COMPILER}" DIRECTORY)
    if(EXISTS "${compiler_dir}/libwinpthread-1.dll")
        add_custom_command(TARGET irrigation_controller POST_BUILD
            COMMAND "${CMAKE_COMMAND}" -E copy_if_different
                "${compiler_dir}/libwinpthread-1.dll"
                "$<TARGET_FILE_DIR:irrigation_controller>" VERBATIM)
    endif()
endif()

include(CTest)
if(BUILD_TESTING)
    find_package(Python3 COMPONENTS Interpreter)
    if(Python3_Interpreter_FOUND)
        add_test(NAME controller_cli COMMAND "${CMAKE_COMMAND}" -E env
            "IRRIGATION_EXE=$<TARGET_FILE:irrigation_controller>"
            "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/tests/test_controller.py")
    endif()
endif()
