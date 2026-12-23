# Use Hear the Chart in your own software

Hear the Chart is a proof of concept. It has not been tested with a screen reader or by blind or low-vision users.
Readings can be wrong, so keep the original picture within reach and let people check values that matter.

There are three ways in, from smallest to largest.

## 1. The chart reader: a picture in, data out

Runs on your server, with your own Anthropic API key. Never call it from a browser: that would expose the key.

```sh
npm install github:benjddd/hear-the-chart
```

```js
import { readFile } from 'node:fs/promises';
import { readChart, ChartReadError } from 'hear-the-chart';

try {
  const image = (await readFile('chart.jpg')).toString('base64');
  const { reading } = await readChart({ image, mediaType: 'image/jpeg' });
  console.log(reading.title, reading.series);
} catch (err) {
  if (err instanceof ChartReadError) console.error(err.code); // 'timeout', 'spend_limit' or 'failed'
  else throw err;
}
```

| Option | Meaning |
|---|---|
| `image` | The picture as base64, without a `data:` prefix. Required. |
| `mediaType` | The picture's type. Default `image/jpeg`, the only type tested here. |
| `apiKey` | Your key. Default: the `ANTHROPIC_API_KEY` environment variable. |
| `client` | Your own Anthropic client, in place of `apiKey`. Its timeout and retry settings then apply. |
| `timeoutMs` | How long to wait. Default 90 seconds. In our tests, readings took from about 7 to 47 seconds. |

The result is `{ model, effort, seconds, reading }`. This is a shortened `reading`:

```json
{
  "title": "Monthly cost by service",
  "kind": "line chart",
  "unit": "EUR",
  "y_scale": "log",
  "x": ["2018", "2019"],
  "series": [
    {
      "name": "Backup",
      "points": [
        { "x": "2018", "value": 12 },
        { "x": "2019", "value": null, "reason": "hidden by glare on the screen" }
      ]
    }
  ],
  "unreadable": null
}
```

- A `null` value is one the model could not read. Show it as unknown, with its `reason`. Do not treat it as zero.
- When the whole chart cannot be read, `unreadable` says why and `series` is empty.
- The model writes this object, so treat its text as untrusted: never insert it as HTML.
- `normaliseReading(reading)`, from `hear-the-chart/reading`, turns it into one predictable shape with numbers or
  `null` only. It has no dependencies and runs in the browser.
  Labels that name a total, such as "Qtr Total", are listed in `totals` and `totalSeries`, so you can keep them out of
  trends and comparisons.

The reader sets no limits on who calls it or how often. Add your own, as `api/read-chart.js` does for the demo site.

## 2. Your existing sound library

If you already use a chart-sonification library, give it the reading. An adapter for
[Chart2Music](https://www.chart2music.com) is included:

```js
import { c2mChart } from 'chart2music';
import { toChart2Music } from 'hear-the-chart/chart2music';

const { err } = c2mChart({
  ...toChart2Music(reading),
  element: document.getElementById('chart'),
  cc: document.getElementById('captions'),
});
```

Values that were not read are left out of the sound and listed in the chart's notes.
[Try it with a recorded reading](https://hearthechart.com/examples/chart2music/); the code is in
[`examples/chart2music`](examples/chart2music).

## 3. The whole app

Host it yourself: see [Run it yourself](README.md#run-it-yourself). Every part is under the MIT licence.
