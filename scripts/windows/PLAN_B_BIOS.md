# Plan B : réveil par le BIOS (si la tâche de 23:55 ne réveille pas le PC)

Quand Windows n'arrive pas à réveiller le PC (minuteurs bloqués, veille prolongée, pilote), la carte
mère peut le faire seule : c'est le **réveil par l'horloge (RTC)**.

1. Redémarre le PC et appuie plusieurs fois sur **Suppr** (ou **F2**) dès l'écran noir : le BIOS s'ouvre.
2. Passe en **mode avancé** (souvent **F7**).
3. Cherche le réglage de réveil par horloge. Son nom change selon la marque :
   - « Power On By RTC » (souvent ASUS) ;
   - « Resume By RTC Alarm » (souvent MSI) ;
   - « Resume by Alarm » (souvent Gigabyte) ;
   - « RTC Alarm Power On » (souvent ASRock).
   Il est en général dans **Avancé > APM** ou **Gestion de l'alimentation**.
4. Active-le, choisis **tous les jours** (« Every Day ») à **23:55:00**.
5. Si un réglage **ErP** (ou « EuP ») existe, mets-le sur **désactivé** : sinon la carte mère coupe
   tout courant et ne peut plus se réveiller.
6. **F10** pour enregistrer et quitter.

Attention :
- le réveil par le BIOS fonctionne depuis l'**arrêt** ou la **veille prolongée**, pas toujours depuis la
  veille simple : dans ce cas, garde la tâche Windows (elle lance JARVIS dès que le PC est allumé, grâce
  à « exécuter dès que possible ») ;
- après une mise à jour du BIOS, les réglages reviennent souvent aux valeurs d'usine : vérifie-les.
