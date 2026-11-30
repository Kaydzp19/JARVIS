"""
Les régions du cerveau de JARVIS : un moteur PUR (sans base de données ni réseau).

Chaque région est une petite bibliothèque de fonctions sur des données simples (listes,
dictionnaires). La même logique existe en JavaScript dans demo/moteur/ ; les tests croisés
(tests_croises/) vérifient que les deux donnent les MÊMES résultats.

    langage      adaptateur de modèle (faux modèle déterministe), mots, sens
    neocortex    graphe neurones / synapses, parcours d'une sollicitation (notation,
                 propagation, sélection), plasticité (renforcement, oubli, archivage)
    amygdale     score d'importance (urgence, échéance, enjeu, répétition, marquage)
    thalamus     filtre d'entrée : ignorer, archiver, quarantaine, transmettre
    prefrontal   fiche de tâche, contrat d'action, garde d'écriture à 4 niveaux
    memoire      mémoire de travail (court terme, oubli rapide)
    ganglions    échelle des 6 niveaux de modèles, budget, apprentissage par résultat
    cervelet     routines (action réussie N fois -> routine proposée)
    hippocampe   ingestion récente, rejeu et consolidation pendant le rêve
    reve         nuit en 4 phases (tri, analyse, rêve, réveil), fenêtre 00 h 00 – 05 h 45
    sensoriel    format standard des entrées (voix, agenda, mails, fichiers, machine)
"""
