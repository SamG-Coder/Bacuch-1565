# Game data

The big files of the game (folder `assets/`), cut into parts of at most 45 MB, because GitHub takes no file over 100 MB. `list.json` holds the size and SHA-256 of every file.

```bash
node tools/data.mjs join     # puts assets/ together and checks every file
node tools/data.mjs split    # after you change something in assets/
node tools/data.mjs check    # only checks that the parts are whole
```

**Left out on purpose:** `beech.bin`, the young beeches in the woods. They are scanned plants under a licence that does not allow sharing. The game runs without them.
