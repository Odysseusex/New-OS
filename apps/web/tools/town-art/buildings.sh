#!/bin/bash
# Everything the lane «buildings» packed, from art/raw and art/marks.json. Run from anywhere; a name as argument packs only that line.
cd "$(dirname "$0")"; only=$1
run() { [[ -z $only || $* == *" $only "* || $* == *" $only" ]] && python3 pack.py "$@" | tail -1; }
run plot b-bakery 4 --glow; run plot b-farm 4 --glow --limit .08; run plot b-mill 3 --glow; run plot b-garden 3 --glow --limit .17; run plot b-station 3 --glow
run thing b-mill-sails --wide 226 --cells 3 --from mill-sails --base 512,512 --skew .866,.5,0,1
run plot b-puff 3 --glow; run plot b-cakes 3 --glow; run plot b-flowers 2 --glow; run plot b-cafe 3 --glow; run plot b-fountain 2 --limit .14
run plot b-school 3 --glow; run plot b-stage 3 --glow; run plot b-market 3 --glow --limit .17; run plot b-library 3 --glow; run plot b-tea 3 --glow
run plot s-site-1 3 --limit .15; run plot s-site-2 3 --limit .08; run plot s-site-3 3 --limit .1; run plot s-cloth 3
run thing s-bow --wide 168 --cells 3 --base 512,560 --pin
run plot o-wheat 4 --limit .2; run plot o-sunflowers 4 --limit .2; run thing o-birches --wide 500 --cells 4 --base 512,690 --feather 22; run thing o-hill --wide 840 --cells 8 --from o-hill-white --base 512,560 --density 1.64 --feather 46
if [[ -z $only ]]; then
  for n in s-site-1 s-site-2 s-site-3 s-cloth s-bow; do python3 pack.py alias $n-2 $n 2 3; python3 pack.py alias $n-3 $n 3 2; python3 pack.py alias $n-4 $n 4 1.5; done
  # the merry-go-round needs 96 views of the horse: spin.py (Blender) -> carousel.py <folder>
fi
