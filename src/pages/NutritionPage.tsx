import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { Apple, Calculator, CircleAlert as AlertCircle, Info, Save, RefreshCw, User } from 'lucide-react';
import { calculerNutrition } from '../lib/programTemplates';
import RecipeGenerator from '../components/RecipeGenerator';
import MealJournal from '../components/MealJournal';
import NutrientInfoCard from '../components/NutrientInfoCard';
import NutrientInfoBadge from '../components/NutrientInfoBadge';
import NutritionAnalyseCarte from '../components/NutritionAnalyseCarte';
import { macrosDuJour } from '../lib/nutritionAvancee';
import { getFrenchDayName } from '../lib/workoutIntegration';

interface PlanNutrition {
  id: string;
  daily_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes: string | null;
}

interface Profile {
  weight_kg: number | null;
  height_cm: number | null;
  age: number | null;
  gender: string | null;
  activity_level: string | null;
  physical_goal: string | null;
}

interface NutritionForm {
  weight_kg: string;
  height_cm: string;
  age: string;
  gender: string;
  activity_level: string;
  physical_goal: string;
}

const ACTIVITY_LABELS: Record<string, string> = {
  sedentaire: 'Sédentaire (peu ou pas d\'exercice)',
  leger: 'Léger (1-3 jours/semaine)',
  modere: 'Modéré (3-5 jours/semaine)',
  actif: 'Actif (6-7 jours/semaine)',
  tres_actif: 'Très actif (athlète)',
};

const GOAL_LABELS: Record<string, string> = {
  perte_de_poids: 'Perte de poids',
  prise_de_masse: 'Prise de masse',
  recomposition_corporelle: 'Recomposition corporelle',
  endurance: 'Endurance',
  force: 'Force',
  sante_generale: 'Santé générale',
};

function MacroBar({ label, valeur, total, couleur }: { label: string; valeur: number; total: number; couleur: string }) {
  const pct = total > 0 ? Math.round((valeur * (label === 'Protéines' || label === 'Glucides' ? 4 : 9) / total) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span style={{ color: '#a0a2b8' }}>{label}</span>
        <span style={{ color: '#d8daf0' }} className="font-semibold">{valeur} g <span style={{ color: '#8083a9' }}>({pct}%)</span></span>
      </div>
      <div className="h-2 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: couleur }} />
      </div>
    </div>
  );
}

// Save a newly-calculated plan and make it the active one. Inserts BEFORE
// deactivating the old plan(s) — the safer failure order: if the insert
// fails, the previous plan stays untouched and correctly active, instead of
// the user being left with zero active plans (which is what a
// deactivate-then-insert order risks if the insert step fails).
async function sauvegarderPlanNutrition(
  userId: string,
  values: { calories: number; proteines: number; glucides: number; lipides: number },
  notes: string,
): Promise<PlanNutrition> {
  const { data: nouveau, error: insertError } = await supabase.from('calorie_plans').insert({
    user_id: userId,
    daily_calories: values.calories,
    protein_g: values.proteines,
    carbs_g: values.glucides,
    fat_g: values.lipides,
    notes,
    is_active: true,
  }).select().single();

  if (insertError) throw new Error(`Erreur insertion: ${insertError.message}`);

  await supabase.from('calorie_plans').update({ is_active: false })
    .eq('user_id', userId).eq('is_active', true).neq('id', nouveau.id);

  return nouveau;
}

