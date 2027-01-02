# Tech pack from a photo

Pick a garment, or let Claude read a photo of one, and get the first draft of a tech pack: the document a clothing brand sends to a factory so the factory can quote for the garment and make it.

The draft has a front and back drawing, a size chart, a materials list, the artwork, sewing notes, labels and packing, and a landed cost estimate. Every line can be changed. The result downloads as a spreadsheet or a PDF.

**Live:** https://techpack-from-photo.vercel.app. It runs without the AI photo reader, so it costs nothing to keep online: you pick the garment type yourself, and a photo you add stays in your browser as a reference beside the drawing. The reader is in the code and is made for your own Anthropic or Vercel AI account, see [Run it](#run-it). It has been tested with stand-in answers, not yet with real photos.

![The start page](docs/start.png)

## What you get

| | |
| --- | --- |
| ![The built-in example tech pack](docs/draft.png) | ![Changing the shape redraws the garment](docs/shape.png) |
| **A draft to check.** Shown here with the built-in example. A draft opens with the points only you can confirm, and with your photo beside the drawing when you added one. | **A drawing that follows.** Change the neck, sleeves, hem or pocket and the front and back are redrawn, with a letter on each point of measure. |
| ![The size chart](docs/measurements.png) | ![The landed cost estimate](docs/cost.png) |
| **A size chart that works itself out.** Type one size, the step between sizes and the tolerance. Centimetres or inches. | **What it costs to land.** Price, freight, import duty and customs fees for the US, UK, EU, Canada or Australia. |

The spreadsheet has one sheet for each part, formulas for the sizes and totals, and a sheet that marks each measurement of a sample pass or fail. The PDF is a plain printed document:

<img src="docs/pdf.png" alt="The first page of the PDF" width="420">

## What a photo can and can't tell

The tool is built around being honest about this.

- **Measurements never come from the photo.** A photo has no scale. The size chart is a standard starting chart for the garment, the wearer and the fit, and the page says so. You correct it against a real garment.
- **Fabric weight and fibre are a guess** from how the fabric hangs, and are listed as something to confirm.
- **No prices are invented.** The price per piece and the freight are empty until you type what a factory quoted. The duty rate is shown only for garments that have a checked rate.
- **Other people's logos are left out.** The reader describes them as third-party artwork and reminds you to use your own.
- **People are not described.** If someone is wearing the garment, the reader uses them only to judge fit and scale.

## How it works, with the photo reader on

1. The browser makes the photo smaller and saves it again as a JPEG, which also drops the hidden data a camera adds, such as the location.
2. `POST /api/analyze` checks that the upload is a real JPEG of a sane size, applies the limits, and sends it to Claude with a fixed set of instructions. The answer has to fit a schema (structured outputs), and it is trimmed and clamped before anything is built from it.
3. The reading becomes a full tech pack: the standard size chart, the usual parts the photo could not show (thread, labels, the bag), and a list of things to confirm.
4. Everything after that happens in the browser: editing, the drawing, the spreadsheet and the PDF. The tech pack is saved in the browser's own storage and nowhere else.

The drawings are made by code from the measurements, not by an image model. The spreadsheet is written by a small writer in this repository (`lib/xlsx.ts`), so no spreadsheet library is sent to the browser.

## Run it

You need Node.js 22 or newer.

```bash
npm ci
cp .env.example .env.local      # then pick one way to reach the photo reader, below
npm run dev
```

The photo reader needs one of these in `.env.local`:

- **No AI at all:** `TECHPACK_MOCK=1`. Every photo gets the example answer. Good for working on the pages.
- **Anthropic, signed in on your machine:** run `ant auth login`, then set `TECHPACK_AI=anthropic`.
- **Anthropic, with a key:** set `ANTHROPIC_API_KEY`.
- **Vercel AI Gateway:** set `AI_GATEWAY_API_KEY`. On Vercel itself nothing is needed: the app signs in with the deployment's own identity. Vercel's free monthly AI credit works only once the account has a card on file. Until then the gateway refuses the request and the page says the photo reader is not switched on; set `TECHPACK_AI=off` to take the upload box away meanwhile.

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Without any of them the page still works: you start from a garment type, and a photo you add is never uploaded.

