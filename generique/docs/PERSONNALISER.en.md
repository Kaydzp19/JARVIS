# Customise

*Français : [PERSONNALISER.md](PERSONNALISER.md)*

Everything is set **inside the app**. Every setting has: a simple label, a one-sentence help with an example,
a safe default value and a ↺ button. Rare settings are folded under "Advanced".

## Settings (16 folded sections)

Appearance · Language · Assistant · Modules · Projects · Widgets · Assistants · Output templates · Processing ·
Connected services · Voice · Notifications · Permissions · Example data · Export and import · Advanced file.

## Appearance

Assistant name, tone, colours, density, text size (16 to 20), sphere (speed, links), animations.
The palette is **guarded**: if a colour makes text hard to read (contrast under 4.5), JARVIS says so and suggests
a close readable colour, in one click. "Change the theme step by step" guides you in 4 steps.

## Modules

Each module shows **its permissions before it is turned on**. Turning it off removes its cards from the home page.
Voice, mail, web watch and PC control are **demos**. Four actions stay locked (delete for good, send outside, pay,
touch the system): they ask for your confirmation, and neither the AI nor a setting can change that.

## Assistants

Name, role, instruction, tools (closed list, each tool explained), model level, own memory, max turns,
write rights (**read-only by default**). An assistant never has more rights than its project.
"Try" makes it work on a fictional text, saving nothing.

## Output templates

Ordered parts (text, quiz, sheet, explanation, exercises, glossary, diagram), the number of items, an instruction,
and the file name with variables: `{sujet}`, `{date}`, `{projet}`. `{sources}` in an instruction repeats the sources.
Four neutral templates are provided.

## Processing

When (file dropped, at night, on demand), which steps (extract, sort, reshape, check, approve, file, compress),
how to sort, which assistant and template, which confidence threshold. Local by default.
Only doubtful passages need review; unknown files go to "To sort".

## By chatting

"Add a widget that shows my pages read", "Rename the assistant to Nova", "What does the dream time do?".
JARVIS **suggests**: the suggestion waits in "To approve". You can turn suggestions off in Permissions.

## Advanced file (optional)

Settings → "Advanced file" shows the whole configuration. A mistake gives a simple message with the fix,
and nothing breaks. This file is never required.

## Share your configuration

Settings → "Export and import": the exported file holds your projects, cards, assistants, templates, processing and theme,
**without your data or keys**. Importing it elsewhere gives exactly the same configuration.
