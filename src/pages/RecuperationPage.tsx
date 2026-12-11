import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dateLocale, ajouterJours } from '../lib/dates';
import { chargerRecuperation, calculerRecuperation, type DonneesRecuperation } from '../lib/recuperationDonnees';
import { COULEUR_ZONE, LIBELLE_ZONE } from '../lib/recuperation';
import { LIBELLE_CHARGE } from '../lib/charge';
import { decalageWeekend, duree, heures, moyenneSommeil, regulariteCoucher } from '../lib/sommeil';
import { lienSommeilPerfs } from '../lib/sommeilPerfs';

// Page Récupération : le détail du score du jour, le besoin de sommeil,
// les nuits des 4 dernières semaines, la régularité, la charge
// d'entraînement et le lien entre tes nuits et tes charges.

const ENERGIE = ['en forme', 'moyenne', 'à plat'];
const COURBATURES = ['aucune', 'un peu', 'fortes'];
const virgule = (n: number) => String(n).replace('.', ',');

// Frise des nuits : de 20 h à 12 h le lendemain (16 heures).
const DEBUT_FRISE = 20 * 60;
const LARGEUR_FRISE = 16 * 60;
const positionFrise = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const min = h * 60 + m;
  return ((min - DEBUT_FRISE + 1440) % 1440) / LARGEUR_FRISE * 100;
};

