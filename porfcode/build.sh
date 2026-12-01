#!/bin/sh
# Builds the Porffor output (porfcode.c) together with the pieces Porffor links itself: ada, and uWebSockets with
# uSockets on libuv and OpenSSL (the same recipe as compiler/uwebsockets.js in Porffor).
# Environment: OUT (binary name), CC, CXX, M (cpu flags), EXTRA (include flags), LIBS (static libuv/openssl), LDFLAGS.
set -eu
US=uws/uSockets/src
DEFS="-DLIBUS_USE_LIBUV -DLIBUS_USE_OPENSSL"
mkdir -p obj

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
# porfcode.c is over 100 MB. -O0 keeps compiler memory and time within what a runner has.
$CC -O0 -g0 $M -w -I ada $EXTRA -c porfcode.c -o obj/porfcode.o

$CXX $LDFLAGS obj/*.o -o "$OUT" $LIBS -lm -lpthread
strip "$OUT"
