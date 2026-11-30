# Jour 1 — le calendrier Apple (d'abord en lecture seule)

> Sur le PC. Claude Code (web) n'a aucun accès à ton compte Apple. JARVIS lit tous tes calendriers et
> n'écrit que dans « Révisions », seulement ses propres séances, en te prévenant et en journalisant tout.

## 1. Lecture seule

Suis `scripts\agenda\connexion_icloud.md` étapes 1 à 3. La commande liste tes calendriers et le nombre
d'événements sur 7 jours. Rien n'est écrit. Dans `reglages.local` : `agenda_mode=caldav`.

Dans la page Révisions (onglet Agenda), tu peux **exclure** un calendrier du planning. Un événement marqué
« disponible/libre » ne bloque pas ; un événement « journée entière » est une contrainte souple (réglable).

## 2. Un seul événement de test, dans un calendrier de test

`agenda_dedie=JARVIS-Test`, puis `python -m modules.agenda.connexion_icloud test-ecriture` : trois ✓ attendus
(créé et relu, supprimé, autres calendriers identiques). Puis `agenda_dedie=Révisions`.

## 3. Le vrai calendrier « Révisions »

`python jarvis.py revisions cycle` : JARVIS planifie les 7 prochains jours et crée ses séances
(« Révision - Matière : Chapitre », durée, type, lien vers la note, alerte 15 min). **Jamais** de note, de
moyenne, d'appréciation ni de contenu de cours dans un événement (vérifié à chaque fois, sinon arrêt).

Tes gestes gagnent toujours :

- tu **déplaces** une séance dans Apple → elle est verrouillée là, le reste est replanifié autour ;
- tu la **supprimes** → elle n'est pas recréée au même endroit ; un autre créneau t'est proposé une seule fois ;
- une séance qui commence dans moins d'1 h ou déjà passée n'est jamais déplacée automatiquement.

Le calendrier est relu toutes les 15 min et avant chaque replanification. Si CalDAV ne marche pas : le plan B
est dans `scripts\agenda\connexion_icloud.md` (export `.ics` ou Mac comme machine d'écriture).
