#!/bin/bash
set -eu
cd "$(dirname "$0")"
export ANDROID_BUILD_TYPE=debug
exec bash scripts/build-android.sh --install
