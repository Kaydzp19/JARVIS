# Jour 1 : ce qui n'a pas pu être testé sans votre PC (et quoi faire)

Tout a été construit et testé avec des **services factices**. Ces points-là ne seront vérifiés que sur le vrai PC :

| Risque | Probabilité | Si ça arrive |
|---|---|---|
| Le PC ne se réveille pas seul la nuit | moyenne | `pc\nuit.ps1 -Verifier` ; BIOS : « Wake on RTC » activé, « ErP » désactivé ; plan B : `scripts\windows\PLAN_B_BIOS.md` |
| Pronote refuse la connexion (jeton, CAS de l'établissement) | moyenne | le plan B Pawnote prend le relais après 2 échecs ; sinon refaire le QR code (autorisation 5) |
| Pont Pawnote (`projets/revisions/scripts/pronote/pont_pawnote.mjs`) jamais exécuté | élevée | `node projets\revisions\scripts\pronote\pont_pawnote.mjs version` ; signaler l'erreur exacte |
| Agenda iCloud (CalDAV) : calendrier « JARVIS Révisions » non créé | faible | vérifier le mot de passe d'application Apple ; `python jarvis.py revisions etat` |
| iCloud Drive : fichiers « à la demande » pas téléchargés à temps | moyenne | réglage `attente_telechargement_s` (20 s par défaut) à augmenter ; cocher « Toujours garder sur cet appareil » pour le dossier JARVIS |
| Health Auto Export : format JSON différent selon la version | moyenne | `python jarvis.py sante --reel` ; adapter `modules/sante/source.py` (noms des métriques) |
| Mail iCloud (IMAP) : en-têtes inattendus | faible | lecture seule ; rien ne peut être abîmé ; signaler l'erreur |
| Voix : faster-whisper / Piper / openWakeWord à l'installation (CUDA) | moyenne | la voix est désactivée par défaut (`voix_active=false`) ; l'interface marche sans |
| IA locale : un candidat ne tient pas dans 12 Go | faible | le banc d'essai l'écarte tout seul ; `config/modeles_candidats.json` |
| OpenRGB ne voit pas les lumières | moyenne | sans gravité ; tâche « JARVIS - lumières » à retirer |
| Tunnel Cloudflare / MCP distant | moyenne | sans lui, Claude Desktop et Claude Code marchent (MCP local) ; seuls claude.ai et Gemini à distance attendent |
| Scripts `pc\` : analysés et essayés en `-DryRun` dans la CI Windows, jamais exécutés pour de vrai | moyenne | lancer d'abord avec `-DryRun` ; le journal est dans `~/.jarvis/pc.log` |

Rien d'irréversible n'est fait automatiquement : pas de suppression, pas de poussée sur `main`, pas de dépense hors plafonds.
