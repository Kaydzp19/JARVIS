// Contenus FICTIFS pour « Essayer » (bac à sable) : textes dans les fichiers de langue.
import { t } from './i18n.js';

export const exempleTexte = () => t('demo.texte');
/** Un faux fichier scanné : une ligne douteuse (« ?? ») pour montrer la relecture des passages douteux. */
export const exempleFichier = () => ({ nom: t('demo.fichier_nom'), contenu: '%SCAN\n' + t('demo.fichier_contenu') });
