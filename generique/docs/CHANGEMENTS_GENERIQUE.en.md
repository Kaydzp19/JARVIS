# Changes from the original version (V7)

*Français : [CHANGEMENTS_GENERIQUE.md](CHANGEMENTS_GENERIQUE.md)*

| Original version | Generic version |
| --- | --- |
| Made for one person, with their projects, subjects and services | **Empty** at start; everything is created in the app |
| Projects, cards and settings written in code | Everything is **data** (JSON) checked by a schema, exportable, importable |
| Settings in files | Every setting in the interface: label, help with example, default, ↺ |
| Modules always present | Module registry: one folder per module, permissions shown before activation |
| Real readers and services | Fake generic readers and an example connector; one connector = one folder |
| French text in code | French and English, every text in `interface/i18n/` |
| One theme | Palette, density, text size, sphere, animations — with a contrast guard |

**Kept**: the single page with the fixed sphere and the chat at the bottom, pages opened from cards, the sober style
(no forced capitals, no emoji, contrast 4.5, 44 px targets), the brain (memory, log, night dream, "To approve"),
the 4 locks on irreversible actions.

**Removed**: all personal data (names, subjects, schools, services, hardware, paths), all real connectors.

**Divergence risk**: the generic version is a standalone copy (`generique/`). A fix made in the original version
does not reach it automatically: see `ETAT_GENERIQUE.md`.
