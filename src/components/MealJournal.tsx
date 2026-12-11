import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BookOpen, Trash2, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Droplets, Minus, Plus, UtensilsCrossed, X } from 'lucide-react';
import {
  fetchMealLogForDate, fetchMealLogRange, deleteMealLogEntry, computeDailyTotals, todayISO, addMealLogEntry, type MealLogEntry,
  fetchWaterCount, setWaterCount,
} from '../lib/mealLog';
import { checkNutritionAchievements, formatBadgeUnlockedMessage } from '../lib/achievements';
import { MEAL_SLOT_OPTIONS, type MealSlot } from '../lib/recipeEngine';
import { dateLocale } from '../lib/dates';
import { proteinesParRepas } from '../lib/nutritionAvancee';

interface ManualEntryForm {
  name: string;
  slot: MealSlot;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

const EMPTY_MANUAL_FORM: ManualEntryForm = {
  name: '',
  slot: 'collation',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
};

interface MealJournalProps {
  dailyCalories: number;
  dailyProteinG: number;
  dailyCarbsG: number;
  dailyFatG: number;
  refreshKey: number;
  /** Objectifs propres à une date (glucides selon jour de séance ou de
   * repos). Sans cette fonction, les objectifs quotidiens s'appliquent. */
  objectifsDuJour?: (dateISO: string) => { calories: number; proteines: number; glucides: number; lipides: number; seance: boolean } | null;
}

const WATER_TARGET_GLASSES = 8;

function slotLabel(slot: string): string {
  return MEAL_SLOT_OPTIONS.find(o => o.value === slot)?.label || slot;
}

function addDaysISO(dateISO: string, delta: number): string {
  const d = new Date(dateISO + 'T00:00:00');
  d.setDate(d.getDate() + delta);
  return dateLocale(d);
}

function formatDateLabel(dateISO: string): string {
  const today = todayISO();
  if (dateISO === today) return "Aujourd'hui";
  if (dateISO === addDaysISO(today, -1)) return 'Hier';
  return new Date(dateISO + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function MealJournal({ dailyCalories, dailyProteinG, dailyCarbsG, dailyFatG, refreshKey, objectifsDuJour }: MealJournalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [entries, setEntries] = useState<MealLogEntry[]>([]);
  const [trendEntries, setTrendEntries] = useState<MealLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [waterGlasses, setWaterGlasses] = useState(0);
  const [savingWater, setSavingWater] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualForm, setManualForm] = useState<ManualEntryForm>(EMPTY_MANUAL_FORM);
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState('');

  useEffect(() => {
    if (!expanded || !user) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-expand/date-change
    setLoading(true);
    setPendingDeleteId(null);
    const rangeStart = addDaysISO(todayISO(), -6);
    Promise.all([
      fetchMealLogForDate(user.id, selectedDate),
      fetchMealLogRange(user.id, rangeStart, todayISO()),
      fetchWaterCount(user.id, selectedDate).catch(() => 0),
    ])
      .then(([dayData, rangeData, water]) => {
        if (cancelled) return;
        setEntries(dayData);
        setTrendEntries(rangeData);
        setWaterGlasses(water);
      })
      .catch(() => { if (!cancelled) { setEntries([]); setTrendEntries([]); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [expanded, user, refreshKey, selectedDate]);

  const requestDelete = (id: string) => {
    if (pendingDeleteId === id) {
      const previousEntries = entries;
      setEntries(prev => prev.filter(e => e.id !== id));
      setPendingDeleteId(null);
      deleteMealLogEntry(id).catch(() => {
        setEntries(previousEntries);
        showToast("La suppression a échoué. Le repas a été remis dans ton journal.", 'error');
      });
    } else {
      setPendingDeleteId(id);
    }
  };

  const adjustWater = async (delta: number) => {
    if (!user) return;
    const previous = waterGlasses;
    const next = Math.max(0, waterGlasses + delta);
    setWaterGlasses(next);
    setSavingWater(true);
    try {
      await setWaterCount(user.id, selectedDate, next);
      checkNutritionAchievements(user.id).then(unlocked => {
        unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      }); // fire-and-forget, non-critical
    } catch {
      setWaterGlasses(previous);
      showToast("Impossible d'enregistrer ton hydratation pour le moment.", 'error');
    } finally {
      setSavingWater(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const name = manualForm.name.trim();
    const calories = parseFloat(manualForm.calories);

    if (!name) {
      setManualError('Indique le nom de l\'aliment ou du repas.');
      return;
    }
    if (!calories || calories <= 0 || calories > 10000) {
      setManualError('Indique un nombre de calories entre 1 et 10 000.');
      return;
    }

    const protein = parseFloat(manualForm.protein) || 0;
    const carbs = parseFloat(manualForm.carbs) || 0;
    const fat = parseFloat(manualForm.fat) || 0;

    setManualError('');
    setSavingManual(true);
    try {
      await addMealLogEntry({
        user_id: user.id,
        log_date: selectedDate,
        meal_slot: manualForm.slot,
        recipe_id: null,
        recipe_name: name,
        calories: Math.round(calories),
        protein_g: Math.round(protein),
        carbs_g: Math.round(carbs),
        fat_g: Math.round(fat),
      });
      const rangeStart = addDaysISO(todayISO(), -6);
      const [freshEntries, freshTrend] = await Promise.all([
        fetchMealLogForDate(user.id, selectedDate),
        fetchMealLogRange(user.id, rangeStart, todayISO()),
      ]);
      setEntries(freshEntries);
      setTrendEntries(freshTrend);
      setManualForm(EMPTY_MANUAL_FORM);
      setShowManualForm(false);
      checkNutritionAchievements(user.id).then(unlocked => {
        unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      }).catch(() => {});
      showToast(`${name} ajouté à ton journal.`, 'success');
    } catch {
      showToast("L'aliment n'a pas pu être enregistré. Vérifie ta connexion et réessaie.", 'error');
    } finally {
      setSavingManual(false);
    }
  };

  const totals = computeDailyTotals(entries);
  const isToday = selectedDate === todayISO();

  const duJour = objectifsDuJour?.(selectedDate) ?? null;
  const rows: { label: string; value: number; target: number; color: string }[] = [
    { label: 'Calories', value: Math.round(totals.calories), target: duJour?.calories ?? dailyCalories, color: '#4de8ff' },
    { label: 'Protéines', value: Math.round(totals.protein_g), target: duJour?.proteines ?? dailyProteinG, color: '#00c8ff' },
    { label: 'Glucides', value: Math.round(totals.carbs_g), target: duJour?.glucides ?? dailyCarbsG, color: '#c8a060' },
    { label: 'Lipides', value: Math.round(totals.fat_g), target: duJour?.lipides ?? dailyFatG, color: '#e0a060' },
  ];
  const proteinesRepas = proteinesParRepas(entries, duJour?.proteines ?? dailyProteinG);
  const repasCourts = proteinesRepas.filter(r => r.manque);

  const trend = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const e of trendEntries) {
      byDate.set(e.log_date, (byDate.get(e.log_date) || 0) + Number(e.calories));
    }
    const days: { date: string; calories: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysISO(todayISO(), -i);
      days.push({ date: d, calories: Math.round(byDate.get(d) || 0) });
    }
    return days;
  }, [trendEntries]);

  const maxTrendValue = Math.max(dailyCalories, ...trend.map(t => t.calories), 1);

  return (
    <div className="card space-y-4">
      <button onClick={() => setExpanded(e => !e)} className="w-full flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5" style={{ color: '#4de8ff' }} />
          <div className="text-left">
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Journal alimentaire</h2>
            <p className="text-xs" style={{ color: '#8083a9' }}>Ce que tu as mangé, jour par jour</p>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-5 h-5" style={{ color: '#8083a9' }} /> : <ChevronDown className="w-5 h-5" style={{ color: '#8083a9' }} />}
      </button>

      {expanded && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between gap-2 p-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <button onClick={() => setSelectedDate(d => addDaysISO(d, -1))} className="icon-btn" aria-label="Jour precedent">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold" style={{ color: '#d8daf0' }}>{formatDateLabel(selectedDate)}</span>
            <button onClick={() => setSelectedDate(d => addDaysISO(d, 1))} disabled={isToday} className="icon-btn" aria-label="Jour suivant" style={{ opacity: isToday ? 0.3 : 1 }}>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="h-16 rounded-xl animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />
          ) : (
            <>
              {duJour && (
                <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>
                  {duJour.seance ? 'Jour de séance : glucides relevés.' : 'Jour de repos : glucides baissés.'} Le total de la semaine ne change pas.
                </p>
              )}
              <div className="grid grid-cols-4 gap-2">
                {rows.map(r => (
                  <div key={r.label} className="text-center">
                    <p className="text-xs" style={{ color: '#8083a9' }}>{r.label}</p>
                    <p className="text-sm font-bold" style={{ color: r.color }}>{r.value}{r.label === 'Calories' ? '' : 'g'}</p>
                    <p className="text-xs" style={{ color: '#8d90ad' }}>/ {Math.round(r.target)}{r.label === 'Calories' ? ' kcal' : 'g'}</p>
                  </div>
                ))}
              </div>

              {proteinesRepas.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>
                    Protéines par repas : {proteinesRepas.map(r => `${slotLabel(r.slot).toLowerCase()} ${r.proteines} g`).join(', ')}. Vise au moins {proteinesRepas[0].cible} g à chaque repas principal.
                  </p>
                  {repasCourts.length > 0 && (
                    <p className="m-0 text-xs" role="status" style={{ color: '#e0c080' }}>
                      {repasCourts.map(r => slotLabel(r.slot)).join(' et ')} : il manque {repasCourts.map(r => `${r.cible - r.proteines} g`).join(' et ')} de protéines. Ajoute œufs, yaourt grec, fromage blanc, poulet ou poisson au prochain repas.
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg" style={{ background: 'rgba(0,200,255,0.05)', border: '1px solid rgba(0,200,255,0.14)' }}>
                <div className="flex items-center gap-2">
                  <Droplets className="w-4 h-4" style={{ color: '#4de8ff' }} />
                  <span className="text-xs font-semibold" style={{ color: '#a0a2b8' }}>Hydratation</span>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => adjustWater(-1)} disabled={savingWater} className="icon-btn" aria-label="Retirer un verre">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-bold w-16 text-center" style={{ color: '#4de8ff' }}>{waterGlasses}/{WATER_TARGET_GLASSES} verres</span>
                  <button onClick={() => adjustWater(1)} disabled={savingWater} className="icon-btn" aria-label="Ajouter un verre">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex gap-1">
                {Array.from({ length: WATER_TARGET_GLASSES }).map((_, i) => (
                  <div key={i} className="flex-1 h-1.5 rounded-full" style={{ background: i < waterGlasses ? '#4de8ff' : 'rgba(255,255,255,0.08)' }} />
                ))}
              </div>

              {!showManualForm ? (
                <button
                  type="button"
                  onClick={() => { setManualError(''); setShowManualForm(true); }}
                  className="btn-secondary w-full justify-center"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  Ajouter un aliment manuellement
                </button>
              ) : (
                <form onSubmit={handleAddManual} className="space-y-2.5 p-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold" style={{ color: '#d8daf0' }}>Saisie manuelle</p>
                    <button
                      type="button"
                      onClick={() => { setShowManualForm(false); setManualError(''); setManualForm(EMPTY_MANUAL_FORM); }}
                      aria-label="Fermer"
                    >
                      <X className="w-3.5 h-3.5" style={{ color: '#8083a9' }} />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={manualForm.name}
                    onChange={e => setManualForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="Nom de l'aliment ou du repas"
                    maxLength={80}
                    required
                    className="input text-xs"
                  />

                  <select
                    value={manualForm.slot}
                    onChange={e => setManualForm(f => ({ ...f, slot: e.target.value as MealSlot }))}
                    className="select text-xs"
                  >
                    {MEAL_SLOT_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      value={manualForm.calories}
                      onChange={e => setManualForm(f => ({ ...f, calories: e.target.value }))}
                      placeholder="Calories (kcal) *"
                      min="1"
                      max="10000"
                      required
                      className="input text-xs"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      value={manualForm.protein}
                      onChange={e => setManualForm(f => ({ ...f, protein: e.target.value }))}
                      placeholder="Protéines (g)"
                      min="0"
                      className="input text-xs"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      value={manualForm.carbs}
                      onChange={e => setManualForm(f => ({ ...f, carbs: e.target.value }))}
                      placeholder="Glucides (g)"
                      min="0"
                      className="input text-xs"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      value={manualForm.fat}
                      onChange={e => setManualForm(f => ({ ...f, fat: e.target.value }))}
                      placeholder="Lipides (g)"
                      min="0"
                      className="input text-xs"
                    />
                  </div>

                  {manualError && (
                    <p className="text-xs" style={{ color: '#e0a060' }}>{manualError}</p>
                  )}

                  <button type="submit" disabled={savingManual} className="btn-primary w-full justify-center">
                    {savingManual ? (
                      <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Enregistrement...</>
                    ) : (
                      <><Plus className="w-4 h-4" />Ajouter au journal</>
                    )}
                  </button>
                </form>
              )}

              {entries.length === 0 ? (
                <p className="text-xs text-center py-3" style={{ color: '#8083a9' }}>
                  Aucun repas noté {isToday ? "aujourd'hui" : 'ce jour-là'}. Ajoutes-en depuis le générateur de recettes plus bas, ou à la main.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {entries.map(entry => (
                    <li key={entry.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg text-xs"
                      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <div className="min-w-0">
                        <p className="font-semibold truncate" style={{ color: '#c0c2d8' }}>{entry.recipe_name}</p>
                        <p style={{ color: '#8083a9' }}>{slotLabel(entry.meal_slot)} - {Math.round(entry.calories)} kcal</p>
                      </div>
                      {pendingDeleteId === entry.id ? (
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button onClick={() => requestDelete(entry.id)} className="px-2 py-1 rounded text-xs font-semibold" style={{ background: 'rgba(200,100,0,0.15)', color: '#e0a060' }}>Confirmer</button>
                          <button onClick={() => setPendingDeleteId(null)} className="px-2 py-1 rounded text-xs" style={{ color: '#8083a9' }}>Annuler</button>
                        </div>
                      ) : (
                        <button onClick={() => requestDelete(entry.id)} aria-label="Supprimer" className="flex-shrink-0">
                          <Trash2 className="w-3.5 h-3.5" style={{ color: '#8083a9' }} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div>
                <p className="stat-label mb-2">Tendance sur 7 jours (calories)</p>
                <div className="flex items-end gap-1.5 h-20">
                  {trend.map(t => {
                    const heightPct = Math.max(4, Math.round((t.calories / maxTrendValue) * 100));
                    const isSelected = t.date === selectedDate;
                    return (
                      <button key={t.date} onClick={() => setSelectedDate(t.date)} className="flex-1 flex flex-col items-center justify-end h-full gap-1" aria-label={`Voir le ${t.date}`}>
                        <div className="w-full rounded-t-md transition-all" style={{
                          height: `${heightPct}%`,
                          background: isSelected ? '#4de8ff' : t.calories > 0 ? 'rgba(0,200,255,0.35)' : 'rgba(255,255,255,0.06)',
                          minHeight: '4px',
                        }} />
                        <span className="text-xs" style={{ color: isSelected ? '#4de8ff' : '#8083a9' }}>
                          {new Date(t.date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'narrow' })}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs mt-1" style={{ color: '#8d90ad' }}>Ligne de reference : objectif de {Math.round(dailyCalories)} kcal/jour.</p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}