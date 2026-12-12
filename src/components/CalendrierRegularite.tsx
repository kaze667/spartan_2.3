import { Fragment, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { ajouterJours, dateLocale } from '../lib/dates';
import { grilleRegularite, statsRegularite } from '../lib/regularite';

// Calendrier de régularité (page Progrès) : 16 semaines, une case par jour,
// les jours d'entraînement en couleur.

const SEMAINES = 16;
const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export default function CalendrierRegularite() {
  const { user } = useAuth();
  const [dates, setDates] = useState<string[] | null>(null);
  const aujourdhui = dateLocale();
  useEffect(() => {
    if (!user) return;
    let annule = false;
    supabase.from('exercise_performances').select('training_date').eq('user_id', user.id).gte('training_date', ajouterJours(aujourdhui, -7 * SEMAINES - 7))
      .then(({ data }) => { if (!annule) setDates((data ?? []).map((r: { training_date: string }) => r.training_date)); });
    return () => { annule = true; };
  }, [user, aujourdhui]);
  const grille = useMemo(() => grilleRegularite(dates ?? [], aujourdhui, SEMAINES), [dates, aujourdhui]);
  const stats = statsRegularite(grille);
  if (dates === null) return null;
  const mois = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'short' });
  return (
    <section className="card space-y-3" aria-labelledby="t-regularite">
      <div className="flex items-baseline justify-between flex-wrap gap-2">
        <h2 id="t-regularite" className="text-base font-bold m-0" style={{ color: '#d8daf0' }}>Ta régularité</h2>
        <p className="m-0 text-xs" style={{ color: '#8083a9' }}>16 dernières semaines</p>
      </div>
      <p className="m-0 text-sm" style={{ color: '#a0a2b8' }}>
        {stats.jours} jour{stats.jours > 1 ? 's' : ''} d'entraînement, {stats.semainesActives} semaine{stats.semainesActives > 1 ? 's' : ''} actives sur {SEMAINES}.
        {stats.suiteEnCours > 1 && ` ${stats.suiteEnCours} semaines d'affilée en ce moment.`}
        {stats.meilleureSuite > 1 && stats.meilleureSuite > stats.suiteEnCours && ` Ta meilleure suite : ${stats.meilleureSuite} semaines.`}
      </p>
      {/* Grille souple : 16 colonnes qui se partagent la largeur, cases carrées. */}
      <div className="grid gap-[3px] items-center" style={{ gridTemplateColumns: `14px repeat(${SEMAINES}, minmax(0, 1fr))`, maxWidth: 520 }}
        role="img" aria-label={`Calendrier : ${stats.jours} jours d'entraînement sur les ${SEMAINES} dernières semaines`}>
        <span />
        {grille.map((sem, s) => (
          <span key={`m${s}`} className="text-[10px] whitespace-nowrap overflow-visible" style={{ color: '#6e7196', height: 14 }}>
            {s === 0 || mois(sem[0].date) !== mois(grille[s - 1][0].date) ? mois(sem[0].date) : ''}
          </span>
        ))}
        {JOURS.map((j, d) => (
          <Fragment key={`l${d}`}>
            <span className="text-[10px]" style={{ color: '#6e7196' }} aria-hidden="true">{d % 2 === 0 ? j : ''}</span>
            {grille.map(sem => {
              const c = sem[d];
              return (
                <span key={c.date} title={new Date(c.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (c.fait ? ' : entraînement' : '')}
                  style={{
                    aspectRatio: '1', borderRadius: 3,
                    background: c.futur ? 'transparent' : c.fait ? '#4de8ff' : '#1c2233',
                    border: c.date === aujourdhui ? '1px solid #e0c080' : c.futur ? '1px dashed #1f2535' : 'none',
                  }} />
              );
            })}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
