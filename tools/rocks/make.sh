#!/bin/zsh
# sculpts every rock, makes its levels of detail, bakes its shading, packs assets/rocks.bin.  make.sh WORKDIR
set -e; W=$1; H=${0:A:h}; mkdir -p $W; cc -O3 -ffast-math -o $W/sculpt $H/sculpt.c -lm 2>/dev/null
names=(crag_a crag_b tower_a tower_b tower_c outcrop_a outcrop_b slab_a slab_b slab_c boulder_a boulder_b boulder_c boulder_d)
for r in $names; do $W/sculpt make $r $W/$r; done
/Applications/Blender.app/Contents/MacOS/Blender -b -P $H/lods.py -- $W $names 2>&1 | grep -i "error" || true
for r in $names; do k=0; for s in 1 1.6 3 6; do [ -f $W/$r.$k.raw ] && $W/sculpt bake $W/$r.field $W/$r.$k.raw $s; k=$((k+1)); done; done
python3 $H/pack.py $W $H/../../assets/rocks.bin
