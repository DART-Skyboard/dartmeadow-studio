# DART Meadow Studio

Website of DART Meadow Studio, film and game productions: https://dartmeadow.studio

Static files served by GitHub Pages from `main`. No libraries.

- `tools/build.py`: all page text, the menu and the footer. Edit it, then run `python3 tools/build.py` to rewrite the HTML pages. Raise `V` in it whenever `style.css`, `stage.js` or `site.js` changes.
- `style.css`: dark theme. Each page has its own accent color near the top.
- `stage.js`: the live 3D stage (WebGL2). `SCENES` sets the shape, colors and position for each page.
- `site.js`: overlay menu and page changes without a reload. Every page also works as a normal page.
- `forms/`: point sculptures, made from the studio's models by `tools/forms.py`.
- `tools/check.py OUTDIR`: screenshots every page at desktop and phone size and reports errors (needs Playwright).
- `fonts/`: Anybody and Instrument Sans, both SIL Open Font License.

To add a project or a person, copy an entry in `PAGES` in `tools/build.py`.
