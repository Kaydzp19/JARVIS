"""Faux coffre Obsidian de RÉVISIONS (tout est FICTIF, cours inventés) : un dossier par matière, des notes en vrac."""

EXISTANTS = {
    "Mathématiques": ["15 │ 09 - Fonctions de référence", "29 │ 09 - Suites numériques", "13 │ 10 - Dérivation"],
    "NSI": ["16 │ 09 - Types de base en Python", "30 │ 09 - Fonctions en Python", "14 │ 10 - Booléens et conditions"],
    "Enseignement scientifique": ["17 │ 09 - Le Soleil source d'énergie", "01 │ 10 - L'atmosphère terrestre", "15 │ 10 - L'effet de serre"],
    "Anglais": ["24 │ 09 - Le Comparatif et le Superlatif en Anglais", "08 │ 10 - Les Temps du Passé", "22 │ 10 - Les Modaux"],
    "Histoire-Géographie": ["18 │ 09 - Les Lumières", "02 │ 10 - La monarchie absolue", "16 │ 10 - L'Europe en 1815"],
    "Français": ["17 │ 09 - Presentation de Document et Analyse de Presse", "01 │ 10 - La poésie du XIXe siècle", "15 │ 10 - Les figures de style"],
}

VRAC = {
    "Mathématiques": {
        "cours second degre.md": """# Second degré (cours du 24/11)

## Forme développée et forme canonique
Polynôme du second degré : une fonction f(x) = ax² + bx + c avec a non nul.
Forme canonique : f(x) = a(x − α)² + β avec α = −b / (2a).
Exemple : f(x) = x² − 6x + 5 = (x − 3)² − 4.

## Discriminant et racines
Discriminant : le nombre Δ = b² − 4ac.
Règle : si Δ > 0 il y a deux racines, si Δ = 0 une racine double, si Δ < 0 aucune racine réelle.
Formule des racines : x = (−b ± √Δ) / (2a).
Exemple : pour f(x) = x² − 5x + 6, Δ = 1 et les racines sont 2 et 3.
Attention : ne pas oublier le signe moins devant b dans la formule des racines.
Méthode : calculer Δ, regarder son signe, puis appliquer la formule.""",
        "exos second degre.md": """Second degré : signe du trinôme
Règle : le trinôme a le signe de a à l'extérieur des racines.
Tableau de signes :
| x | −∞ | x1 | x2 | +∞ |
| f(x) | signe de a | 0 | signe de −a | 0 |
Attention : si Δ < 0 le trinôme garde le signe de a partout.""",
        "probas brouillon.md": """Probabilités conditionnelles
Probabilité conditionnelle : la probabilité de A sachant B, notée P_B(A) = P(A ∩ B) / P(B).
Exemple : un arbre pondéré.""",
    },
    "NSI": {
        "listes python.md": """# Listes et boucles en Python (cours du 25/11)

## Les listes
Liste : une suite ordonnée de valeurs, écrite entre crochets.
Indice : la position d'un élément, en commençant à 0.
```python
notes = [12, 15, 9]
print(notes[0])
notes.append(18)
```
Attention : l'indice du dernier élément est len(liste) − 1.

## Parcours avec for
Boucle for : elle répète un bloc pour chaque élément d'une liste.
```python
total = 0
for n in notes:
    total = total + n
```
Méthode : initialiser un accumulateur avant la boucle, le mettre à jour dans la boucle.
Exemple : la somme de [12, 15, 9, 18] vaut 54.""",
        "tp boucles.md": """Boucles : range
Fonction range : range(n) produit les entiers de 0 à n − 1.
```python
for i in range(3):
    print(i)
```
Attention : range(3) ne contient pas 3.""",
    },
    "Enseignement scientifique": {
        "bilan radiatif.md": """# Le bilan radiatif terrestre (cours du 26/11)

## La puissance reçue
Constante solaire : la puissance reçue par mètre carré au sommet de l'atmosphère, S = 1361 W/m².
Albédo : la fraction de la puissance solaire réfléchie, A = 0,3 pour la Terre.
Formule : P = S × (1 − A) / 4
Données : S = 1361 ; A = 0,3
Exemple : la Terre absorbe environ 238 W/m² en moyenne.

## L'équilibre
Règle : à l'équilibre, la puissance absorbée est égale à la puissance émise.
| Surface | Albédo |
| Neige fraîche | 0,8 |
| Océan | 0,1 |
| Forêt | 0,15 |
Attention : l'albédo n'a pas d'unité.""",
    },
    "Anglais": {
        "present perfect.md": """# Present Perfect (cours du 23/11)

## Formation
Present perfect : have ou has suivi du participe passé.
Exemple : I have visited London twice.
Règle : on l'emploie pour un lien entre le passé et le présent.

## Marqueurs
Since : depuis un point de départ, since 2020.
For : pendant une durée, for three years.
Attention : on ne l'emploie pas avec une date passée précise comme yesterday.
Vocabulaire : already = déjà
Vocabulaire : yet = encore, déjà (question)
Vocabulaire : ever = déjà, un jour
Vocabulaire : never = jamais
Vocabulaire : just = venir de""",
    },
    "Histoire-Géographie": {
        "revolution.md": """# La Révolution française (cours du 20/11)

## 1789, l'année des ruptures
États généraux : une assemblée des trois ordres réunie le 5 mai 1789.
Le 14 juillet 1789, la prise de la Bastille.
Déclaration des droits de l'homme et du citoyen : texte adopté le 26 août 1789.
Exemple : l'article 1 affirme que les hommes naissent libres et égaux en droits.

## La fin de la monarchie
En 1792, la République est proclamée.
Attention : la monarchie constitutionnelle précède la République.
Méthode : situer chaque événement sur une frise avant de l'expliquer.""",
    },
    "Français": {
        "roman recit.md": """# Le roman et le récit (cours du 21/11)

## Le narrateur
Narrateur : la voix qui raconte l'histoire, différente de l'auteur.
Focalisation interne : le récit suit le point de vue d'un personnage.
Focalisation zéro : le narrateur sait tout, il est omniscient.
Exemple : « Il sentit son cœur battre » relève de la focalisation interne.

## Le temps du récit
Analepse : un retour en arrière dans le récit.
Attention : ne pas confondre l'auteur et le narrateur.
Méthode : repérer qui voit, qui parle, puis à quel moment.""",
    },
}

