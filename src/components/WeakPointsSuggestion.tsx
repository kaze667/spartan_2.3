import { useEffect, useState } from 'react';
import { Ruler } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { suggererPointsFaibles, LIBELLES_TOURS, type Mensurations, type ResultatSuggestion } from '../lib/suggestionsMensurations';

interface Props {
  userId: string;
  /** Points faibles actuellement choisis (pour griser le bouton s'ils sont identiques). */
  actuels: string[];
  onAppliquer: (liste: string[]) => void;
  /** Genre et taille déjà connus de la page ; sinon lus dans le profil. */
  genre?: string | null;
  tailleCm?: number | null;
  libelleBouton?: string;
}

interface DerniereMesure extends Mensurations { measured_at: string }

/** Suggestion de points faibles tirée de la dernière mensuration. */
export default function WeakPointsSuggestion({ userId, actuels, onAppliquer, genre, tailleCm, libelleBouton = 'Utiliser cette suggestion' }: Props) {
  const [mesure, setMesure] = useState<DerniereMesure | null | undefined>(undefined);
  const [profil, setProfil] = useState<{ gender: string | null; height_cm: number | null } | null>(null);
  const genreConnu = genre !== undefined;

  useEffect(() => {
    let annule = false;
    (async () => {
      const [{ data: m }, prof] = await Promise.all([
        supabase.from('body_measurements').select('measured_at, chest_cm, biceps_cm, thighs_cm, calves_cm, waist_cm')
          .eq('user_id', userId).order('measured_at', { ascending: false }).limit(1).maybeSingle(),
        genreConnu ? Promise.resolve({ data: null }) : supabase.from('profiles').select('gender, height_cm').eq('id', userId).maybeSingle(),
      ]);
      if (annule) return;
      setMesure((m as DerniereMesure | null) ?? null);
      if (prof.data) setProfil(prof.data as { gender: string | null; height_cm: number | null });
    })().catch(() => { if (!annule) setMesure(null); });
    return () => { annule = true; };
  }, [userId, genreConnu]);

  if (mesure === undefined) return null;

  const g = genreConnu ? genre : profil?.gender;
  const t = tailleCm !== undefined ? tailleCm : profil?.height_cm;
  const res: ResultatSuggestion | null = mesure ? suggererPointsFaibles(mesure, g, t) : null;
  const date = mesure ? new Date(mesure.measured_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '';

  let texte: string;
  let liste: string[] = [];
  if (!res || (!res.ok && res.raison === 'mesures')) {
    texte = 'Renseigne au moins trois tours parmi poitrine, bras (contracté), cuisse et mollet dans Mesures : l\'appli pourra alors te suggérer tes points faibles.';
  } else if (!res.ok) {
    texte = 'Indique homme ou femme dans ton profil pour comparer tes mensurations à la bonne référence.';
  } else if (res.pointsFaibles.length === 0) {
    texte = `D'après tes mesures du ${date}, aucun tour ne ressort nettement en retard sur les autres.`;
  } else {
    liste = res.pointsFaibles;
    const ecarts = res.enRetard.map(e => `${LIBELLES_TOURS[e.tour]} ${Math.round((1 - e.relatif) * 100)} %`).join(', ');
    texte = `D'après tes mesures du ${date}, en retard sur ton gabarit : ${ecarts}. Suggestion : ${liste.join(', ').toLowerCase()}.`;
  }
  const identique = liste.length > 0 && liste.length === actuels.length && liste.every(x => actuels.includes(x));

  return (
    <div className="rounded-lg p-3 text-xs space-y-2" style={{ background: 'rgba(200,160,96,0.05)', border: '1px solid rgba(200,160,96,0.18)', color: '#a8abc8' }}>
      <p className="flex items-start gap-1.5 m-0">
        <Ruler className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: '#c8a060' }} />
        <span>{texte}</span>
      </p>
      {res?.ok && res.prudenceGras && liste.length > 0 && (
        <p className="m-0" style={{ color: '#8083a9' }}>
          Un tour mesure le muscle et le gras ensemble. Avec ton tour de taille, la lecture est moins sûre : vérifie que la suggestion colle à ce que tu vois.
        </p>
      )}
      {liste.length > 0 && (
        <button type="button" disabled={identique} onClick={() => onAppliquer(liste)} className="btn-secondary text-xs px-3 py-1.5" style={identique ? { opacity: 0.5, cursor: 'default' } : undefined}>
          {identique ? 'Suggestion déjà appliquée' : libelleBouton}
        </button>
      )}
    </div>
  );
}
