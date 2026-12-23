# Comprendre l'entreprise d'agents

JARVIS travaille comme une petite entreprise. Toi, Kayd, tu es le patron. Tu donnes un ordre ; une équipe d'agents
le prépare ; **rien d'important ne se fait sans ton tap**. Dans le prototype, tout est une **simulation fictive** :
aucun agent ne tourne vraiment, aucune donnée ne sort.

## Le schéma

```
                 Kayd (toi : tu décides)
                          |
                          v
             Orchestrateur (découpe l'ordre)
                          |
   +-------+--------+-----+-----+--------+--------+
   |       |        |           |        |        |
Mémoire Documents Qualité  Développeur Recherche Trading
   |       |        |           |        |        |
 agents  agents   agents      agent    agents   agents
                                           (+ Réseaux, Santé, Études, Business)
```

- **Kayd** : tu écris un ordre, tu valides ou refuses ce qui attend ton tap (en jaune).
- **Orchestrateur** : il lit l'ordre, choisit les services, et dit pourquoi (budget, risque).
- **Services** (10) : des groupes d'agents qui font le même genre de travail.
- **Agents** (27) : chacun a un seul rôle, écrit en une phrase sur sa fiche (onglet Équipe).

## Les 10 services

| Service | Ses agents | Ce qu'ils font |
|---------|------------|----------------|
| Mémoire | Archiviste, Relieur, Rêveur | Rangent les notes, trouvent les liens, rapprochent des idées la nuit |
| Documents | Analyseur, Rédacteur, Classeur | Lisent vidéos et cours, écrivent des brouillons, classent |
| Qualité | Évaluateur, Relecteur, Testeur | Notent les erreurs, relisent, vérifient |
| Développeur | Développeur | Prépare les nouveaux widgets |
| Recherche | Chercheur, Veilleur | Résument des sources, suivent des sujets |
| Trading | Analyste, Quant, Gardien du risque, et d'autres | Idées de trade **papier**, mur de risque |
| Réseaux | Plume X, Statisticien | Brouillons de posts, mesures |
| Santé | Coach | Sport et sommeil |
| Études | Tuteur, Interrogateur, Réviseur | Révisions, questions, fiches |
| Business | Chef de business, Veille, Contenu, et d'autres | Service « à vérifier » : boutique d'exemple |

## Les 4 verrous (jamais sans toi)

1. **Supprimer** quelque chose.
2. **Envoyer** quelque chose à l'extérieur (mail, post).
3. **Argent ou crypto**.
4. **Changer le système** (réglages du PC).

Ces actions vont toujours dans « À valider ». Un agent ne peut pas les faire seul, même en mode Auto.

## Où le voir

- Sur l'accueil : la carte **Entreprise** (avant l'Équipe), ou tape `ouvre l'entreprise`.
- Dans la salle de contrôle : l'organigramme vivant (qui travaille, qui attend), le lecteur (pause, vitesse,
  rejouer), le tableau des tâches, et tes contrôles (stop d'un agent, d'un service, retour arrière).
- Le bouton **Visite de la démo** joue 6 scénarios à la suite (90 secondes).

En mode réel (sans données d'exemple), la salle de contrôle affiche « Arrive avec le PC. » : rien n'est inventé.
