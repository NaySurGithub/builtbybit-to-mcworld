# builtbybit-to-mcworld

Turn a BuiltByBit map's 3D preview (Sketchfab) into a Minecraft Bedrock world (.mcworld), in the browser.

- extension/: Chrome extension (developer mode) with a 'Convert to mcworld' button on BuiltByBit pages. See extension/README.md.
- web/: the static converter page (same converter, drop a .zip/.glb or paste a link).

Licence: the downloader code in lib/ is from sketchfab-downloader (GPL-3.0).

## Disclaimer and usage

- This tool is free and open source. It is not a paid service and is not sold.
- Every map and model stays the property of its creator. A converted world does not give you any right to the original map.
- Only convert maps you made, or maps whose license allows it. A BuiltByBit map is usually sold under a license (see its EULA: single project, standard, etc.).
- Do not redistribute, sell or publish converted worlds of someone else's paid or licensed map unless the license allows it.
- You are responsible for how you use the output. The author is not responsible for misuse.
- This is not legal advice.

## Metadata in each world

Every converted `.mcworld` contains a small file `mcworld_info.json` at its root: the tool name, the repository URL, the version, the conversion date, and the source model id. Minecraft ignores it. It lets anyone check where a world came from.
