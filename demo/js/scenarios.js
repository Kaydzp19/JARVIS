// Les scénarios rejouables de la démo (données fictives). Chacun montre une règle de JARVIS.
// « avant » prépare le monde (ex. budget presque épuisé) ; « pas » sont dits à JARVIS, dans l'ordre.

export const SCENARIOS = [
  { id: 'simple', titre: 'Question simple', regle: 'Le code seul suffit : niveau 1, gratuit, aucune IA.',
    pas: [{ texte: 'Quel prix pour une tasse ?', projet: 'Atelier' }] },
  { id: 'escalade', titre: 'Gros contexte : escalade', regle: 'Échec au premier niveau, UNE escalade (abonnement), pas plus.',
    pas: [{ texte: 'Compare les programmes 5 km et 10 km', projet: 'Coach', options: { difficulte_reelle: 4 } }] },
  { id: 'sensible', titre: 'Note sensible', regle: 'Une note sensible ne quitte jamais la machine (niveaux 1 à 4 seulement).',
    pas: [{ texte: 'Que dit le suivi médical du testeur ?', projet: 'Coach' }] },
  { id: 'budget', titre: 'Budget dépassé', regle: 'Plafond de 10 € atteint : la grosse tâche payante est bloquée AVANT tout appel.',
    avant: { budget: { api_eur: 10 } },
    pas: [{ texte: 'Rédige le rapport de la bêta', projet: 'Coach', options: { pieces_jointes_jetons: 90000 } }] },
  { id: 'proposition', titre: 'Proposition à valider', regle: 'Rédiger = proposer : la synthèse attend ta validation (en jaune).',
    pas: [{ texte: 'Rédige un brouillon de la lettre aux clients', projet: 'Atelier' }] },
  { id: 'import', titre: 'Import en quarantaine', regle: 'Le thalamus met toute conversation importée en quarantaine ; la publicité est ignorée.',
    recevoir: [{ source: 'chatgpt', titre: 'Conversation : idées de tote bags', texte: 'Trois idées de motifs pour les tote bags de printemps : fleurs, vélos, cafés.', projet: 'Atelier' },
      { source: 'mail', titre: 'Promo exclusive', texte: 'Gagnez une offre exclusive, cliquez vite pour les soldes !', projet: 'Atelier' }] },
  { id: 'nuit', titre: 'Nuit complète simulée', regle: '00:00 → 05:45 en 10 s : tri, analyse, rêve, réveil ; une idée par projet, en jaune.',
    nuit: true },
  { id: 'garde', titre: 'Agent sur une note de Kayd', regle: 'Un agent veut modifier ta note. Au niveau maximum (par défaut) : il écrit, version précédente gardée, journal, bouton annuler, revue du matin. Aux niveaux 1 à 4 : il propose.',
    pas: [{ texte: 'Corrige la grille des prix', projet: 'Atelier', note: 'Grille des prix' }] },
  { id: 'digestion', titre: 'Digestion de 200 conversations', regle: 'Doublons écartés, idées atomisées, contradictions (la plus récente gagne), concepts ; score avant / après.',
    digestion: true },
  { id: 'croisee', titre: 'Vue croisée (lecture seule)', regle: 'Toi seul vois tous les projets à la fois, sans aucune synapse entre eux.',
    pas: [{ texte: 'Où en sont tous mes projets ?', projet: '*' }] },
];
