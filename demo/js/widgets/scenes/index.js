// Les scènes connues de l'interface ; toute autre scène utilise le widget générique.
import generique from './generique.js';
import graphique from './graphique.js';
import machine from './machine.js';
import meteo from './meteo.js';
import note_privee from './note_privee.js';
import notes_retenues from './notes_retenues.js';
import planification from './planification.js';
import resume_nuit from './resume_nuit.js';
import systeme from './systeme.js';
import depense from './depense.js';
import progression from './progression.js';
import memoire_travail from './memoire_travail.js';
import regions from './regions.js';
import comparateur from './comparateur.js';
import digestion from './digestion.js';
import depot from './depot.js';
import relecture from './relecture.js';
import correction from './correction.js';
import reviser from './reviser.js';

export const SCENES = { notes_retenues, graphique, machine, meteo, resume_nuit, note_privee, planification,
  systeme, depense, progression, memoire_travail, regions, comparateur, digestion, depot, relecture, correction, reviser };
export const sceneDe = (nom) => SCENES[nom] || generique;
