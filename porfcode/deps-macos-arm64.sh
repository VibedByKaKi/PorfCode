#!/bin/sh
# Builds static arm64 libuv, OpenSSL, brotli and zstd into ./arm64 on an Intel Mac. GitHub offers this account no hosted
# macOS arm64 runner, and Homebrew has no arm64 bottles to unpack on Intel.
set -eux
P="$PWD/arm64"
ARCH="-arch arm64 -mmacosx-version-min=11.0"
JOBS=$(sysctl -n hw.ncpu)
mkdir -p "$P" deps && cd deps

curl -fsSL https://github.com/openssl/openssl/releases/download/openssl-3.5.4/openssl-3.5.4.tar.gz | tar xz
(cd openssl-3.5.4 && ./Configure darwin64-arm64-cc no-shared no-tests no-apps --prefix="$P" --libdir=lib CC="clang $ARCH" \
  && make -j"$JOBS" build_libs && make install_dev)

cmake_dep() { # name url tag source-subdir extra-args...
  name=$1; url=$2; sub=$3; shift 3
  curl -fsSL "$url" | tar xz
  cmake -S "$sub" -B "build-$name" -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=11.0 \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$P" -DBUILD_SHARED_LIBS=OFF "$@"
  cmake --build "build-$name" -j"$JOBS" && cmake --install "build-$name"
}
cmake_dep libuv https://github.com/libuv/libuv/archive/refs/tags/v1.51.0.tar.gz libuv-1.51.0 \
  -DLIBUV_BUILD_SHARED=OFF -DLIBUV_BUILD_TESTS=OFF
cmake_dep brotli https://github.com/google/brotli/archive/refs/tags/v1.1.0.tar.gz brotli-1.1.0 \
  -DBROTLI_DISABLE_TESTS=ON -DBROTLI_BUILD_TOOLS=OFF
cmake_dep zstd https://github.com/facebook/zstd/archive/refs/tags/v1.5.7.tar.gz zstd-1.5.7/build/cmake \
  -DZSTD_BUILD_PROGRAMS=OFF -DZSTD_BUILD_SHARED=OFF -DZSTD_BUILD_TESTS=OFF
ls "$P/lib"
