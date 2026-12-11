import { useState } from 'react';
import { Moon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { QUALITES, derniersJours, dureeNuit, duree, heures, moyenneSommeil, type NuitSommeil } from '../lib/sommeil';
import { COULEUR_ZONE, LIBELLE_ZONE, type ScoreRecuperation } from '../lib/recuperation';

// Bilan du matin sur l'accueil : heures de coucher et de lever, qualité de
// la nuit, énergie et courbatures. Il donne le score de récupération du
// jour, qui règle ensuite la séance (voir lib/recuperation.ts).

const ENERGIE = ['En forme', 'Moyenne', 'À plat'];
const COURBATURES = ['Aucune', 'Un peu', 'Fortes'];
const BARRE_MAX = 10;

function Choix({ label, options, valeur, onChange, mauvais = 2 }: { label: string; options: string[]; valeur: number | null; onChange: (v: number | null) => void; mauvais?: number }) {
  return (
    <div>
      <p className="hud-lbl mb-2">{label}</p>
      <div className="flex gap-2 flex-wrap" role="group" aria-label={label}>
        {options.map((o, v) => {
          const actif = valeur === v;
          const coul = v === mauvais ? '#e0a060' : '#8da2ff';
          return (
            <button key={o} type="button" onClick={() => onChange(actif ? null : v)} aria-pressed={actif}
              className="px-3 rounded text-[13px] font-semibold" style={{ minHeight: 44, border: `1px solid ${actif ? coul : '#2a3145'}`, color: actif ? coul : '#a4a7c2', background: '#0c0e15' }}>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function SommeilCarte({ userId, nuits, aujourdhui, besoin, score, onEnregistre, onDetails }: {
  userId: string;
  nuits: NuitSommeil[];
  aujourdhui: string;
  besoin: number;
  score: ScoreRecuperation | null;
  onEnregistre: (n: NuitSommeil) => void;
  onDetails?: () => void;
}) {
  const { showToast } = useToast();
  const cetteNuit = nuits.find(n => n.log_date === aujourdhui) ?? null;
  const derniere = [...nuits].reverse().find(n => n.bedtime && n.wake_time);
  const [coucher, setCoucher] = useState(cetteNuit?.bedtime ?? derniere?.bedtime ?? '23:00');
  const [lever, setLever] = useState(cetteNuit?.wake_time ?? derniere?.wake_time ?? '07:00');
  const [q, setQ] = useState<number | null>(cetteNuit?.quality ? cetteNuit.quality - 1 : null);
  const [energie, setEnergie] = useState<number | null>(cetteNuit?.energy ?? null);
  const [courbatures, setCourbatures] = useState<number | null>(cetteNuit?.soreness ?? null);
  const [edition, setEdition] = useState(!cetteNuit);
  const [envoi, setEnvoi] = useState(false);
  const h = dureeNuit(coucher, lever);
  const moyenne = moyenneSommeil(nuits, aujourdhui);
  const jours = derniersJours(nuits, aujourdhui);

  const enregistrer = async () => {
    if (h <= 0) { showToast("L'heure de lever doit être différente de l'heure de coucher.", 'error'); return; }
    setEnvoi(true);
    const nuit: NuitSommeil = { log_date: aujourdhui, hours: h, quality: q === null ? null : q + 1, bedtime: coucher, wake_time: lever, energy: energie, soreness: courbatures };
    const base = { user_id: userId, log_date: aujourdhui, hours: h, quality: nuit.quality, updated_at: new Date().toISOString() };
    let { error } = await supabase.from('sleep_log').upsert({ ...base, bedtime: coucher, wake_time: lever, energy: energie, soreness: courbatures }, { onConflict: 'user_id,log_date' });
    let partiel = false;
    if (error && /column|colonne|schema cache/i.test(error.message)) {
      // Migration du suivi détaillé pas encore lancée : on garde au moins la durée.
      ({ error } = await supabase.from('sleep_log').upsert(base, { onConflict: 'user_id,log_date' }));
      partiel = !error;
    }
    setEnvoi(false);
    if (error) { showToast("Le bilan n'a pas été enregistré. Vérifie ta connexion et réessaie.", 'error'); return; }
    onEnregistre(partiel ? { ...nuit, bedtime: null, wake_time: null, energy: null, soreness: null } : nuit);
    setEdition(false);
    showToast(partiel ? 'Durée enregistrée. Les heures et le bilan demandent la mise à jour de la base.' : 'Bilan du matin enregistré.', 'success');
  };

  const jourCourt = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'narrow' });

  return (
    <section className="hud flex flex-col gap-4" aria-label="Bilan du matin">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display m-0 flex items-center gap-2" style={{ fontSize: 22, color: '#f0f2fa' }}>
            <Moon className="w-5 h-5" style={{ color: '#8da2ff' }} aria-hidden="true" /> Ta forme ce matin
          </h2>
          <p className="m-0 mt-1 text-xs" style={{ color: '#8d90ad' }}>
            {moyenne !== null ? `${heures(moyenne)} de sommeil en moyenne sur 7 jours, pour un besoin de ${heures(besoin)}` : `Besoin de sommeil : ${heures(besoin)}`}
          </p>
        </div>
        {score && (
          <div className="text-right">
            <p className="hud-num m-0" style={{ fontSize: 34, lineHeight: 1, color: COULEUR_ZONE[score.zone] }}>{score.score}<span style={{ fontSize: 15, color: '#8d90ad' }}>/100</span></p>
            <p className="m-0 mt-1 text-xs" style={{ color: COULEUR_ZONE[score.zone] }}>{LIBELLE_ZONE[score.zone]}</p>
          </div>
        )}
      </div>

      {score && score.freins.length > 0 && !edition && (
        <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>En cause : {score.freins.join(', ')}.</p>
      )}

      {!edition && cetteNuit ? (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
            {cetteNuit.bedtime && cetteNuit.wake_time ? `Couché à ${cetteNuit.bedtime}, levé à ${cetteNuit.wake_time}, ` : ''}{duree(Math.round(cetteNuit.hours * 60))} de sommeil
            {cetteNuit.energy != null && `. Énergie : ${ENERGIE[cetteNuit.energy].toLowerCase()}`}
            {cetteNuit.soreness != null && `. Courbatures : ${COURBATURES[cetteNuit.soreness].toLowerCase()}`}.
          </p>
          <div className="flex gap-2">
            <button onClick={() => setEdition(true)} className="hud-btn-ghost" style={{ padding: '10px 14px', fontSize: 13 }}>Modifier</button>
            {onDetails && <button onClick={onDetails} className="hud-btn-ghost" style={{ padding: '10px 14px', fontSize: 13 }}>Détails</button>}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <label className="flex flex-col gap-2">
              <span className="hud-lbl">Couché à</span>
              <input type="time" className="input" value={coucher} onChange={e => setCoucher(e.target.value)} style={{ minHeight: 44, width: 130 }} />
            </label>
            <label className="flex flex-col gap-2">
              <span className="hud-lbl">Levé à</span>
              <input type="time" className="input" value={lever} onChange={e => setLever(e.target.value)} style={{ minHeight: 44, width: 130 }} />
            </label>
            <p className="m-0 pb-2.5 hud-num" style={{ fontSize: 22, color: h > 0 && h < besoin - 1 ? '#e0a060' : '#f0f2fa' }} aria-live="polite">
              {h > 0 ? duree(Math.round(h * 60)) : '–'}
            </p>
          </div>
          <Choix label="Qualité de la nuit" options={QUALITES.map(x => x.label)} valeur={q} onChange={setQ} mauvais={0} />
          <Choix label="Énergie" options={ENERGIE} valeur={energie} onChange={setEnergie} />
          <Choix label="Courbatures" options={COURBATURES} valeur={courbatures} onChange={setCourbatures} />
          <div className="flex gap-2">
            <button onClick={enregistrer} disabled={envoi} className="hud-btn-bronze" style={{ padding: '12px 18px', fontSize: 14, opacity: envoi ? 0.5 : 1 }}>
              Enregistrer le bilan
            </button>
            {cetteNuit && <button onClick={() => setEdition(false)} className="hud-btn-ghost" style={{ padding: '12px 16px', fontSize: 14 }}>Annuler</button>}
          </div>
        </div>
      )}

      <div className="flex items-end gap-2" style={{ height: 64 }} role="img"
        aria-label={`Sommeil des 7 derniers jours : ${jours.map(j => j.nuit ? heures(j.nuit.hours) : 'non noté').join(', ')}`}>
        {jours.map(j => (
          <div key={j.date} className="flex-1 flex flex-col items-center gap-1" style={{ height: '100%' }}>
            <div className="w-full flex-1 flex items-end">
              <div className="w-full rounded-sm" style={{
                height: j.nuit ? `${Math.max(6, Math.min(1, j.nuit.hours / BARRE_MAX) * 100)}%` : 3,
                background: !j.nuit ? '#1f2535' : j.nuit.hours < besoin - 1 ? '#e0a060' : j.nuit.hours < besoin - 0.25 ? '#8d90ad' : '#8da2ff',
              }} />
            </div>
            <span className="text-[11px]" style={{ color: j.date === aujourdhui ? '#f0f2fa' : '#8d90ad' }}>{jourCourt(j.date)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
