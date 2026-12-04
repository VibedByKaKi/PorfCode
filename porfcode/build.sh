#!/bin/sh
# Builds Porffor's split output (units/*.c and porf.h) together with the pieces Porffor links itself: ada, and
# uWebSockets with uSockets on libuv and OpenSSL (the same recipe as compiler/uwebsockets.js in Porffor).
# Environment: OUT (binary name), CC, CXX, M (cpu flags), EXTRA (include flags), LIBS (static libraries), LDFLAGS.
set -eu
US=uws/uSockets/src
DEFS="-DLIBUS_USE_LIBUV -DLIBUS_USE_OPENSSL"
JOBS=$(getconf _NPROCESSORS_ONLN)
export CC CXX M EXTRA UNIT_OPT
# the flags `porf native` compiles units with, at UNIT_OPT (default -O1) instead of -O3 to bound build time
export UNIT_FLAGS="-fno-exceptions -fno-unwind-tables -fno-asynchronous-unwind-tables -fno-ident -ffunction-sections -fdata-sections -ffp-contract=off"
rm -rf obj && mkdir -p obj

ls units/*.c | xargs -P "$JOBS" -n 1 sh porfcode/unit.sh

for dir in . eventing crypto; do
  for f in $US/$dir/*.c; do
    $CC -std=c11 -O2 $M $DEFS -I$US $EXTRA -c "$f" -o "obj/us_$(echo "$dir" | tr -c 'a-z\n' _)_$(basename "$f").o"
  done
done
for f in $US/crypto/*.cpp; do
  $CXX -std=c++17 -O2 $M $DEFS -I$US $EXTRA -c "$f" -o "obj/us_cpp_$(basename "$f").o"
done

$CXX -std=c++20 -fno-rtti -O2 $M -DUWS_NO_ZLIB -DUWS_HTTPRESPONSE_NO_WRITEMARK $DEFS -DPORF_UWS_SSL \
  -Iuws/src -I$US $EXTRA -c uws/porf_uws.cpp -o obj/porf_uws.o
$CXX -std=c++20 -O2 $M -c ada/ada.cpp -o obj/ada.o

# thousands of object paths overflow the linker's arguments
ls obj/*.o > objects.txt
$CXX $LDFLAGS @objects.txt -o "$OUT" $LIBS -lm -lpthread
[ "${KEEP_SYMBOLS:-0}" = 1 ] || strip "$OUT"
