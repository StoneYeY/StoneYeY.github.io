# Stone Ye: personal site

Static site for GitHub Pages. No build step: plain HTML, one stylesheet, one script.

| File | What it is |
|---|---|
| `index.html` | Home: intro, playable fretboard, selected work, numbers |
| `timeline.html` | Experience timeline. The chart reads the JSON block `#score-data` in the page |
| `projects.html` | Case studies (Side A = Spangle.ai, Side B = earlier) |
| `about.html` | Bio, how I work, skills, education, contact |
| `assets/site.css` | All styles. Colors and fonts are the tokens at the top |
| `assets/site.js` | Theme and sound toggles, string synth, timeline chart, pitch-class wheel |

## Editing

- New job or degree: add a `<li class="chapter">` in `timeline.html` and a line in `#score-data` (`start` / `end` as `YYYY-MM`, `end: "present"` for the current one).
- New project: add an `<article class="case" id="...">` in `projects.html` and a row in the index list at the top of that page.
- The header and footer are repeated in each page; change all four when the navigation changes.

## Address

The pages carry absolute link-preview and canonical URLs for `https://stoneyey.github.io/`. If the site is published anywhere else, replace that address in the `<head>` of the four pages. `404.html` uses root-absolute paths, which is right for a user site (`<user>.github.io`) and wrong for a project site.

## Preview

```bash
python3 -m http.server 4173
```

Then open http://127.0.0.1:4173/.

## Content rules

Work for Spangle.ai is described without client names, business figures or internal identifiers. Numbers are model-quality measurements with their scope stated.
