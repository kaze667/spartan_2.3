import { hasRequiredEquipment } from './equipment';
import { getExerciseSwapOptions, remplacerExercice, repsNaturelles, type Exercice } from './programTemplates';

// Version « hôtel » d'une séance : chaque exercice qui demande du matériel
// est remplacé par un équivalent au poids du corps (même mouvement si
// possible, sinon même muscle), avec des répétitions adaptées à un exercice
// sans charge. Un exercice sans équivalent est retiré.

const SANS_MATERIEL = ['poids_corps'];

export interface SeanceSansMateriel {
  exercises: Exercice[];
  remplaces: { avant: string; apres: string }[];
  retires: string[];
}

export function versionSansMateriel(exercises: Exercice[]): SeanceSansMateriel {
  const pris = new Set(exercises.filter(e => hasRequiredEquipment(e.name, SANS_MATERIEL)).map(e => e.name));
  const remplaces: SeanceSansMateriel['remplaces'] = [];
  const retires: string[] = [];
  const result: Exercice[] = [];
  for (const ex of exercises) {
    if (hasRequiredEquipment(ex.name, SANS_MATERIEL)) { result.push({ ...ex }); continue; }
    const options = getExerciseSwapOptions(ex.name, SANS_MATERIEL, 6);
    const choix = options.find(n => !pris.has(n));
    if (!choix) {
      // Seul équivalent déjà dans la séance : une série de plus sur celui-ci
      // (5 au plus) plutôt que de perdre le travail.
      const deja = result.find(e => options.includes(e.name));
      if (deja && deja.sets < 5) { deja.sets += 1; remplaces.push({ avant: ex.name, apres: deja.name }); }
      else retires.push(ex.name);
      continue;
    }
    pris.add(choix);
    const nouveau = remplacerExercice(ex, choix);
    const reps = repsNaturelles(choix);
    result.push(reps && /\d/.test(ex.reps) && !/min|s\b/.test(ex.reps) ? { ...nouveau, reps } : { ...nouveau });
    remplaces.push({ avant: ex.name, apres: choix });
  }
  return { exercises: result, remplaces, retires };
}
