# JARVIS

Assistant personnel pour Windows. L'IA tourne sur ton PC ([Ollama](https://ollama.com)) ; rien ne part en ligne sans ton accord.

- Écrit en Rust avec [Tauri 2](https://tauri.app). Une installation neuve est vide.
- Tes notes `.md` (Obsidian) sont la vérité. JARVIS les lit, les relie et répond en citant ses sources.
- Quatre actions demandent toujours ton clic dans une fenêtre Windows : supprimer définitivement, envoyer vers l'extérieur, argent, modifier le système.
- **STOP** ou `Ctrl+Alt+J` arrête tout.

## Essayer
Télécharge `JARVIS-Setup.exe` dans les fichiers du dernier [essai réussi](https://github.com/Kaydzp19/JARVIS/actions/workflows/windows.yml), lance-le, puis suis [`GUIDE.md`](GUIDE.md). Le programme n'est pas signé : Windows affichera un avertissement.

## Où en est le projet
Voir [`ETAT_02.md`](ETAT_02.md) (la 0.2) et [`ETAT_V1.md`](ETAT_V1.md) (la 0.1). Plan du code et commandes : [`CLAUDE.md`](CLAUDE.md). L'ancienne maquette est dans `prototype/`.
