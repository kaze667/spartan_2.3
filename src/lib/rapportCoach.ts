import { ajouterJours } from './dates';
import { calculerBilan, meilleurDeLaSeance, type PerfBilan } from './bilanSemaine';
import { getVolumeTargets, ciblesAvecPointsFaibles, VOLUME_MUSCLES, type Archetype, type Level } from './programCoaching';
import type { VolumeMuscle } from './exerciseMeta';
import type { NuitSommeil } from './sommeil';
import { MATERIEL_PLAFONNABLE, type Plafond } from './plafonds';
import { nomExercice } from './nomExercice';

// Bilan des 4 dernières semaines à montrer à un coach ou à un kiné : séances
// et charges, sommeil et récupération, plafonds et gênes, volume par muscle.
// Fonction pure : la page Export va chercher les données, le PDF les met en
// page.

export interface JourSante { day: string; resting_hr?: number | null; hrv_ms?: number | null; steps?: number | null }

export interface EntreesRapport {
  aujourdhui: string;
  perfs: PerfBilan[];
  nuits: NuitSommeil[];
  sante: JourSante[];
  plafonds: Plafond[];
  exclus: { exercise_name: string; reason: string | null }[];
  notesSante: string | null;
  besoinSommeil: number;
  niveau: Level;
  archetype: Archetype;
  pointsFaibles: VolumeMuscle[];
  pesees: { logged_at: string; weight_kg: number }[];
}

export interface LigneExercice {
  exercice: string;
  seances: number;
  premiere: { date: string; kg: number | null; reps: number | null } | null;
  derniere: { date: string; kg: number | null; reps: number | null } | null;
  /** Écart du max estimé sur une répétition entre la première et la dernière séance, en %. */
  evolution: number | null;
  durs: number;
  seriesTotal: number;
}

export interface SemaineVolume { debut: string; series: Partial<Record<VolumeMuscle, number>> }

export interface RapportCoach {
  debut: string;
  fin: string;
  seances: number;
  seancesAllegees: number;
  joursEntraines: string[];
  exercices: LigneExercice[];
  sommeil: {
    nuits: number;
    moyenne: number | null;
    besoin: number;
    nuitsCourtes: number;
    energieBasse: number;
    courbaturesFortes: number;
    fcRepos: number | null;
    vfc: number | null;
    pas: number | null;
  };
  plafonds: Plafond[];
  genes: string[];
  semaines: SemaineVolume[];
  volume: { muscle: VolumeMuscle; moyenne: number; bas: number; haut: number; etat: 'sous' | 'dans' | 'au-dessus' }[];
  poids: { debut: number; fin: number } | null;
}

const moyenne = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const arrondi = (n: number | null, d = 1) => (n === null ? null : Math.round(n * 10 ** d) / 10 ** d);

