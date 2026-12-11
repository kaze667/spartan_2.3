import { useEffect, useMemo, useState } from 'react';
import { Scale } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { ajouterJours, dateLocale } from '../lib/dates';
import { depenseReelle, macrosDuJour, planDepuisDepense, tendancePoids, vitessePoids, type MacrosJour } from '../lib/nutritionAvancee';
import DonneesGraphique from './DonneesGraphique';

// Analyse de la page Nutrition : poids lissé et vitesse, dépense réelle
// mesurée sur 4 semaines avec un nouvel objectif à appliquer, et le réglage
// des glucides selon le jour de séance ou de repos.

const virgule = (n: number) => String(n).replace('.', ',');
const signe = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + virgule(Math.abs(n));

interface Props {
  userId: string;
  plan: MacrosJour;
  objectif: string | null;
  genre: string | null;
  poids: number | null;
  taille: number | null;
  seancesParSemaine: number;
  cyclage: boolean;
  onCyclage: (actif: boolean) => void;
  onAppliquer: (p: MacrosJour, note: string) => Promise<void>;
}

export default function NutritionAnalyseCarte({ userId, plan, objectif, genre, poids, taille, seancesParSemaine, cyclage, onCyclage, onAppliquer }: Props) {
  const { showToast } = useToast();
  const aujourdhui = dateLocale();
  const [pesees, setPesees] = useState<{ date: string; kg: number }[]>([]);
  const [repas, setRepas] = useState<Map<string, number>>(new Map());
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let annule = false;
    Promise.all([
      supabase.from('progress_logs').select('logged_at, weight_kg').eq('user_id', userId).not('weight_kg', 'is', null).gte('logged_at', ajouterJours(aujourdhui, -120)),
      supabase.from('meal_log_entries').select('log_date, calories').eq('user_id', userId).gte('log_date', ajouterJours(aujourdhui, -40)),
    ]).then(([{ data: p }, { data: r }]) => {
      if (annule) return;
      setPesees((p ?? []).map((x: { logged_at: string; weight_kg: number }) => ({ date: dateLocale(new Date(x.logged_at)), kg: Number(x.weight_kg) })));
      const m = new Map<string, number>();
      for (const x of (r ?? []) as { log_date: string; calories: number }[]) m.set(x.log_date, (m.get(x.log_date) ?? 0) + Number(x.calories));
      setRepas(m);
    });
    return () => { annule = true; };
  }, [userId, aujourdhui]);

  const serie = useMemo(() => tendancePoids(pesees), [pesees]);
  const vitesse = vitessePoids(serie, aujourdhui);
  const depense = useMemo(() => depenseReelle(serie, repas, aujourdhui), [serie, repas, aujourdhui]);
  const propose = depense && objectif && poids && taille ? planDepuisDepense(depense.depense, objectif, genre, serie[serie.length - 1]?.tendance ?? poids, taille) : null;
  const ecartPlan = propose ? propose.calories - plan.calories : 0;
  const seance = macrosDuJour(plan, true, seancesParSemaine), repos = macrosDuJour(plan, false, seancesParSemaine);
  const derniere = serie[serie.length - 1];

  const appliquer = async () => {
    if (!propose || !depense) return;
    setEnvoi(true);
    try {
      await onAppliquer(
        { calories: propose.calories, proteines: propose.proteines, glucides: propose.glucides, lipides: propose.lipides },
        `Ajusté le ${new Date().toLocaleDateString('fr-FR')} sur la dépense mesurée : ${depense.depense} kcal par jour sur ${depense.jours} jours.`,
      );
      showToast(`Nouvel objectif : ${propose.calories} kcal par jour.`, 'success');
    } catch {
      showToast("Le plan n'a pas pu être enregistré. Réessaie dans un instant.", 'error');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <section className="hud flex flex-col gap-5" aria-labelledby="t-analyse-nutri">
      <h2 id="t-analyse-nutri" className="font-display m-0 flex items-center gap-2" style={{ fontSize: 22, color: '#f0f2fa' }}>
        <Scale className="w-5 h-5" style={{ color: '#c8a060' }} aria-hidden="true" /> Ton poids et ta dépense
      </h2>

      <div className="flex flex-col gap-2">
        <p className="hud-lbl m-0">Poids lissé</p>
        {derniere ? (
          <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
            Tendance : {virgule(derniere.tendance)} kg{vitesse !== null ? `, ${signe(vitesse)} kg par semaine sur 3 semaines` : ''}.
            {' '}La dernière pesée ({virgule(derniere.kg)} kg) bouge avec l'eau et le sel, la tendance non.
          </p>
        ) : (
          <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>Pèse-toi dans Progression, le matin à jeun, 3 fois par semaine ou plus, pour voir ta tendance.</p>
        )}
        {serie.length >= 3 && (
          <>
            <div aria-hidden="true">
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={serie.slice(-60).map(p => ({ ...p, jour: new Date(p.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="jour" stroke="#8083a9" tick={{ fontSize: 11 }} minTickGap={24} />
                  <YAxis stroke="#8083a9" tick={{ fontSize: 11 }} width={36} domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]} />
                  <Tooltip contentStyle={{ background: '#10121a', border: '1px solid #1f2535', borderRadius: 4, color: '#d8daf0' }} formatter={v => `${virgule(Number(v))} kg`} />
                  <Line type="monotone" dataKey="kg" name="Pesée" stroke="#5f6788" strokeWidth={0} dot={{ r: 2.5, fill: '#8083a9' }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="tendance" name="Tendance" stroke="#c8a060" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <DonneesGraphique resume="Points gris : tes pesées. Ligne dorée : la tendance." colonnes={['Date', 'Pesée (kg)', 'Tendance (kg)']} lignes={serie.slice(-60).map(p => [p.date, p.kg, p.tendance])} />
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <p className="hud-lbl m-0">Dépense réelle</p>
        {depense ? (
          <>
            <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
              Sur {depense.jours} jours, tu as mangé {depense.apportMoyen} kcal par jour en moyenne ({depense.joursNotes} journées complètes notées) et ta tendance a bougé de {signe(depense.variationKg)} kg.
              {' '}Ta dépense est donc d'environ <span className="font-semibold" style={{ color: '#f0f2fa' }}>{depense.depense} kcal par jour</span>.
            </p>
            {!depense.fiable && (
              <p className="m-0 text-xs" style={{ color: '#e0c080' }}>Moins de 70 % des jours sont notés : la mesure est indicative. Note tous tes repas quelques semaines pour l'affiner.</p>
            )}
            {propose && Math.abs(ecartPlan) >= 100 ? (
              <div className="flex items-center justify-between gap-3 flex-wrap p-3 rounded" style={{ border: '1px solid #3a3220', background: '#12100b' }}>
                <p className="m-0 text-sm" style={{ color: '#e0c080' }}>
                  Pour ton objectif, vise {propose.calories} kcal par jour au lieu de {plan.calories} ({signe(ecartPlan)} kcal) : {propose.proteines} g de protéines, {propose.glucides} g de glucides, {propose.lipides} g de lipides.
                </p>
                <button onClick={appliquer} disabled={envoi} className="hud-btn-bronze" style={{ padding: '12px 16px', fontSize: 14, opacity: envoi ? 0.6 : 1 }}>
                  Appliquer
                </button>
              </div>
            ) : propose && (
              <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>Ton plan actuel ({plan.calories} kcal) colle à ta dépense mesurée : rien à changer cette semaine.</p>
            )}
          </>
        ) : (
          <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
            Pour mesurer ta vraie dépense, il faut 2 semaines avec au moins 3 pesées et 10 journées de repas notées en entier. Le calcul se refait tout seul chaque jour, il suffit de revenir chaque semaine.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex items-center justify-between gap-3">
          <span className="hud-lbl m-0">Glucides selon le jour</span>
          <input type="checkbox" className="w-5 h-5" checked={cyclage} onChange={e => onCyclage(e.target.checked)} />
        </label>
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          {seancesParSemaine > 0 && seancesParSemaine < 7
            ? `Jours de séance : ${seance.glucides} g de glucides (${seance.calories} kcal). Jours de repos : ${repos.glucides} g (${repos.calories} kcal). Même total sur la semaine, protéines et lipides inchangés.`
            : "Il faut un programme actif avec des jours de repos pour répartir les glucides."}
        </p>
      </div>
    </section>
  );
}
