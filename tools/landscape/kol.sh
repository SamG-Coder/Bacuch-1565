# kol.sh "v0=.." ... : telephoto + castle, numbers and sheets against the meshes
cd "$(dirname "$0")/../.."
rm -rf $K/S8; DOTAZ="&desk=1&pic=${PIC:-0,0},1" python3 $K/viac.py dev-t.html $K/S8 "a=-207,g2.6,-398,-190,g12,-200,12,${H:-15.23}" "b=-207,g2.6,-398,-105,g0,-270,62,${H:-15.23}" "$@" | tail -1 | cut -c1-600
python3 $K/pas.py 1130,480,330,330/950,700,200,200 $K/S6/a-v1.png $K/S8/a-v?.png
python3 $K/pas.py 500,460,700,220 $K/S1/a-v1.png $K/S8/b-v?.png
python3 $K/list.py $K/G.jpg 2 900 $K/S6/a-v1.png $K/S8/a-v?.png
python3 $K/vyrez.py $K/G2.jpg 500,440,800,300 2 $K/S1/a-v1.png $K/S8/b-v?.png
