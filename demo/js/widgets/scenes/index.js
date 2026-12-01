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

export const SCENES = { notes_retenues, graphique, machine, meteo, resume_nuit, note_privee, planification,
  systeme, depense, progression, memoire_travail, regions, comparateur, digestion };
export const sceneDe = (nom) => SCENES[nom] || generique;
/** Les scènes apportées par les extensions de projet (chargées à la demande, voir js/extensions.js). */
export function ajouterScenes(scenes) { for (const [k, v] of Object.entries(scenes || {})) if (!(k in SCENES)) SCENES[k] = v; }
