# Control screen

Shows which feature SmartFORGE is building, which state it is in and when it is live. It is a static page without a build step or a server. It reads GitHub's public API in the browser, using the job and step names described in `docs/run-status.md`.

- **Try it locally:** `npx http-server ui/site`, then open the address it prints.
- **Simulation:** choose "Show a simulated run", or add `?simulate=second`, `?simulate=clean` or `?simulate=stopped` to the address. It makes no requests to GitHub.
- **Start screen:** click the SmartFORGE logo to leave a run or the simulation. A run that is still going stays in the list there, and a new run appears by itself.
- **Tests:** `node --test ui/test/*.test.mjs`
- **Name the product:** click the product name at the top right. Name and repository are remembered in the browser.

## Update speed

GitHub allows 60 requests per hour without a token, shared by everyone behind the same internet address. The page adapts to what is left: at best every 15 seconds during a run, and every one to two minutes while idle, or up to five when few requests are left. With a token it updates every 4 seconds during a run.

A token is entered on the page and kept only in that browser tab. Never put one into these files. Read-only access to public repositories is enough.

## Files

| File | Purpose |
| --- | --- |
| `site/state.js` | Turns GitHub's answers into stages, rounds and headlines |
| `site/github.js` | Requests and their pace |
| `site/simulation.js` | Invents a run in the format of GitHub's API |
| `site/app.js` | Draws the screen and handles the controls |
| `site/sparks.js` | Sparks at the stage being worked on |