export default function NutritionPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [plan, setPlan] = useState<PlanNutrition | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [calcul, setCalcul] = useState(false);
  const [erreur, setErreur] = useState('');

  // Form for missing data
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NutritionForm>({
    weight_kg: '',
    height_cm: '',
    age: '',
    gender: '',
    activity_level: 'modere',
    physical_goal: 'sante_generale',
  });
  const [savingForm, setSavingForm] = useState(false);
  const [journalRefreshKey, setJournalRefreshKey] = useState(0);
  // Jours de séance du programme actif et réglage « glucides selon le jour ».
  const [joursSeance, setJoursSeance] = useState<Set<string>>(new Set());
  const [cyclage, setCyclage] = useState(false);
  useEffect(() => {
    if (!user) return;
    let annule = false;
    supabase.from('training_programs').select('program_data').eq('user_id', user.id).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        if (annule) return;
        const semaines = (data?.program_data as { weeks?: { sessions: { day: string }[] }[] } | null)?.weeks ?? [];
        setJoursSeance(new Set((semaines[0]?.sessions ?? []).map(se => se.day)));
      });
    // Colonne lue à part : avant sa migration, la requête échoue sans gêner le reste.
    supabase.from('profiles').select('carb_cycling').eq('id', user.id).maybeSingle()
      .then(({ data }) => { if (!annule && data) setCyclage(!!(data as { carb_cycling?: boolean }).carb_cycling); });
    return () => { annule = true; };
  }, [user]);

  const changerCyclage = async (actif: boolean) => {
    if (!user) return;
    setCyclage(actif);
    const { error } = await supabase.from('profiles').update({ carb_cycling: actif }).eq('id', user.id);
    if (error) { setCyclage(!actif); showToast("Réglage non enregistré. La base doit d'abord être mise à jour (migration nutrition).", 'error'); }
  };

  const appliquerPlan = async (p: { calories: number; proteines: number; glucides: number; lipides: number }, note: string) => {
    if (!user) return;
    const nouveau = await sauvegarderPlanNutrition(user.id, { calories: p.calories, proteines: p.proteines, glucides: p.glucides, lipides: p.lipides }, note);
    setPlan(nouveau);
    setJournalRefreshKey(k => k + 1);
  };

  const charger = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: planData, error: e1 }, { data: profData, error: e2 }] = await Promise.all([
        supabase.from('calorie_plans').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('profiles').select('weight_kg, height_cm, age, gender, activity_level, physical_goal').eq('id', user.id).maybeSingle(),
      ]);
      if (e1 || e2) throw new Error();
      setErreur('');
      setPlan(planData);
      setProfile(profData);

      // Pre-fill form with existing profile data
      if (profData) {
        setForm({
          weight_kg: profData.weight_kg?.toString() || '',
          height_cm: profData.height_cm?.toString() || '',
          age: profData.age?.toString() || '',
          gender: profData.gender || '',
          activity_level: profData.activity_level || 'modere',
          physical_goal: profData.physical_goal || 'sante_generale',
        });
      }
    } catch {
      setErreur('Impossible de charger le plan nutritionnel.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  const profilComplet = profile?.weight_kg && profile?.height_cm && profile?.age && profile?.gender;

  const champsManquants = [];
  if (!profile?.weight_kg) champsManquants.push('Poids');
  if (!profile?.height_cm) champsManquants.push('Taille');
  if (!profile?.age) champsManquants.push('Age');
  if (!profile?.gender) champsManquants.push('Genre');

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const weight = parseFloat(form.weight_kg);
    const height = parseFloat(form.height_cm);
    const ageNum = parseInt(form.age);

    if (!weight || weight < 30 || weight > 300) {
      setErreur('Poids invalide (entre 30 et 300 kg).');
      return;
    }
    if (!height || height < 100 || height > 250) {
      setErreur('Taille invalide (entre 100 et 250 cm).');
      return;
    }
    if (!ageNum || ageNum < 10 || ageNum > 100) {
      setErreur('Age invalide (entre 10 et 100 ans).');
      return;
    }
    if (!form.gender) {
      setErreur('Choisis ton sexe.');
      return;
    }

    setSavingForm(true);
    setErreur('');
    try {
      // Upsert profile in database (create if doesn't exist, update if it does)
      const { error: upsertError } = await supabase
        .from('profiles')
        .upsert({
          id: user.id,
          weight_kg: weight,
          height_cm: height,
          age: ageNum,
          gender: form.gender,
          activity_level: form.activity_level,
          physical_goal: form.physical_goal,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'id' });

      if (upsertError) {
        console.error('Profile upsert error:', upsertError);
        throw new Error(`Erreur profil: ${upsertError.message}`);
      }

      // Update local profile state
      setProfile({
        weight_kg: weight,
        height_cm: height,
        age: ageNum,
        gender: form.gender,
        activity_level: form.activity_level,
        physical_goal: form.physical_goal,
      });

      // Automatically generate plan after saving profile
      try {
        const { calories, proteines, glucides, lipides } = calculerNutrition(
          weight,
          height,
          ageNum,
          form.gender,
          form.activity_level,
          form.physical_goal,
        );

        const nouveau = await sauvegarderPlanNutrition(
          user.id,
          { calories, proteines, glucides, lipides },
          `Calculé via Mifflin-St Jeor. Niveau: ${form.activity_level}. Objectif: ${form.physical_goal}.`,
        );

        setPlan(nouveau);
        setShowForm(false); // Close form only after success
        showToast('Profil enregistré et plan nutritionnel calculé.', 'success');
      } catch (calcError) {
        console.error('Calc error:', calcError);
        showToast(`Profil sauvegardé, mais erreur lors du calcul : ${calcError instanceof Error ? calcError.message : 'erreur inconnue'}`, 'error');
      }
    } catch (err) {
      console.error('Submit error:', err);
      showToast(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du profil.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const genererPlan = async () => {
    if (!user || !profilComplet) {
      setErreur('Complète ton profil (poids, taille, âge et sexe) pour générer un plan.');
      return;
    }
    setCalcul(true);
    setErreur('');
    try {
      const { calories, proteines, glucides, lipides } = calculerNutrition(
        profile!.weight_kg!,
        profile!.height_cm!,
        profile!.age!,
        profile!.gender!,
        profile!.activity_level || 'modere',
        profile!.physical_goal || 'sante_generale',
      );

      const nouveau = await sauvegarderPlanNutrition(
        user.id,
        { calories, proteines, glucides, lipides },
        `Calculé via Mifflin-St Jeor. Niveau: ${profile!.activity_level || 'modéré'}. Objectif: ${profile!.physical_goal || 'général'}.`,
      );

      setPlan(nouveau);
      showToast('Plan nutritionnel calculé et enregistré.', 'success');
    } catch (err) {
      console.error('Generer plan error:', err);
      showToast(err instanceof Error ? err.message : 'Erreur lors du calcul du plan.', 'error');
    } finally {
      setCalcul(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Plan nutritionnel</h1>
        {plan && profilComplet && (
          <button onClick={genererPlan} disabled={calcul} className="btn-primary">
            {calcul ? (
              <><RefreshCw className="w-4 h-4 animate-spin" />Calcul...</>
            ) : (
              <><Calculator className="w-4 h-4" />Recalculer</>
            )}
          </button>
        )}
        {!plan && !profilComplet && !showForm && (
          <button onClick={() => setShowForm(true)} className="btn-secondary">
            <User className="w-4 h-4" />
            Saisir mes données
          </button>
        )}
      </div>

      <div
        role="note"
        className="flex items-start gap-2 p-3 rounded-xl text-xs"
        style={{ background: 'rgba(0,200,255,0.08)', border: '1px solid rgba(0,200,255,0.20)', color: '#a0a2b8' }}
      >
        <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: '#00c8ff' }} />
        <span>
          Les calories et macronutriments affichés (recettes, journal, saisie manuelle) sont des <strong style={{ color: '#d8daf0' }}>estimations</strong> calculées à partir de valeurs nutritionnelles moyennes par ingrédient. Elles varient selon la marque, la préparation et la portion réelle. Sers-t'en comme repère, pas comme mesure au gramme près.
        </span>
      </div>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1,2,3,4].map(k => <div key={k} className="card animate-pulse h-24" />)}
        </div>
      ) : !plan ? (
        <div className="space-y-4">
          {!showForm ? (
            <div className="card text-center py-10 space-y-4">
              <Apple className="w-12 h-12 mx-auto" style={{ color: '#8d90ad' }} />
              <p className="font-semibold" style={{ color: '#c0c2d8' }}>Aucun plan nutritionnel</p>
              {profilComplet ? (
                <>
                  <p className="text-sm" style={{ color: '#8083a9' }}>
                    Touche « Générer » pour calculer ton plan à partir de ton profil.
                  </p>
                  <button onClick={genererPlan} disabled={calcul} className="btn-primary mx-auto">
                    <Calculator className="w-4 h-4" />
                    Générer mon plan
                  </button>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm" style={{ color: '#8083a9' }}>
                    Complète les informations qui servent au calcul du plan.
                  </p>
                  {champsManquants.length > 0 && (
                    <div className="inline-flex flex-wrap justify-center gap-2">
                      {champsManquants.map(c => (
                        <span key={c} className="px-3 py-1 rounded-full text-xs font-medium"
                          style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
                          <User className="w-3 h-3 inline mr-1" />{c} manquant
                        </span>
                      ))}
                    </div>
                  )}
                  <button onClick={() => setShowForm(true)} className="btn-primary mx-auto">
                    <User className="w-4 h-4" />
                    Saisir mes données
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleFormSubmit} className="card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Informations pour le calcul</h2>
                <button type="button" onClick={() => setShowForm(false)} className="text-xs" style={{ color: '#8083a9' }}>
                  Annuler
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="stat-label mb-1 block">Poids (kg) *</label>
                  <input
                    type="number"
                    value={form.weight_kg}
                    onChange={e => setForm(f => ({ ...f, weight_kg: e.target.value }))}
                    placeholder="Ex: 75"
                    step="0.1"
                    min="30"
                    max="300"
                    required
                    className="input"
                  />
                </div>
                <div>
                  <label className="stat-label mb-1 block">Taille (cm) *</label>
                  <input
                    type="number"
                    value={form.height_cm}
                    onChange={e => setForm(f => ({ ...f, height_cm: e.target.value }))}
                    placeholder="Ex: 175"
                    min="100"
                    max="250"
                    required
                    className="input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="stat-label mb-1 block">Âge *</label>
                  <input
                    type="number"
                    value={form.age}
                    onChange={e => setForm(f => ({ ...f, age: e.target.value }))}
                    placeholder="Ex: 30"
                    min="10"
                    max="100"
                    required
                    className="input"
                  />
                </div>
                <div>
                  <label className="stat-label mb-1 block">Genre *</label>
                  <select
                    value={form.gender}
                    onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}
                    required
                    className="select"
                  >
                    <option value="">Sélectionner</option>
                    <option value="homme">Homme</option>
                    <option value="femme">Femme</option>
                    <option value="autre">Autre</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="stat-label mb-1 block">Niveau d'activité</label>
                <select
                  value={form.activity_level}
                  onChange={e => setForm(f => ({ ...f, activity_level: e.target.value }))}
                  className="select"
                >
                  {Object.entries(ACTIVITY_LABELS).map(([val, lbl]) => (
                    <option key={val} value={val}>{lbl}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="stat-label mb-1 block">Objectif</label>
                <select
                  value={form.physical_goal}
                  onChange={e => setForm(f => ({ ...f, physical_goal: e.target.value }))}
                  className="select"
                >
                  {Object.entries(GOAL_LABELS).map(([val, lbl]) => (
                    <option key={val} value={val}>{lbl}</option>
                  ))}
                </select>
              </div>

              <button type="submit" disabled={savingForm} className="btn-primary w-full justify-center">
                {savingForm ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Enregistrement...</>
                ) : (
                  <><Calculator className="w-4 h-4" />Enregistrer et calculer</>
                )}
              </button>
            </form>
          )}
        </div>
      ) : (
        <>
          <div className="card-volt text-center py-6">
            <p className="stat-label mb-2 inline-flex items-center gap-1.5 justify-center">
              Apport calorique journalier
              <NutrientInfoBadge nutrientKey="calories" />
            </p>
            <p className="text-5xl font-black" style={{ color: '#4de8ff' }}>{plan.daily_calories}</p>
            <p className="text-sm mt-1" style={{ color: '#8083a9' }}>kcal / jour</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { key: 'proteines', label: 'Protéines', valeur: plan.protein_g, sous: `${plan.protein_g * 4} kcal`, couleur: '#00c8ff' },
              { key: 'glucides', label: 'Glucides', valeur: plan.carbs_g, sous: `${plan.carbs_g * 4} kcal`, couleur: '#c8a060' },
              { key: 'lipides', label: 'Lipides', valeur: plan.fat_g, sous: `${plan.fat_g * 9} kcal`, couleur: '#4de8ff' },
            ].map(m => (
              <div key={m.label} className="card text-center">
                <p className="stat-label mb-2 inline-flex items-center gap-1.5 justify-center">
                  {m.label}
                  <NutrientInfoBadge nutrientKey={m.key} />
                </p>
                <p className="text-3xl font-black" style={{ color: m.couleur }}>{m.valeur} g</p>
                <p className="text-xs mt-1" style={{ color: '#8083a9' }}>{m.sous}</p>
              </div>
            ))}
          </div>

          <div className="card space-y-4">
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Répartition des macronutriments</h2>
            <MacroBar label="Protéines" valeur={plan.protein_g} total={plan.daily_calories} couleur="#00c8ff" />
            <MacroBar label="Glucides" valeur={plan.carbs_g} total={plan.daily_calories} couleur="#c8a060" />
            <MacroBar label="Lipides" valeur={plan.fat_g} total={plan.daily_calories} couleur="#4de8ff" />
          </div>

          <NutrientInfoCard />

          {plan.notes && (
            <div className="card-bronze">
              <div className="flex items-center gap-2 mb-2">
                <Save className="w-4 h-4" style={{ color: '#c8a060' }} />
                <p className="stat-label">Méthode de calcul</p>
              </div>
              <p className="text-sm" style={{ color: '#a0a2b8' }}>{plan.notes}</p>
            </div>
          )}

          <div className="card">
            <h2 className="text-base font-bold mb-3" style={{ color: '#d8daf0' }}>Conseils nutritionnels</h2>
            <ul className="space-y-2">
              {[
                'Répartis les protéines sur 4 à 6 repas',
                'Prends 30 à 40 g de protéines dans le repas qui suit l\'entraînement',
                'Choisis des glucides complexes : avoine, riz complet, patate douce',
                'Bois 35 à 40 ml d\'eau par kilo de poids',
                'Ajuste les calories selon l\'évolution de ton poids sur au moins 2 semaines',
              ].map((c, i) => (
                <li key={i} className="flex items-start gap-2 text-sm" style={{ color: '#a0a2b8' }}>
                  <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full mt-2" style={{ background: '#00c8ff' }} />
                  {c}
                </li>
              ))}
            </ul>
          </div>

          {user && (
            <NutritionAnalyseCarte
              userId={user.id}
              plan={{ calories: plan.daily_calories, proteines: plan.protein_g, glucides: plan.carbs_g, lipides: plan.fat_g }}
              objectif={profile?.physical_goal ?? null}
              genre={profile?.gender ?? null}
              poids={profile?.weight_kg ?? null}
              taille={profile?.height_cm ?? null}
              seancesParSemaine={joursSeance.size}
              cyclage={cyclage}
              onCyclage={changerCyclage}
              onAppliquer={appliquerPlan}
            />
          )}

          <MealJournal
            dailyCalories={plan.daily_calories}
            dailyProteinG={plan.protein_g}
            dailyCarbsG={plan.carbs_g}
            dailyFatG={plan.fat_g}
            refreshKey={journalRefreshKey}
            objectifsDuJour={cyclage && joursSeance.size > 0 && joursSeance.size < 7 ? (iso => {
              const seance = joursSeance.has(getFrenchDayName(new Date(iso + 'T12:00:00')));
              const m = macrosDuJour({ calories: plan.daily_calories, proteines: plan.protein_g, glucides: plan.carbs_g, lipides: plan.fat_g }, seance, joursSeance.size);
              return { ...m, seance };
            }) : undefined}
          />

          <RecipeGenerator
            dailyCalories={plan.daily_calories}
            dailyProteinG={plan.protein_g}
            goal={profile?.physical_goal ?? null}
            onMealLogged={() => setJournalRefreshKey(k => k + 1)}
          />
        </>
      )}
    </div>
  );
}