function meilleureSerie(p: PerfBilan): { kg: number | null; reps: number | null } {
  const series = (p.sets_data?.series ?? []).filter(s => s.kg);
  if (series.length) {
    const top = series.reduce((a, b) => ((b.kg ?? 0) > (a.kg ?? 0) || ((b.kg ?? 0) === (a.kg ?? 0) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a));
    return { kg: top.kg ?? null, reps: top.reps ?? null };
  }
  const m = p.sets_reps?.match(/[×x]\s*(\d+)/);
  return { kg: p.weight_kg, reps: m ? Number(m[1]) : null };
}

export function construireRapport(e: EntreesRapport): RapportCoach {
  const fin = e.aujourdhui;
  const debut = ajouterJours(fin, -27);
  const dedans = <T extends { training_date: string }>(l: T[]) => l.filter(p => p.training_date >= debut && p.training_date <= fin);
  const perfs = dedans(e.perfs).sort((a, b) => a.training_date.localeCompare(b.training_date));

  const jours = [...new Set(perfs.map(p => p.training_date))];
  const allegees = new Set(perfs.filter(p => p.sets_data?.allegee).map(p => p.training_date));

  const parExo = new Map<string, PerfBilan[]>();
  for (const p of perfs) parExo.set(p.exercise_name, [...(parExo.get(p.exercise_name) ?? []), p]);
  const exercices: LigneExercice[] = [...parExo.entries()].map(([exercice, l]) => {
    const premier = l[0], dernier = l[l.length - 1];
    const m1 = meilleurDeLaSeance(premier), m2 = meilleurDeLaSeance(dernier);
    const series = l.flatMap(p => p.sets_data?.series ?? []);
    return {
      exercice,
      seances: l.length,
      premiere: { date: premier.training_date, ...meilleureSerie(premier) },
      derniere: l.length > 1 ? { date: dernier.training_date, ...meilleureSerie(dernier) } : null,
      evolution: l.length > 1 && m1 > 0 && m2 > 0 ? Math.round(((m2 - m1) / m1) * 1000) / 10 : null,
      durs: series.filter(s => s.ressenti === 'dur').length,
      seriesTotal: series.length || l.reduce((n, p) => n + (p.target_sets ?? 0), 0),
    };
  }).sort((a, b) => b.seances - a.seances || a.exercice.localeCompare(b.exercice));

  const nuits = e.nuits.filter(n => n.log_date >= debut && n.log_date <= fin && n.hours > 0);
  const sante = e.sante.filter(s => s.day >= debut && s.day <= fin);
  const valeurs = (k: keyof JourSante) => sante.map(s => s[k]).filter((v): v is number => typeof v === 'number' && v > 0);

  // Gênes : ce que l'utilisateur a écrit dans son profil, les plafonds posés
  // pour une gêne, les exercices écartés avec leur raison, les matins à
  // fortes courbatures.
  const genes: string[] = [];
  if (e.notesSante?.trim()) genes.push(`Noté dans le profil : ${e.notesSante.trim()}`);
  for (const p of e.plafonds.filter(p => p.reason === 'douleur')) {
    genes.push(`Charge plafonnée à ${String(p.max_kg).replace('.', ',')} kg pour une gêne (${p.scope === 'materiel' ? `tout le matériel : ${MATERIEL_PLAFONNABLE[p.key] ?? p.key}` : nomExercice(p.key)}).`);
  }
  for (const x of e.exclus) genes.push(`Exercice écarté : ${nomExercice(x.exercise_name)}${x.reason ? ` (${x.reason})` : ''}.`);

  // Volume : séries par muscle pour chacune des 4 semaines, puis moyenne
  // hebdomadaire comparée aux fourchettes du niveau et de l'objectif.
  const semaines: SemaineVolume[] = [0, 1, 2, 3].map(i => {
    const d = ajouterJours(debut, i * 7);
    return { debut: d, series: calculerBilan(perfs, 0, ajouterJours(d, 6), d).series };
  });
  const cibles = ciblesAvecPointsFaibles(getVolumeTargets(e.niveau, e.archetype), e.pointsFaibles);
  const volume = VOLUME_MUSCLES.filter(m => cibles[m]).map(m => {
    const [bas, haut] = cibles[m]!;
    const moy = Math.round((semaines.reduce((n, s) => n + (s.series[m] ?? 0), 0) / 4) * 2) / 2;
    return { muscle: m, moyenne: moy, bas, haut, etat: (moy < bas ? 'sous' : moy > haut ? 'au-dessus' : 'dans') as 'sous' | 'dans' | 'au-dessus' };
  });

  const pesees = e.pesees.filter(p => p.logged_at.slice(0, 10) >= debut && p.logged_at.slice(0, 10) <= fin)
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at));

  return {
    debut, fin,
    seances: jours.length,
    seancesAllegees: allegees.size,
    joursEntraines: jours,
    exercices,
    sommeil: {
      nuits: nuits.length,
      moyenne: arrondi(moyenne(nuits.map(n => n.hours))),
      besoin: e.besoinSommeil,
      nuitsCourtes: nuits.filter(n => n.hours < 6).length,
      energieBasse: nuits.filter(n => n.energy === 2).length,
      courbaturesFortes: nuits.filter(n => n.soreness === 2).length,
      fcRepos: arrondi(moyenne(valeurs('resting_hr')), 0),
      vfc: arrondi(moyenne(valeurs('hrv_ms')), 0),
      pas: arrondi(moyenne(valeurs('steps')), 0),
    },
    plafonds: e.plafonds,
    genes,
    semaines,
    volume,
    poids: pesees.length >= 2 ? { debut: pesees[0].weight_kg, fin: pesees[pesees.length - 1].weight_kg } : null,
  };
}
