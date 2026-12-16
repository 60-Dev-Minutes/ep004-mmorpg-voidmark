# Voidmark private alpha trailer

To regenerate the lightweight ship still used by the standalone news page, run `MODE=news node promo/capture.cjs` after baking the planet textures. The image is checked in so game builds do not need Chrome or FFmpeg.

- `Voidmark-Trailer.mp4`: 32 seconds, 1920 x 1080.
- `Voidmark-Vertical.mp4`: 18 seconds, 1080 x 1920. Separate camera framing, mobile HUD, titles and music edit.
- `Voidmark-Cover.jpg`: 1920 x 1080 poster.

Both movies use 30 fps H.264 with 48 kHz stereo AAC. Flight and mining replay a local simulation with the game's HUD, with time compressed for the edit. The colony, convoy, chase, relay and map shots are staged using game models. No production accounts, live player footage or invite codes are required.

## Rebuild on macOS

Use the project's Node dependencies (including dev dependencies), installed Google Chrome and FFmpeg with libx264. From the repository root:

```sh
npm ci
node src/scripts/atlas.js
sh promo/render.sh
```

`capture.cjs` runs the local game simulation and bundles the renderer in memory. `reel.js` controls the shots and captions, including the private alpha invitation. `score.cjs` synthesizes the original music and sound effects.

For a preview, run `node promo/capture.cjs` or `VERTICAL=1 node promo/capture.cjs`. Preview frames default to `/tmp/vmfilm`. A full render uses temporary storage and replaces the three exports. To keep frames for re-encoding, set `FRAMES` to an empty directory before rendering, then rerun with the same `FRAMES` and `ENCODE_ONLY=1`.
