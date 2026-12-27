# GBC Web

Game Boy Color in the browser. Self-hosted, single ROM, no build step.

## Run

```bash
python3 serve.py path/to/game.gbc
```

Or drop one `.gb` or `.gbc` file into `roms/` and run `python3 serve.py`.

Options: `--port`, `--host`, `--title`, `--rom`.

Prints LAN and Tailscale URLs. Keyboard, touch, and gamepad controls. Saves persist in IndexedDB. The emulator resumes after tab switches.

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