# Fichiers spéciaux : un marqueur iCloud (fichier pas encore téléchargé) et une copie en conflit
MARQUEURS = {"Mathématiques": "Géométrie repérée.md"}
CONFLITS = {"Français": ("roman recit.md", "roman recit 2.md")}


# Transcriptions FICTIVES rangées dans <Matière>/Sources/ (le moteur de séance ne lit que <Matière>/ ; l'Atelier lit tout).
# Segments : ^p<page>-l<ligne> (PDF ou photo), ^t<hh>-<mm>-<ss> (audio).
SOURCES = {
    "Mathématiques/Sources/fiche second degre - transcription.md": (
        "---\nstatut: validée\nsource: fiche second degre.pdf\n---\n\n# Fiche second degré (cours du 24/11)\n\n"
        "Trinôme : une expression de la forme ax² + bx + c avec a non nul. ^p1-l1\n"
        "Discriminant : le nombre Δ = b² − 4ac. ^p1-l2\n"
        "Si Δ > 0, le trinôme a deux racines réelles distinctes. ^p1-l3\n"
        "Si Δ = 0, le trinôme a une racine double x = −b / (2a). ^p2-l1\n"
        "Si Δ < 0, le trinôme n'a pas de racine réelle. ^p2-l2\n"
        "Forme canonique : a(x − α)² + β, avec α = −b / (2a). ^p2-l3\n"),
    "Anglais/Sources/podcast present perfect - transcription.md": (
        "---\nstatut: à relire\nsource: podcast present perfect.m4a\n---\n\n# Podcast present perfect (cours du 19/11)\n\n"
        "The present perfect links a past action to the present moment. ^t00-00-15\n"
        "We form it with have or has plus the past participle. ^t00-00-42\n"
        "Use since with a starting point, like since 2020. ^t00-01-30\n"
        "Use for with a duration, like for three years. ^t00-02-05\n"),
}
