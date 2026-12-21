# Sketchfab to mcworld (BuiltByBit extension)

On a BuiltByBit map page with a 3D preview, a green **Convert to mcworld** button appears.
Click it: the Sketchfab model is read, the converter opens, and you get a `.mcworld` after 3 confirmations.

## Install (developer mode, no store needed)

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and choose this `extension` folder
4. Open a BuiltByBit map page and click **Convert to mcworld**

## Files

- `manifest.json`: permissions (BuiltByBit, Sketchfab, storage)
- `background.js`: reads the Sketchfab model and opens the converter
- `content.js` / `content.css`: the button on BuiltByBit pages
- `app/`: the converter (WebAssembly build of Unmineways, same as the web version)

Licence: `app/lib/` comes from sketchfab-downloader (GPL-3.0, see `app/LICENSE`).

## Disclaimer

Free tool, no paid service. Maps and models remain the property of their creators: convert only what you made or what your license allows (check the map's EULA on BuiltByBit). Do not redistribute or sell converted worlds of licensed maps. You are responsible for your use. Not legal advice.
