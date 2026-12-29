# Ink Buddy

A small interactive stick figure built with Svelte 5 and SVG. Move close to make the figure reach, drag a joint to swing it, then release. Focus the figure and press Space or Enter to jump.

The physics run at 120 Hz with constrained Verlet integration. The scarf follows two additional links.

## Run locally

Use Node 22.23 or later. Run `npm ci`, then `npm run dev`. Add `?lang=tr` for Turkish accessibility labels.

Run `npm test` for the motion tests and `npm run build` to generate the static site.
