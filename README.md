# Stone Ye: personal site

Static site for GitHub Pages. No build step and no script: plain HTML and one stylesheet. The layout follows my earlier site's template (Bootstrap grid, Open Sans with Crimson Text headings, a grid of rounded cards).

| File | What it is |
|---|---|
| `index.html` | Timeline: experience and education, most recent first. This is the home page |
| `project-<name>.html` | One page per project |
| `projects.html` | Projects: the card grid |
| `about.html` | Bio, how I work, tools, education, contact |
| `timeline.html` | Redirect to `index.html` (an address the site used before) |
| `source/css/styles.css` | All styles |
| `source/images/`, `source/favicon/` | Photos, card covers, link-preview image, tab icon |

## Editing

- New project: copy a `project-<name>.html`, add a card for it in `projects.html`, and update the previous / next links at the bottom of its neighbors.
- New job or degree: add a `<section class="row chapter">` at the top of `index.html`.
- The header and footer are repeated in every page; change all of them when the navigation changes.

## Address

The pages carry absolute link-preview and canonical URLs for `https://stoneyey.github.io/`. If the site is published anywhere else, replace that address in each page's `<head>`. `404.html` uses root-absolute paths, which is right for a user site (`<user>.github.io`) and wrong for a project site.

## Preview

```bash
python3 -m http.server 4173
```

Then open http://127.0.0.1:4173/.

## Content rules

Work for Spangle.ai is described without client names, business figures or internal identifiers. Numbers are model-quality measurements with their scope stated.
