# PolySchedule | Extension Firefox pour l'Horaire de Polytechnique Montréal

**PolySchedule** est une extension WebExtension pour **Mozilla Firefox** qui transforme l'horaire de cours textuel et austère du dossier étudiant de **Polytechnique Montréal** (`https://dossieretudiant.polymtl.ca/WebEtudiant7/PresentationHorairePersServlet`) en un calendrier visuel interactif, coloré, moderne et ergonomique.

---

## ✨ Fonctionnalités principales

1. 🗓️ **Grille Hebdomadaire Visuelle & Démarcations Franches**
   - Remplacement du tableau textuel par une grille de calendrier fluide et spacieuse (95% de la largeur de l'écran, jusqu'à 1440px).
   - Démarcations claires et lignes franches entre les tranches d'heures.
   - Fusion automatique des périodes consécutives d'un même cours en blocs unifiés (ex. 8h30–12h30).

2. 🎨 **Code Couleur Intelligent & Personnalisable**
   - Palette de couleurs moderne et distincte assignée à chaque sigle de cours (`LOG3900`, `INF8480`, `LOG3000`, etc.).
   - Personnalisation libre : cliquez sur la pastille de couleur d'un cours pour lui attribuer la couleur de votre choix.

3. 🅰️ / 🅱️ **Filtre d'alternance Semaine A (B1) / Semaine B (B2)**
   - Polytechnique utilise des laboratoires aux deux semaines (`Lab. 2 sem. (B1)` et `Lab. 2 sem. (B2)`).
   - Basculez en un clic entre :
     - 🌟 **Toutes les semaines** (vue combinée avec badges)
     - 🅰️ **Semaine A (B1)** (met en valeur les cours hebdo + labos B1)
     - 🅱️ **Semaine B (B2)** (met en valeur les cours hebdo + labos B2)

4. ⚠️ **Détection et mise en valeur des conflits d'horaire**
   - Identification automatique des chevauchements d'horaire réels.
   - Bannière d'alerte et affichage côte-à-côte hachuré avec bordure d'alerte pour localiser immédiatement les cours en conflit.

5. 🏢 **Reconnaissance des Pavillons et Locaux**
   - Décodage des locaux : *Pavillon Lassonde* (`L-4812`), *Pavillon Principal* (`M-1410`, `B-415`), *Pavillon J.-A. Bombardier*, ainsi que les cours *À distance* (`DISTANCE03`, `INTERNET`).
   - Précision de l'étage et du mode d'enseignement (synchrone / asynchrone / présentiel).

6. 🎓 **Cartes récapitulatives & Statistiques**
   - Tableau de bord avec le nombre total de crédits inscrits, nombre de cours, total d'heures par semaine et indicateur de conflits.
   - Fiches détaillées par cours affichant les enseignants, les groupes théoriques/laboratoires et les séances.

7. 📥 **Export iCalendar (.ics) avec Préservation des Couleurs**
   - Export en 1 clic d'un fichier `.ics` complet compatible **Google Calendar**, **Apple Calendar**, **Outlook** avec récurrences hebdomadaires et bimensuelles (B1 / B2), enseignants, locaux et couleurs exactes préservées (RFC 7986 / Apple Calendar).
   - Définition automatique des dates du trimestre (du lundi 24 août au 10 décembre pour l'automne).

8. 📋 **Bascule instantanée vers la Vue Classique**
   - Bouton de bascule immédiate vers la vue classique originale sans rechargement de page.

---

## 🚀 Comment installer l'extension

### 🌐 Option A : Dans Google Chrome / Chromium / Brave / Edge
1. Ouvrez **Google Chrome** (ou Edge / Brave).
2. Dans la barre d'adresse, accédez à : `chrome://extensions` (ou `edge://extensions` / `brave://extensions`).
3. Activez le **« Mode développeur »** (*Developer mode*) via l'interrupteur en haut à droite.
4. Cliquez sur le bouton **« Charger l'extension non empaquetée »** (*Load unpacked*).
5. Sélectionnez le dossier racine du projet : `/home/tristan/polyScheduleExtension`.
6. *(Optionnel pour les tests locaux)* : Cliquez sur les **Détails** de l'extension PolySchedule et activez l'option **« Autoriser l'accès aux URL de fichier »** (*Allow access to file URLs*).
7. Rendez-vous sur votre dossier étudiant :
   `https://dossieretudiant.polymtl.ca/WebEtudiant7/PresentationHorairePersServlet`

---

### 🦊 Option B : Dans Mozilla Firefox
1. Ouvrez **Mozilla Firefox**.
2. Dans la barre d'adresse, accédez à : `about:debugging#/runtime/this-firefox`.
3. Cliquez sur le bouton **« Charger un module temporaire... »** (*Load Temporary Add-on...*).
4. Sélectionnez le fichier **`manifest.json`** (ou l'archive **`polySchedule-v1.0.0.zip`**).
5. Rendez-vous sur votre dossier étudiant :
   `https://dossieretudiant.polymtl.ca/WebEtudiant7/PresentationHorairePersServlet`

---

## 🧪 Aperçu immédiat (Page de démonstration locale)

Vous pouvez tester et admirer le résultat immédiatement sans vous connecter au portail en ouvrant simplement :
- [demo.html](file:///home/tristan/polyScheduleExtension/demo.html)
- [test/test-page.html](file:///home/tristan/polyScheduleExtension/test/test-page.html)

---

## 📁 Structure des fichiers

```
polyScheduleExtension/
├── manifest.json                  # Manifest V3 pour Firefox
├── content.js                     # Script principal (DOM parser, grille, interactions, .ics)
├── content.css                    # Styles modernes
├── popup/
│   ├── popup.html                 # Interface du bouton de la barre d'outils
│   ├── popup.css                  # Styles du popup
│   └── popup.js                   # Contrôles et calcul de la semaine en cours
├── icons/
│   ├── icon16.png, icon32.png, ...
│   └── icon.svg                   # Icônes de l'extension
├── test/
│   └── test-page.html             # Page de test locale
├── demo.html                      # Démonstration interactive
├── polySchedule-v1.0.0.zip        # Archive prête à installer
└── README.md                      # Documentation
```
