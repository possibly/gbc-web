# GBC Web

A minimal gallery and browser player for Game Boy Color homebrew.

## Add a game

Place the ROM under `web/games/<slug>/` and add an entry to `web/games.json`:

```json
{
  "games": [
    {
      "slug": "my-game",
      "title": "MY GAME",
      "description": "Short blurb.",
      "cover": "games/my-game/cover.png",
      "rom": "games/my-game/game.gbc"
    }
  ]
}
```

`cover` is optional. The gallery links to `play.html?game=<slug>`.

## Run

```bash
python3 serve.py
```

Preview one local ROM in the gallery:

```bash
python3 serve.py path/to/game.gbc
```

Options: `--port`, `--host`, `--title`, `--rom`.

The static site lives in `web/` and deploys to GitHub Pages. Keyboard, touch, and gamepad controls. Saves persist in IndexedDB. The emulator resumes after tab switches.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| D-pad | Arrows / WASD | D-pad / stick |
| A | X / K / Space | A |
| B | Z / J | B |
| START | Enter | Start |
| SELECT | Shift | Select |

## License

GPL-3.0-or-later. Bundled [WasmBoy](https://github.com/torch2424/wasmBoy) 0.7.1 by Aaron Turner is GPL-3.0-or-later. See [LICENSE](LICENSE).
