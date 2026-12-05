# Making and installing themes

Inkly ships with **Match Windows**, **Light**, **Dark** and **Pure black**. Anyone can add more by sharing a small `.json` file. Themes only change colours; they can't run code or load anything from the internet.

## Install a theme

- **View → Install theme file…** and pick the `.json` file, or
- drag the `.json` file onto the Inkly window.

The theme applies straight away and is remembered. Manage or export installed themes with **View → Manage themes…**.

## Make a theme

Copy one of the files in [`docs/themes`](themes) and edit it.

```json
{
  "format": "inkly-theme",
  "version": 1,
  "id": "solarized-dark",
  "name": "Solarized dark",
  "author": "Your name",
  "base": "dark",
  "vars": { "mica": "#002b36", "panel": "#073642", "ink": "#eee8d5", "acc": "#2aa198" }
}
```

| Field | Rules |
| --- | --- |
| `format`, `version` | Always `"inkly-theme"` and `1`. |
| `id` | 1-40 chars: lowercase letters, digits, hyphens. Not a built-in id. Installing the same id again replaces it. |
| `name` | 1-40 characters, shown in the menu. |
| `author` | Optional, up to 60 characters. |
| `base` | `"light"` or `"dark"`: sets form controls and scrollbars, and supplies any colour you leave out. |
| `vars` | Colours to override (below). Unknown keys are ignored. |

Colours must be `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()` or `hsl()`. Files over 16 KB are rejected.

| Variable | Used for |
| --- | --- |
| `mica` | Window background behind panels |
| `panel` | Menu bar, sidebar, toolbars |
| `pop` | Menus, dialogs, popovers |
| `page` | Page background colour in the viewer |
| `ink` | Main text |
| `muted` | Secondary text |
| `line` | Borders and dividers |
| `hover` | Hover background |
| `acc`, `acc-ink`, `on-acc` | Accent fill, accent text, text on the accent fill |
| `tint` | Selected-item background |
| `danger` | Errors and destructive actions |

Inkly warns when text on panels or accent buttons is under 4.5:1 contrast. Check your theme with a PDF open, with the Markup toolbar on and with a dialog showing.

Share a theme by posting the file. Only install themes from people you trust to not mislead you with unreadable colours; a theme can't do anything else.
