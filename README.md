# tty aquarium

A terminal-style aquarium that fills the browser window. Three fish cruise in straight lines and bounce off the glass, the way the DVD logo used to. Tap or click the glass to sprinkle characters into the water. A fish that swims through them eats them and grows, in font size, until it is wedged against the pane and can no longer swim. Thirty seconds later it poofs and a small fish comes back.

Turn the screen, or resize the window from wide to tall, and the tank rotates to follow. The title bar shows the window shape and, when the browser reports it, the screen orientation and angle. Dragging the pointer sprinkles a trail of characters.

## Run it locally

```bash
npm install
npm run dev
```

The dev server listens on port 4731. `npm test` checks the bounce, growth, and orientation math. `npm run build` writes a static site to `dist/`.

## GitHub Pages

Asset paths are relative, so the built site works as a project page or a user page.

This repo includes a Pages workflow. In the repository settings, open **Pages → Build and deployment** and set **Source** to **GitHub Actions**. A push to `main` builds `dist` and deploys it.

To publish by hand instead, run `npm run build` and upload the contents of `dist/`.
