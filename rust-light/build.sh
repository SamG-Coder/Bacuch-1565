#!/bin/sh
# Compiles the kernel to WebAssembly (with SIMD) and puts it next to this script, where
# build.mjs picks it up and inlines it into the page.   sh rust-light/build.sh
set -e
cd "$(dirname "$0")"
PATH="$HOME/.cargo/bin:$PATH" RUSTFLAGS="-C target-feature=+simd128" cargo build --release --offline --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/skalitz_light.wasm kernel.wasm
ls -l kernel.wasm