export default function RecuperationPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const aujourdhui = dateLocale();
  const [d, setD] = useState<DonneesRecuperation | null>(null);
  const [besoin, setBesoin] = useState<number | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!user) return;
    let annule = false;
    chargerRecuperation(user.id, aujourdhui, 120, 120).then(r => { if (!annule) { setD(r); setBesoin(r.besoin); } });
    return () => { annule = true; };
  }, [user, aujourdhui]);

  const calc = useMemo(() => d && besoin ? calculerRecuperation(d.nuits, d.perfs, besoin, aujourdhui, d.sante) : null, [d, besoin, aujourdhui]);
  const lien = useMemo(() => d && besoin ? lienSommeilPerfs(d.nuits, d.perfs, besoin) : null, [d, besoin]);

  if (!d || !calc || besoin === null) {
    return <div className="hud" aria-busy="true"><p className="m-0 text-sm" style={{ color: '#8d90ad' }}>Chargement de ta récupération</p></div>;
  }

  const enregistrerBesoin = async () => {
    if (!user) return;
    setEnvoi(true);
    const { error } = await supabase.from('profiles').update({ sleep_target_hours: besoin }).eq('id', user.id);
    setEnvoi(false);
    if (error) { showToast("Le besoin n'a pas été enregistré. La base doit d'abord être mise à jour (migration du suivi du sommeil).", 'error'); return; }
    setD({ ...d, besoin });
    showToast(`Besoin de sommeil réglé à ${heures(besoin)}.`, 'success');
  };

  const { score, nuitDuJour, dette, charge, signaux } = calc;
  const reg = regulariteCoucher(d.nuits, aujourdhui);
  const we = decalageWeekend(d.nuits, aujourdhui);
  const moy7 = moyenneSommeil(d.nuits, aujourdhui, 7);
  const moy28 = moyenneSommeil(d.nuits, aujourdhui, 28);
  const frise = Array.from({ length: 28 }, (_, i) => {
    const date = ajouterJours(aujourdhui, i - 27);
    return { date, nuit: d.nuits.find(n => n.log_date === date) ?? null };
  });

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="font-display m-0" style={{ fontSize: 34, color: '#f0f2fa' }}>Récupération</h1>
        <p className="m-0 mt-1 text-sm" style={{ color: '#a4a7c2' }}>Ton sommeil, ta forme du matin et ta charge d'entraînement règlent chaque séance.</p>
      </header>

      <section className="hud flex flex-col gap-3" aria-labelledby="t-score">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <h2 id="t-score" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Aujourd'hui</h2>
          {score && <p className="hud-num m-0" style={{ fontSize: 40, lineHeight: 1, color: COULEUR_ZONE[score.zone] }}>{score.score}<span style={{ fontSize: 16, color: '#8d90ad' }}>/100</span></p>}
        </div>
        {score ? (
          <>
            <p className="m-0 text-sm font-semibold" style={{ color: COULEUR_ZONE[score.zone] }}>{LIBELLE_ZONE[score.zone]}</p>
            <dl className="m-0 grid gap-x-6 gap-y-2 text-sm" style={{ gridTemplateColumns: 'max-content 1fr', color: '#c0c2d8' }}>
              {nuitDuJour && nuitDuJour.hours > 0 && <><dt style={{ color: '#8d90ad' }}>Nuit</dt><dd className="m-0">{duree(Math.round(nuitDuJour.hours * 60))} pour un besoin de {heures(besoin)}{nuitDuJour.quality === 1 ? ', mauvaise qualité' : ''}</dd></>}
              {dette.nuits >= 3 && <><dt style={{ color: '#8d90ad' }}>Dette sur 7 jours</dt><dd className="m-0">{dette.heures > 0 ? duree(Math.round(dette.heures * 60)) : 'aucune'}</dd></>}
              {nuitDuJour?.energy != null && <><dt style={{ color: '#8d90ad' }}>Énergie</dt><dd className="m-0">{ENERGIE[nuitDuJour.energy]}</dd></>}
              {nuitDuJour?.soreness != null && <><dt style={{ color: '#8d90ad' }}>Courbatures</dt><dd className="m-0">{COURBATURES[nuitDuJour.soreness]}</dd></>}
              {signaux.vfc != null && <><dt style={{ color: '#8d90ad' }}>Variabilité cardiaque</dt><dd className="m-0">{virgule(signaux.vfc)} ms{signaux.baseVfc ? `, pour ${signaux.baseVfc} ms en moyenne sur 7 jours` : ''}</dd></>}
              {signaux.fcRepos != null && <><dt style={{ color: '#8d90ad' }}>FC au repos</dt><dd className="m-0">{virgule(signaux.fcRepos)} bpm{signaux.baseFc ? `, pour ${virgule(signaux.baseFc)} bpm en moyenne sur 7 jours` : ''}</dd></>}
              {charge.rapport !== null && <><dt style={{ color: '#8d90ad' }}>Charge</dt><dd className="m-0">rapport {virgule(charge.rapport)}, {LIBELLE_CHARGE[charge.zone!].toLowerCase()}</dd></>}
            </dl>
            <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>
              70 et plus : séance normale. De 45 à 69 : pas de hausse de charge ce jour-là. Moins de 45 : la séance passe en version allégée par défaut.
            </p>
          </>
        ) : (
          <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>Remplis le bilan du matin sur l'accueil pour avoir ton score du jour.</p>
        )}
      </section>

      <section className="hud flex flex-col gap-3" aria-labelledby="t-besoin">
        <h2 id="t-besoin" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Ton besoin de sommeil</h2>
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          La plupart des adultes ont besoin de 7 à 9 heures. Pour trouver le tien, regarde combien tu dors en vacances au bout de quelques jours, sans réveil.
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <button onClick={() => setBesoin(b => Math.max(6, (b ?? 8) - 0.5))} className="hud-btn-ghost" style={{ width: 44, height: 44, padding: 0 }} aria-label="Une demi-heure de moins"><Minus className="w-4 h-4" /></button>
          <output className="hud-num" style={{ fontSize: 28, minWidth: 80, textAlign: 'center', color: '#f0f2fa' }} aria-live="polite">{heures(besoin)}</output>
          <button onClick={() => setBesoin(b => Math.min(10, (b ?? 8) + 0.5))} className="hud-btn-ghost" style={{ width: 44, height: 44, padding: 0 }} aria-label="Une demi-heure de plus"><Plus className="w-4 h-4" /></button>
          <button onClick={enregistrerBesoin} disabled={envoi || besoin === d.besoin} className="hud-btn-bronze" style={{ padding: '12px 18px', fontSize: 14, opacity: envoi || besoin === d.besoin ? 0.5 : 1 }}>
            {besoin === d.besoin ? 'Enregistré' : 'Enregistrer'}
          </button>
        </div>
      </section>

      <section className="hud flex flex-col gap-3" aria-labelledby="t-nuits">
        <h2 id="t-nuits" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Tes nuits sur 4 semaines</h2>
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          {moy7 !== null ? `${heures(moy7)} en moyenne cette semaine` : 'Aucune nuit notée cette semaine'}
          {moy28 !== null ? `, ${heures(moy28)} sur 4 semaines.` : '.'}
          {reg && ` Couché vers ${Number(reg.moyenne.slice(0, 2))} h ${reg.moyenne.slice(3)}, à ${reg.ecartMinutes} min près en moyenne${reg.ecartMinutes <= 30 ? ' : horaires réguliers.' : reg.ecartMinutes <= 60 ? ' : assez réguliers.' : '. Des couchers plus réguliers aident à mieux dormir à durée égale.'}`}
          {we !== null && Math.abs(we) >= 45 && ` Le week-end, ta nuit est décalée de ${duree(Math.abs(we))} ${we > 0 ? 'plus tard' : 'plus tôt'}, ce qui dérègle un peu le lundi.`}
        </p>
        <div role="img" aria-label="Frise des nuits des 28 derniers jours, de 20 heures à midi">
          <div className="flex justify-between text-[11px] mb-1" style={{ color: '#8d90ad', paddingLeft: 44 }}>
            <span>20 h</span><span>minuit</span><span>4 h</span><span>8 h</span><span>midi</span>
          </div>
          <div className="flex flex-col gap-1">
            {frise.map(({ date, nuit }) => {
              const lbl = new Date(date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
              let bande = null;
              if (nuit?.bedtime && nuit.wake_time) {
                const g = positionFrise(nuit.bedtime), dr = positionFrise(nuit.wake_time);
                const largeur = Math.max(1, (dr >= g ? dr - g : 100 - g));
                bande = <div className="absolute rounded-sm" style={{ left: `${g}%`, width: `${largeur}%`, top: 2, bottom: 2, background: nuit.hours < besoin - 1 ? '#e0a060' : '#8da2ff' }} />;
              } else if (nuit) {
                bande = <div className="absolute rounded-sm" style={{ left: '20%', width: `${nuit.hours / 16 * 100}%`, top: 2, bottom: 2, background: '#3a4258' }} />;
              }
              return (
                <div key={date} className="flex items-center gap-2" style={{ height: 14 }}>
                  <span className="text-[10px] flex-shrink-0" style={{ width: 38, color: date === aujourdhui ? '#f0f2fa' : '#8d90ad' }}>{lbl}</span>
                  <div className="relative flex-1 h-full rounded-sm" style={{ background: '#0c0e15' }}>{bande}</div>
                </div>
              );
            })}
          </div>
          <p className="m-0 mt-2 text-[11px]" style={{ color: '#8d90ad' }}>En orange, les nuits de plus d'une heure sous ton besoin. En gris, les nuits notées sans heures.</p>
        </div>
      </section>

      <section className="hud flex flex-col gap-2" aria-labelledby="t-charge">
        <h2 id="t-charge" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Charge d'entraînement</h2>
        <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
          {virgule(charge.aigue)} séries pondérées ces 7 derniers jours, pour {virgule(charge.chronique)} par semaine en moyenne sur 4 semaines.
        </p>
        <p className="m-0 text-sm" style={{ color: charge.zone === 'brutale' ? '#e0a060' : charge.zone === 'hausse' ? '#e0c080' : '#a4a7c2' }}>
          {charge.rapport !== null ? `Rapport ${virgule(charge.rapport)} : ${LIBELLE_CHARGE[charge.zone!].charAt(0).toLowerCase()}${LIBELLE_CHARGE[charge.zone!].slice(1)}.` : 'Le rapport apparaît après 3 semaines de séances notées.'}
        </p>
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>Chaque série compte 1, 0,8 si tu l'as trouvée facile, 1,25 si elle était dure.</p>
      </section>

      <section className="hud flex flex-col gap-2" aria-labelledby="t-lien">
        <h2 id="t-lien" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Ton sommeil et tes charges</h2>
        {lien ? (
          <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
            Après une nuit de moins de {heures(besoin - 1)}, ton max estimé est en moyenne {lien.ecartPct < 0 ? `${virgule(Math.abs(lien.ecartPct))} % plus bas` : lien.ecartPct > 0 ? `${virgule(lien.ecartPct)} % plus haut` : 'le même'} qu'après une nuit suffisante ({lien.seancesCourtes} séances après une nuit courte, {lien.seancesBonnes} après une bonne nuit).
          </p>
        ) : (
          <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
            Il faut au moins 4 séances après une nuit courte et 4 après une bonne nuit pour comparer. Continue de noter tes nuits, la comparaison apparaîtra ici.
          </p>
        )}
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>Chaque séance est comparée à ton meilleur niveau des 60 jours d'avant, exercice par exercice.</p>
      </section>
    </div>
  );
}
