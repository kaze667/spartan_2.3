import { useEffect, useMemo, useState } from 'react';
import { Target, Trash2, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useConfirm } from '../context/ConfirmContext';
import { ajouterJours } from '../lib/dates';
import { nomExercice } from '../lib/nomExercice';
import { etatObjectif, type Objectif } from '../lib/objectifs';
import type { PerfBilan } from '../lib/bilanSemaine';

// « Tes objectifs » sur l'accueil : une charge visée par exercice et une
// date, avec la date d'arrivée estimée au rythme actuel. Trois au plus,
// pour rester lisible.

const MAX = 3;
const kg = (n: number) => `${String(Math.round(n * 2) / 2).replace('.', ',')} kg`;
const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

export default function ObjectifsCarte({ userId, perfs, aujourdhui }: { userId: string; perfs: PerfBilan[]; aujourdhui: string }) {
  const confirmer = useConfirm();
  const [objectifs, setObjectifs] = useState<Objectif[] | null>(null);
  const [tableAbsente, setTableAbsente] = useState(false);
  const [ajout, setAjout] = useState(false);
  const [exo, setExo] = useState('');
  const [cible, setCible] = useState('');
  const [quand, setQuand] = useState(ajouterJours(aujourdhui, 90));
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    let annule = false;
    supabase.from('user_goals').select('id, exercise_name, target_kg, target_date, created_at').eq('user_id', userId).order('created_at')
      .then(({ data, error }) => {
        if (annule) return;
        if (error) { setTableAbsente(true); setObjectifs([]); return; }
        setObjectifs((data ?? []).map(o => ({ ...o, target_kg: Number(o.target_kg) })));
      });
    return () => { annule = true; };
  }, [userId]);

  // Exercices avec une charge, du plus pratiqué au moins pratiqué.
  const exercices = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of perfs) if ((p.weight_kg ?? 0) > 0) n.set(p.exercise_name, (n.get(p.exercise_name) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e);
  }, [perfs]);

  if (objectifs === null || tableAbsente || exercices.length === 0) return null;

  const enregistrer = async () => {
    const v = Number(cible.replace(',', '.'));
    if (!exo || !(v > 0 && v < 1000)) { setErreur('Choisis un exercice et une charge.'); return; }
    if (quand <= aujourdhui) { setErreur('Choisis une date à venir.'); return; }
    const { data, error } = await supabase.from('user_goals').insert({ user_id: userId, exercise_name: exo, target_kg: v, target_date: quand })
      .select('id, exercise_name, target_kg, target_date, created_at').single();
    if (error || !data) { setErreur('L\'objectif n\'a pas pu être enregistré. Réessaie.'); return; }
    setObjectifs(o => [...(o ?? []), { ...data, target_kg: Number(data.target_kg) }]);
    setAjout(false); setExo(''); setCible(''); setErreur('');
  };

  const supprimer = async (o: Objectif) => {
    if (!(await confirmer({ titre: 'Retirer cet objectif ?', message: `${nomExercice(o.exercise_name)} à ${kg(o.target_kg)}.`, confirmer: 'Retirer' }))) return;
    const { error } = await supabase.from('user_goals').delete().eq('id', o.id);
    if (!error) setObjectifs(l => (l ?? []).filter(x => x.id !== o.id));
  };

  return (
    <section className="hud flex flex-col gap-4" aria-labelledby="t-objectifs">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 id="t-objectifs" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Tes objectifs</h2>
        {objectifs.length < MAX && !ajout && (
          <button onClick={() => { setAjout(true); setExo(exercices[0]); }} className="text-[13px] flex items-center gap-1" style={{ color: '#4de8ff', minHeight: 32 }}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Ajouter
          </button>
        )}
      </div>
      {objectifs.length === 0 && !ajout && (
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          Une charge à atteindre et une date, par exemple 100 kg au squat d'ici mars : l'appli te dira si ton rythme actuel t'y mène.
        </p>
      )}
      {objectifs.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-4">
          {objectifs.map(o => {
            const e = etatObjectif(o, perfs, aujourdhui);
            const texte = {
              atteint: 'Objectif atteint. Bravo, fixe-en un autre.',
              en_avance: `À ce rythme (+${String(e.rythme).replace('.', ',')} kg par semaine), tu y seras vers le ${e.arrivee ? date(e.arrivee) : ''}, en avance.`,
              dans_les_temps: `À ce rythme (+${String(e.rythme).replace('.', ',')} kg par semaine), tu y seras vers le ${e.arrivee ? date(e.arrivee) : ''}, juste dans les temps.`,
              en_retard: `À ce rythme, tu y seras vers le ${e.arrivee ? date(e.arrivee) : ''}. Pour tenir la date, il faudrait +${String(e.rythmeNecessaire).replace('.', ',')} kg par semaine.`,
              pas_de_progression: 'Pas de progression ces 8 dernières semaines : l\'estimation reviendra quand la charge remontera.',
              pas_assez_de_donnees: 'Encore quelques séances sur cet exercice et l\'appli estimera ta date d\'arrivée.',
            }[e.verdict];
            return (
              <li key={o.id} className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="m-0 text-sm font-semibold flex items-center gap-2" style={{ color: '#f0f2fa' }}>
                    <Target className="w-4 h-4 flex-shrink-0" style={{ color: e.atteint ? '#e0c080' : '#4de8ff' }} aria-hidden="true" />
                    {nomExercice(o.exercise_name)} : {kg(o.target_kg)} d'ici le {date(o.target_date)}
                  </p>
                  <button onClick={() => supprimer(o)} className="hud-icon-btn flex-shrink-0" style={{ width: 36, height: 36 }} aria-label={`Retirer l'objectif ${nomExercice(o.exercise_name)}`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: '#1c2233' }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(e.avancement * 100)} aria-label="Avancement">
                  <div style={{ width: `${Math.round(e.avancement * 100)}%`, height: '100%', borderRadius: 3, background: e.atteint ? '#e0c080' : '#4de8ff' }} />
                </div>
                <p className="m-0 text-xs" style={{ color: e.verdict === 'en_retard' ? '#e0a060' : '#a4a7c2' }}>
                  {e.actuel !== null && !e.atteint && `Max estimé actuel : ${kg(e.actuel)}. `}{texte}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {ajout && (
        <div className="flex flex-col gap-3 p-3 rounded" style={{ border: '1px solid #1f2535', background: '#0c0e15' }}>
          <label className="flex flex-col gap-1 text-xs" style={{ color: '#a4a7c2' }}>
            Exercice
            <select value={exo} onChange={e => setExo(e.target.value)} className="select">
              {exercices.map(e => <option key={e} value={e}>{nomExercice(e)}</option>)}
            </select>
          </label>
          <div className="flex gap-3 flex-wrap">
            <label className="flex flex-col gap-1 text-xs flex-1" style={{ color: '#a4a7c2', minWidth: 120 }}>
              Charge visée (kg, sur une répétition)
              <input inputMode="decimal" value={cible} onChange={e => setCible(e.target.value)} className="input" placeholder="100" />
            </label>
            <label className="flex flex-col gap-1 text-xs flex-1" style={{ color: '#a4a7c2', minWidth: 140 }}>
              D'ici le
              <input type="date" value={quand} min={ajouterJours(aujourdhui, 1)} onChange={e => setQuand(e.target.value)} className="input" />
            </label>
          </div>
          {erreur && <p role="alert" className="m-0 text-xs" style={{ color: '#e0a060' }}>{erreur}</p>}
          <div className="flex gap-2">
            <button onClick={enregistrer} className="hud-btn-bronze" style={{ padding: '10px 16px', fontSize: 14 }}>Enregistrer</button>
            <button onClick={() => { setAjout(false); setErreur(''); }} className="hud-btn-ghost" style={{ padding: '10px 16px', fontSize: 14 }}>Annuler</button>
          </div>
        </div>
      )}
    </section>
  );
}
