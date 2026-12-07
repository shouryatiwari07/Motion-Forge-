# MotionForge

Editable motion-graphics templates for reels and YouTube, in the documentary
explainer style: news clippings, annotated photos, timelines, flow charts,
match cuts, map reveals and more.

Type your own words, pick a colour style, drop in a photo, and export an MP4.
Everything runs in your browser: photos and text are never uploaded or stored,
and there are no accounts.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Build

```bash
npm run build
```

The build writes a static site to `dist/` and then runs
`tools/check-dist.mjs`, which fails the build if the bundle contains secrets,
email addresses, server calls or development code.

## Deploy

The project deploys to Vercel as a static Vite site. `vercel.json` holds the
build settings and the security headers. No environment variables are needed.

## Project layout

- `src/templates/` - the template renderers and their editable fields
- `src/editor/` - the template editor and in-browser MP4 export
- `src/config/features.ts` - feature switches (accounts and AI are off)
- `public/` - images, sounds and logos the templates use
- `tools/check-dist.mjs` - post-build safety check

## Credit

Made by [shouryatiwari07](https://github.com/shouryatiwari07).
Released under the [MIT License](LICENSE). If you reuse this code, keep the
copyright notice.
