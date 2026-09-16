# Système Complet d'Adaptation des Programmes

## ✨ Nouvelles Fonctionnalités

### 1. Page "Mon Profil" (ProfileEditPage)
**Objectif:** Permettre à l'utilisateur de modifier ses infos à tout moment

**Fonctionnalités:**
- ✅ Modifier nom, âge, genre, taille, poids, poids cible
- ✅ Changer d'objectif (perte, prise, tonification, force, etc.)
- ✅ Ajuster niveau d'activité
- ✅ Modifier fréquence d'entraînement (1-7 jours/sem)
- ✅ Ajouter notes de santé/blessures
- ✅ Sauvegarder automatiquement

**Flux:**
```
Utilisateur → "Mon Profil" (Sidebar)
            → Modifie ses infos
            → "Enregistrer"
            → Profil mis à jour
            → Suggestion: Régénérer programme
```

### 2. Page "Créer Programme" (CustomProgramBuilderPage)
**Objectif:** Donner contrôle complet à l'utilisateur sur son programme

**4 Étapes de Création:**

**Étape 1: Infos de Base**
- Nom du programme (ex: "Push/Pull/Legs Été")
- Description (optionnel)
- Durée (4-12 semaines)
- Fréquence d'entraînement (1-7 jours/sem)

**Étape 2: Jours Disponibles**
- Sélectionner les jours de la semaine
- Interface: Cases à cocher (Lun, Mar, Mer, etc.)
- Feedback: "X jours sélectionnés"

**Étape 3: Focus Musculaire**
- Choisir zones prioritaires
- Options: Chest, Back, Shoulders, Arms, Legs, Core, Glutes
- Peut sélectionner plusieurs

**Étape 4: Éditer Exercices**
- Ajouter séances et exercices
- Pour chaque exercice:
  - Nom (ex: "Développé Couché")
  - Sets (ex: 4)
  - Reps (ex: "8-10")
  - Rest (ex: 90s)
- Possible d'ajouter/supprimer séances et exercices

**Génération Automatique:**
- Crée 8 semaines (ou durée choisie)
- Phases: Adaptation → Hypertrophie → Force → Décharge
- Adapte sets/reps par phase:
  - Sem 1-2: -1 set, +3 reps (technique)
  - Sem 3-4: +0 set, -2 reps (hypertrophie)
  - Sem 5-6: +1 set, -4 reps (force)
  - Sem 7-8: -1 set, +4 reps (décharge)

**Résultat:** Programme versionné sauvegardé en DB

### 3. Adaptation Intelligente (RegenerateProgramPage Amélioré)

**Analyse Automatique:**
- Compte nombre d'exercices différents enregistrés
- Calcule nombre total de séries
- Évalue progression des poids

**Recommandations Adaptées:**
- Peu d'exercices → "Augmentez la variété"
- Progression faible → "Augmentez l'intensité"
- Progression forte → "Maintenez progression linéaire"

**Génération Adaptée du Programme v2, v3, etc.:**
- Si utilisateur a peu d'entraînement: Volume réduit
- Si progression forte: Intensité augmentée
- Génère automatiquement PPL ou Full Body selon fréquence

### 4. Types d'Adaptation

#### A. Adaptation à la Progression
```
Semaine 1: 5 sets × 8 reps
↓
Analyse: utilisateur progresse bien
↓
Semaine 2: 6 sets × 6-8 reps (plus de volume, moins de reps)
```

#### B. Adaptation aux Préférences
```
User: "Je veux 4 jours/sem"
User: "Objectif: Force max"
User: "Focus: Poitrine + Dos"
↓
Programme Auto-Généré:
- Lun/Mer/Ven/Sam: 4 jours
- Reps basses: 3-6
- Exercices push/pull prioritaires
```

#### C. Adaptation aux Disponibilités
```
User: "Jours libres: Lun, Mer, Ven"
↓
Programme: Sesame ces jours exactement
↓
Adapte automatiquement ordre exercises
```

## 📊 Flux Complet Utilisateur

### Scénario 1: Modification du Profil
```
1. Cliquer "Mon Profil"
2. Modifier: fréquence 3→4 jours/sem
3. "Enregistrer"
4. Aller "Générer"
5. Nouveau programme généré (adapté à 4 jours)
```

### Scénario 2: Création Personnalisée
```
1. Cliquer "Créer Programme"
2. Étape 1: Nom = "Hypertrophie Elite", 12 semaines
3. Étape 2: Lun/Mar/Jeu/Sam (4 jours)
4. Étape 3: Focus = Chest, Back, Legs
5. Étape 4:
   - Lun (Push): Bench, Incline, Lateral Raises
   - Mar (Pull): Rows, Pullups, Curls
   - Jeu (Legs): Squat, Leg Press, Leg Curl
   - Sam (Accessories): Flyes, Tricep Extensions, Core
6. "Créer Programme" → v1 générée
```

### Scénario 3: Régénération Adaptée
```
1. 4 semaines d'entraînement enregistrées
2. Cliquer "Générer"
3. Système analyse:
   - 25 séries enregistrées
   - 8 exercices différents
   - Progression: +5kg moyenne
   → Recommendation: "Bonne variété. Progressez en poids."
4. "Générer v2"
5. Nouvelle program générée, plus intensive
```

## 🔄 Adaptation Automatique

### La DB stocke:
- `training_programs.program_data`: Toutes les 8 semaines
- `training_programs.version`: v1, v2, v3...
- `training_programs.ai_notes`: Raison de la génération
- `profiles`: Toutes les infos pour adapter

### Avant d'adapter:
- Vérifie fréquence d'entraînement actuelle
- Compte exercices différents enregistrés
- Calcule progression (poids moyen)
- Considère notes de santé

### Génération adapte:
- Structure (PPL vs Full Body)
- Sets/reps par phase (progressive)
- Durée (4-12 semaines)
- Exercices (focus utilisateur)
- Jours (disponibilités)

## ✅ Contrôle Utilisateur

Utilisateur contrôle COMPLÈTEMENT:
- ✅ Ses infos (peut modifier n'importe quand)
- ✅ Son programme (peut créer manuel ou générer auto)
- ✅ Son évolution (résultats = adaptation auto)
- ✅ Ses disponibilités (adapte le programme)
- ✅ Ses objectifs (priorités visibles)

## 📁 Nouvelles Routes

| Route | Page | Icône | Description |
|-------|------|-------|-------------|
| `/profile` | ProfileEditPage | User | Modifier infos personnelles |
| `/custom-program` | CustomProgramBuilderPage | Layers | Créer programme manuel |
| `/regenerate` | RegenerateProgramPage | RefreshCw | Générer auto adapté |

## 🎯 Résumé

L'application permet maintenant:
1. **Édition du profil** → Changements prennent effet immédiatement
2. **Création custom** → Contrôle total sur structure/exercices
3. **Génération adaptée** → Programme évolue avec progression
4. **Intelligence** → Recommandations basées sur données réelles
5. **Versioning** → Historique de tous les programmes (v1, v2, v3...)

**Utilisateur = Chef de son entraînement!**
