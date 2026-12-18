# Contributing to Inkly

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Reporting a bug

Open an issue with:

- what you did, what you expected and what happened instead;
- your Windows version and the Inkly version (**Help → About**);
- whether it happens with a particular file. If you can, attach a small PDF or image that shows it, and don't share files with private content.

## Setting up

You need Node.js 20 or newer. The full desktop toolchain is in [docs/BUILDING.md](docs/BUILDING.md), but most work needs only the web version:

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build; run before opening a pull request
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first to see where things live.

## Making changes

- Keep changes small and focused. One pull request should do one thing.
- Match the existing style: TypeScript with strict types, no UI framework, DOM built with the `h()` helper.
- Colours, spacing and type come from the CSS variables in `src/style.css`. Don't hard-code new colours; the rules are in [DESIGN.md](DESIGN.md).
- Marks store their geometry as fractions of the page (see the data model in the architecture notes). Keep it that way so zoom, rotation and export keep working.
- Anything a user can do should work with the keyboard and have an accessible label.
- If you change the interface, update [docs/USER_GUIDE.md](docs/USER_GUIDE.md) and any affected screenshot in `site/assets/img`.

## Pull requests

1. Fork the repository and create a branch.
2. Make your change and run `npm run build`.
3. Open a pull request that explains what changed and why, with a screenshot for visible changes.

By contributing you agree that your work is released under the project's [GPL v3 licence](LICENSE).

## Security

Don't open a public issue for a security problem. Use the contact details at [sume.uk](https://sume.uk) instead.
