import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { ajouterJours } from '../lib/dates';
import { exercicesQuiBloquent, volumeParMuscle, type Stagnation, type VolumeMuscleEtat } from '../lib/analyseEntrainement';
import { rapportCharge, LIBELLE_CHARGE, type RapportCharge } from '../lib/charge';
import { classifyObjective, getExerciseReplacementOptions, type Semaine } from '../lib/programTemplates';
import { normaliserPointsFaibles, type Archetype, type Level } from '../lib/programCoaching';
import { remplacerDansProgrammeActif } from '../lib/actionsProgramme';
import { plafondPour, type Plafond } from '../lib/plafonds';
import { nomExercice } from '../lib/nomExercice';
import type { PerfBilan } from '../lib/bilanSemaine';

// « À surveiller » sur l'accueil : charge en forte hausse, muscles sous leur
// fourchette de volume sur 7 jours, exercices du programme qui bloquent.
// La carte ne s'affiche que s'il y a quelque chose à dire.

const NIVEAUX: Record<string, Level> = { debutant: 'debutant', intermediaire: 'intermediaire', avance: 'avance', expert: 'avance' };
const virgule = (n: number) => String(n).replace('.', ',');

export default function SurveillanceCarte({ userId, aujourdhui }: { userId: string; aujourdhui: string }) {
  const { showToast } = useToast();
  const [charge, setCharge] = useState<RapportCharge | null>(null);
  const [sous, setSous] = useState<VolumeMuscleEtat[]>([]);
  const [bloques, setBloques] = useState<(Stagnation & { variante: string | null })[]>([]);
  const [enCours, setEnCours] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      const [{ data: perfs }, { data: profil }, { data: prog }, { data: caps }] = await Promise.all([
        supabase.from('exercise_performances').select('exercise_name, training_date, weight_kg, sets_reps, target_sets, sets_data').eq('user_id', userId).gte('training_date', ajouterJours(aujourdhui, -70)),
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('training_programs').select('program_data').eq('user_id', userId).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('load_caps').select('scope, key, max_kg, reason').eq('user_id', userId),
      ]);
      const plafonds = (caps ?? []) as Plafond[];
      if (annule) return;
      const liste = (perfs ?? []) as PerfBilan[];
      const p = (profil ?? {}) as { sport_level?: string; physical_goal?: string; weak_points?: string[] | null };
      const niveau = NIVEAUX[p.sport_level ?? ''] ?? 'intermediaire';
      const archetype = (p.physical_goal ? classifyObjective(p.physical_goal) : 'hypertrophie') as Archetype;
      setCharge(rapportCharge(liste, aujourdhui));
      // Volume jugé seulement après au moins 2 séances dans les 7 jours : en
      // début de semaine, tout serait « sous la fourchette ».
      const seances7 = new Set(liste.filter(x => x.training_date >= ajouterJours(aujourdhui, -6)).map(x => x.training_date)).size;
      setSous(seances7 >= 2 ? volumeParMuscle(liste, aujourdhui, niveau, archetype, normaliserPointsFaibles(p.weak_points)).filter(v => v.etat === 'sous') : []);
      const dansProgramme = new Set(((prog?.program_data as { weeks?: Semaine[] } | null)?.weeks ?? []).flatMap(w => w.sessions.flatMap(s => s.exercises.map(e => e.name))));
      setBloques(exercicesQuiBloquent(liste, aujourdhui)
        // Un exercice plafonné ne monte plus en charge par choix : pas un blocage.
        .filter(b => dansProgramme.has(b.exercice) && !plafondPour(b.exercice, plafonds))
        .slice(0, 3)
        .map(b => ({ ...b, variante: getExerciseReplacementOptions(b.exercice)[0] ?? null })));
    })();
    return () => { annule = true; };
  }, [userId, aujourdhui]);

  const remplacer = async (ancien: string, nouveau: string) => {
    setEnCours(ancien);
    const ok = await remplacerDansProgrammeActif(userId, ancien, nouveau);
    setEnCours(null);
    if (!ok) { showToast("Le programme n'a pas pu être modifié. Réessaie dans un instant.", 'error'); return; }
    setBloques(b => b.filter(x => x.exercice !== ancien));
    showToast(`${nomExercice(ancien)} remplacé par ${nomExercice(nouveau)} dans tout le programme.`, 'success');
  };

  const chargeAlerte = charge?.zone === 'hausse' || charge?.zone === 'brutale';
  if (!chargeAlerte && sous.length === 0 && bloques.length === 0) return null;

  return (
    <section className="hud flex flex-col gap-4" aria-labelledby="t-surveiller">
      <h2 id="t-surveiller" className="font-display m-0 flex items-center gap-2" style={{ fontSize: 22, color: '#f0f2fa' }}>
        <Activity className="w-5 h-5" style={{ color: '#e0c080' }} aria-hidden="true" /> À surveiller
      </h2>

      {chargeAlerte && charge?.rapport != null && (
        <p className="m-0 text-sm" style={{ color: charge.zone === 'brutale' ? '#e0a060' : '#e0c080' }}>
          Charge des 7 derniers jours : {virgule(charge.rapport)} fois ta moyenne. {LIBELLE_CHARGE[charge.zone!]}.
        </p>
      )}

      {sous.length > 0 && (
        <div>
          <p className="hud-lbl mb-1.5">Muscles sous leur fourchette sur 7 jours</p>
          <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
            {sous.map(v => `${v.muscle.toLowerCase()} ${virgule(v.fait)} séries sur ${v.bas} à ${v.haut}`).join(', ')}.
          </p>
          <p className="m-0 mt-1 text-xs" style={{ color: '#8d90ad' }}>Sous le bas de la fourchette, le muscle progresse peu. Vérifie que tu fais bien toutes les séries prévues.</p>
        </div>
      )}

      {bloques.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <p className="hud-lbl m-0">Exercices qui bloquent</p>
          {bloques.map(b => (
            <div key={b.exercice} className="flex items-center justify-between gap-3 flex-wrap">
              <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
                {nomExercice(b.exercice)} : {b.seancesSansRecord} séances sans dépasser {virgule(b.record)} kg de max estimé.
                {b.variante ? ` Une variante relance souvent la progression, ou baisse de 10 % une séance avant de remonter.` : ' Baisse la charge de 10 % une séance, puis remonte.'}
              </p>
              {b.variante && (
                <button onClick={() => void remplacer(b.exercice, b.variante!)} disabled={enCours === b.exercice}
                  className="hud-btn-ghost" style={{ padding: '10px 12px', fontSize: 13, minHeight: 44, opacity: enCours === b.exercice ? 0.6 : 1 }}>
                  Passer à {nomExercice(b.variante)}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
