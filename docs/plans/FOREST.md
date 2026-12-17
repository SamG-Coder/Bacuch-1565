# How the KCD2 forest works, and what we take from it

Read on 2026-12-12. Reference and method only: no game files are used here.

## What is known

| Finding | Source |
|---|---|
| CryEngine was picked because the world had to be dense forest with lots of grass | [Warhorse programmers, GameSpace](https://gamespace.com/featured/kingdom-come-deliverance-the-tech-behind-henrys-quest/) |
| Most shade comes from voxel light (big-scale occlusion plus one bounce of sun). Screen-space occlusion is only for small details | same |
| That light takes a quarter to a third of the frame on the stronger consoles | same |
| Two kinds of wood: tidy ones, and natural ones grown from the region's real plant list. A dedicated vegetation and biome designer is in the credits | [Xbox Wire](https://news.xbox.com/en-us/2025/02/04/building-an-authentic-bohemia-in-kingdom-come-deliverance-2/), [credits](https://kingdom-come-deliverance.fandom.com/wiki/Credits/KCD2) |
| Leaves are lit on two sides with different colours, a thickness map lets light through, occlusion is baked into each vertex | [GPU Gems 3, ch. 16 (Crytek)](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html) |
| Leaf planes seen edge-on are faded out, normals lean to the viewer to stop glare, far plants take on the ground's colour | [CryEngine vegetation shader](https://www.cryengine.com/docs/static/engines/cryengine-5/categories/23756816/pages/29449329) |
| A leaf picture is 90% silhouette: leaf size, branch structure, gaps, scraggly twigs | [Danny Weinbaum, Game Developer](https://www.gamedeveloper.com/art/art-tips-for-building-forests) |
| Hundreds of trunks in view, most without a full crown. Many dead ones, standing, fallen and leaning. Ferns and shrubs, not grass. Tight clusters and bare gaps. Care goes to the foot of the trunk | same |

Not found: any breakdown from Warhorse of how single trees were modelled. The rest of this file is our own reading.

## What we do with it

1. Light first: crown-scale shade with a green and brown bounce, so shade is deep but never black.
2. Leaves: true size, clear gaps, twigs showing. Front and back lit apart, edge-on planes dropped, no glare.
3. Wood: many more slim bare trunks, snags, leaning and fallen stems, saplings in clusters, bare patches.
4. Floor: red-brown litter, ferns, bilberry and young beech. Grass only in clearings.
5. Foot of the trunk: root flare, moss, litter piled up, saplings.
6. Air: light shafts, floating dust and insects.

## The real beech wood of this region (studied 12 December 2026)

The valley stands in the country around Turnov and Trosky, so the wood is a Czech beech wood of two kinds.

**Poor, sour ground (sandstone, slopes, ridges).** Hardly any bushes, few kinds of plants, large parts with bare leaf litter only.
Wood-rush (Luzula luzuloides), reed grass (Calamagrostis arundinacea), May lily (Maianthemum bifolium), buckler fern (Dryopteris carthusiana),
bilberry and heather where light falls in, cow-wheat, wood anemone.

**Rich ground (limestone near Turnov, hollows, stream sides).** A closed green layer: sweet woodruff (Galium odoratum), coralroot (Dentaria),
yellow archangel (Galeobdolon luteum), hairy sedge (Carex pilosa), baneberry, spring pea, martagon lily, wood meadow-grass (Poa nemoralis),
melick, male fern and lady fern.

**Trees.** Beech rules; hornbeam, birch, fir, spruce, maple and oak in between. Old woods have trees of every age, standing dead trunks and much fallen wood.

**Who lives there.** Nobody lives in beech only. The black woodpecker cuts the holes; stock doves and fat dormice move in after it.
Roe deer, red deer, wild boar, fox, jay, tawny owl and chaffinch are ordinary for Czech woods (general knowledge, not from these sources).

**What we build from it.** Bare rust-brown litter under dense crowns on slopes; green carpets only in hollows and along water; ferns in groups, not everywhere;
bilberry on ridges and rocks; beech seedlings in light gaps; woodpecker holes in dead trunks; deer in the animal phase.

Sources: files.ibot.cas.cz (Czech vegetation survey, syntaxa 66, 243, 245), bfn.de (Luzulo-Fagetum), waldwissen.net (biodiversity and beech forests), doi.org/10.15287/afr.2014.172
