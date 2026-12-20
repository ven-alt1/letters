# Inkwell ✉️

Write a letter in a handwriting font, add photos, seal it with wax, and send it to someone as a link.

- **No server, no database, no sign-up.** The whole letter (text, style, photos) is compressed into the link itself (after the `#`), so it's never uploaded anywhere. Anyone who has the link can read it.
- 6 handwriting fonts, 6 papers, 6 inks, envelope + wax seal colours, a stamp on the seal
- Up to 3 photos (shrunk automatically so the link stays shareable)
- Optional "don't open until" date with a live countdown on the envelope
- Opening animation, "write back" button, print / save as PDF
- Drafts autosave in your browser

## Run it locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Put it online with GitHub Pages (free)

1. Push this folder to a GitHub repository.
2. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pick `main` and `/ (root)`, then **Save**.
3. After a minute your site is live at `https://<your-username>.github.io/<repo-name>/`.

It's plain HTML/CSS/JS, so there's no build step.

## Good to know

- Letters with photos make long links. They work in browsers and WhatsApp, but some apps and email clients cut very long links. Text-only letters are short.
- The "don't open until" lock is for fun, not security: the letter is inside the link.
