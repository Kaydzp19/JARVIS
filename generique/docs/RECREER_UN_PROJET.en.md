# Rebuild a full project, step by step

*Français : [RECREER_UN_PROJET.md](RECREER_UN_PROJET.md)*

This example starts from the **empty** version and only uses the interface. It is exactly the central test path
(`tests/navigateur/scenario_central.mjs`), which runs on every code change.
Fictional files used: `tests/donnees/cours_fictif.pdf`, `agenda_fictif.ics`, `progression.csv`.

Test measure: **73 clicks, 19 inputs, 34 screens** for the whole path (9 steps below).

1. **Project "Étude"** (4 clicks): Home → "Create a project" → "Create it myself" → name → "Go to summary" → "Save".
2. **Assistant "Réviseur"** (4 clicks): project page → Assistants → "Create" → name → "Next" → instruction → "Go to summary" → "Save". Read-only: its notes go through "To approve".
3. **Template "Séance"** (7 clicks): Output templates → "Create" → name → "Next" → first part Quiz, 8 items → "Add a part" three times: Sheet, Explanation, Exercises → "Go to summary" → "Save".
4. **Processing** (9 clicks): Processing → "Create" → name → trigger "file dropped" → tick "Sort" and "Reshape" → assistant "Réviseur", template "Séance" → confidence threshold 0.8 → "Save".
5. **Drop and process** (2 clicks): drop `cours_fictif.pdf` → "Process now". The note follows the template, coverage 100 %, **1 doubtful passage** flagged; it waits in "To approve".
6. **Planning** (8 clicks): "Import a calendar" → `agenda_fictif.ics` → "Save" → "Create a rule" → "Save". Three 60-minute sessions are placed in free slots; manual moves are kept.
7. **Three custom cards** (31 clicks): "Next session" (Text, module, `prochaine`), "Notes to approve" (Number, module, `a_valider`), "Progress" (Curve, file, `progression.csv`).
8. **Check**: the three cards are in the "Étude" section of the home page and each opens its page.
9. **Export, erase, import** (7 clicks): the configuration is **identical**, character for character.
