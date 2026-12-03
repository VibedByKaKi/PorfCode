#!/bin/sh
# Compiles one Porffor C unit. Called by build.sh through xargs. Environment as in build.sh.
set -eu
f="$1"
o="obj/$(basename "$f" .c).o"
case "$f" in */porf_temporal.c|*/porf_tz.c|*/porf_intl.c) opt=-Oz;; *) opt=${UNIT_OPT:--O1};; esac
$CC $UNIT_FLAGS $opt $M -w -I units -I ada $EXTRA -c "$f" -o "$o" || { echo "failed unit: $f" >&2; exit 255; }
