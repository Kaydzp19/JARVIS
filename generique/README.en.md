# Generic JARVIS

A personal assistant that **starts empty** and that you build **from inside the app**: your projects, your cards
(widgets), your assistants, your note templates, your file processing, your schedule. No file to edit.

*Version française : [README.md](README.md).*

## The web version

- **Empty**: no data at all, personal or sample. You start from scratch, guided by three actions.
- **No account, no server, no tracking**: the page contacts no other site. Everything you create stays
  **in your browser** (configuration, notes, stored files). It also works offline after the first visit.
- **Clearing your browser erases everything.** Settings → "Back up and erase": "Export everything" (one file),
  "Import", "Erase everything".
- **What it does**: projects, widgets, assistants, note templates, planning, guided chat; reading
  .txt, .md, .csv, .json and .ics files.
- **Not available here yet** (each card says why): no AI is connected (the chat is a built-in assistant, without AI);
  voice, messages, web watch, computer control, calendar, briefing, notifications, online services, AI spending;
  reading PDFs, images, sounds, slideshows and Word documents (they are stored as they are).
- Putting it online: [docs/METTRE_EN_LIGNE.md](docs/METTRE_EN_LIGNE.md) (in French).
- A **demo filled with made-up data** lives separately, outside this folder: `generique-demo/` at the root of the repository.
  Online, it is at `/demo/` on the same site, with its own storage (nothing is mixed).

## The interface

- **The sphere in the centre, never covered.** On a computer: 3 widgets on the left, 3 on the right, no scrolling.
  On a phone: the sphere at the top, large then small; widgets scroll underneath.
- **A widget becomes a page**: click, the sphere shrinks to a band, the card grows. Escape: back exactly as before.
- **Explore the sphere**: one neuron per note, one filament per link. Details, links, search, accessible list.
- **Holograms**: "show my notes" displays a scene of glowing points, which you can pin to the home page.
- Automatic quality (3 levels), reduced motion respected. Details (in French): [docs/INTERFACE.md](docs/INTERFACE.md).

## Try it in 1 minute

- **In the browser** (nothing to install): open `interface/index.html` through any small web server, or the online address
  (see `docs/METTRE_EN_LIGNE.md`). Everything is stored in your browser.
- **On your computer** (Mac, Windows or Linux, Python 3.10 or later):

```bash
python lancer.py
```

Settings and data go to your home folder (`~/.jarvis-generique`), never into this repository: one file per project,
an automatic backup before each change, and the history of the last 20 changes.

## What you can do

| You want to… | Where |
| --- | --- |
| Create a project (yourself, or by answering 5 questions) | Home → "Create a project" |
| Add a card (8 types, 6 sources) | Home → "Add widgets" → "Create a custom widget" |
| Create an assistant, a note template, a processing chain | Project page → "Create" in the right list |
| Plan sessions in your free slots | Project page → Planning |
| Change the name, colours, text size, language | Settings |
| Ask in writing | Chat at the bottom: "Add a widget that shows my pages read" |

Every setting has a one-sentence help with an example, a default value and a ↺ button to go back.
"Undo" and "Redo" are always at the top of pages.

## Guides

- [First steps](docs/PREMIERS_PAS.en.md)
- [Customise](docs/PERSONNALISER.en.md)
- [Rebuild a full project, step by step](docs/RECREER_UN_PROJET.en.md)
- [Create a connector](docs/CREER_UN_CONNECTEUR.en.md)
- [The interface (in French)](docs/INTERFACE.md)
- [Hologram scenes, format for an AI (in French)](docs/SCENES_IA.md)
- [Changes from the original version](docs/CHANGEMENTS_GENERIQUE.en.md)

## For developers

```bash
python -m unittest discover -s tests -t .
```

```bash
node --test tests/js/*.test.mjs
```

Browser tests (Playwright required): `JARVIS_E2E=1 python -m unittest tests.test_navigateur`.

- `noyau/`: the logic in Python; `interface/js/noyau/`: its JavaScript twin, checked by `tests/test_croises.py` (exactly the same results).
- `interface/donnees/schemas.json`: every setting (type, default, example, Simple / Advanced level). `interface/donnees/editeurs.json`: the step-by-step wizards.
- `interface/modules/<id>/module.json`: one module = one folder. `connecteurs/<name>/`: one connector = one folder.
- `interface/i18n/fr.json`, `interface/i18n/en.json`: every text. No hard-coded text (checked by the tests).

Only `interface/` is published online (checked by `tests/test_publication.py`).

Licence: to be decided (see `ETAT_WEB.md`).