### Settings

| Variable | What it does |
| --- | --- |
| `TECHPACK_MODEL` | Which Claude model reads the photo: `opus` (default, Claude Opus 5.6), `sonnet` or `haiku`, or a full model name. |
| `TECHPACK_EFFORT` | How hard it thinks: `low`, `medium` (default) or `high`. |
| `TECHPACK_AI` | `off` switches the photo reader off. `anthropic` goes straight to Anthropic with the sign-in on this machine. |
| `TECHPACK_FALLBACKS` | Anthropic can re-run a declined request on another model. On by default when going straight to Anthropic (`off` turns it off). Through the gateway it is sent only when this is `on`. |
| `TECHPACK_MOCK` | `1` answers every photo with the example. Ignored on a live Vercel site. |
| `NEXT_PUBLIC_SITE_URL` | The address of the site, for shared previews and the sitemap. Worked out by itself on Vercel. |
| `NEXT_PUBLIC_QUOTE_LINKS` | `1` shows "ask for a quote" links to Clothing Bangladesh. Off by default, because some free hosting plans do not allow pages that advertise a service. |

Claude Opus 5.6 needs 30-day data retention on the Anthropic account. An account set to zero data retention has to use another model.

### Limits and cost

Each photo is one request to the model, so each one costs a little. To keep that in hand:

- one visitor can send 5 photos in ten minutes and 30 in a day, and one server instance reads at most 400 in a day;
- the browser converts any photo it can open; the route itself takes JPEG only, under 3.5 MB and between 120 and 2600 pixels on each side;
- the counters live in the memory of one server instance, so they are a brake and not a wall. Set a spending limit on the AI account as well.

Building a tech pack by hand uses no AI and has no limit.

## Checks

```bash
npm run check     # types, tests and a full build
npm test          # the tests alone
```

The tests cover the cost sums, the size charts, the drawings (every garment with every mix of features), the spreadsheet (as valid XML with the right formulas), the cleaning of a model answer, the request sent to the model, and the upload route's checks and limits. None of them calls the model.

## Where things are

| Path | What is there |
| --- | --- |
| `app/` | The pages, the styles and `api/analyze`, the one server route. |
| `components/` | The start page and the editor. |
| `lib/presets.ts` | The standard size charts. |
| `lib/sketch.ts` | The front and back drawings. |
| `lib/landed.ts`, `lib/rates.ts` | The landed cost sums and the duty rates they use. |
| `lib/analysis.ts`, `lib/prompt.ts`, `lib/ai.ts` | What the model is asked, the shape of its answer and the call itself. |
| `lib/build.ts` | Turning a reading into a tech pack, and changing one. |
| `lib/xlsx.ts`, `lib/export.ts` | The spreadsheet. |
| `tests/` | The tests. |

## Privacy

With the photo reader off, photos are never uploaded. With it on, they are not stored: the server passes each one to the model and forgets it, and logs only that a reading happened, how long it took and whether it worked. There are no cookies, no analytics and no tracking. The full text is on the site's privacy page.

## Credits

- Made for [Clothing Bangladesh](https://clothingbangladesh.com). The duty rates are read once a day from its [landed cost calculator](https://clothingbangladesh.com/landed-cost-calculator/), with a copy in `data/rates.json` as a fallback, and the spreadsheet follows its [tech pack template](https://clothingbangladesh.com/guides/tech-pack-template/).
- The optional photo reader uses Anthropic's Claude.
- Fonts: Big Shoulders and IBM Plex, under the SIL Open Font License. See [app/fonts](app/fonts/README.md).

The cost estimate is a guide, not customs advice. A customs broker confirms the final figures.

## Licence

[MIT](LICENSE) for the code. The fonts keep their own licence.
