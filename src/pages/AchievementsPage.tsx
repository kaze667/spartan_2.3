import { useEffect, useState, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Trophy, Flame, Target, Star, Zap, TrendingUp, Award, CircleAlert as AlertCircle, Heart, ChefHat, BookOpen, Medal, Dumbbell, Sparkles, Droplets, Ruler } from 'lucide-react';
import { PR_BADGE_PREFIX } from '../lib/achievements';

interface Badge {
  id: string;
  badge_type: string;
  badge_name: string;
  badge_description: string;
  earned_at: string;
}

interface Streak {
  current_streak: number;
  longest_streak: number;
  last_workout_date: string;
}

const TOUS_BADGES = [
  { type: 'first_workout', nom: 'Premier Pas', description: 'Complétez votre premier entraînement', Icone: Zap, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.10)' },
  { type: 'streak_3', nom: 'Régulier', description: '3 jours consécutifs d\'entraînement', Icone: Flame, couleur: '#e0c080', bg: 'rgba(224,192,128,0.08)', border: 'rgba(224,192,128,0.25)' },
  { type: 'streak_7', nom: 'Semaine Parfaite', description: '7 jours consécutifs', Icone: Flame, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.14)' },
  { type: 'streak_30', nom: 'Inarrêtable', description: '30 jours consécutifs', Icone: Flame, couleur: '#c8a060', bg: 'rgba(160,120,64,0.10)', border: 'rgba(160,120,64,0.32)' },
  { type: 'streak_60', nom: 'Deux Mois de Suite', description: '60 jours consécutifs', Icone: Flame, couleur: '#ff6090', bg: 'rgba(255,96,144,0.08)', border: 'rgba(255,96,144,0.28)' },
  { type: 'streak_100', nom: 'Centurion', description: '100 jours consécutifs', Icone: Medal, couleur: '#e0c080', bg: 'rgba(224,192,128,0.10)', border: 'rgba(224,192,128,0.35)' },
  { type: 'workouts_10', nom: 'Dixième', description: '10 entraînements complétés', Icone: Target, couleur: '#c8a060', bg: 'rgba(160,120,64,0.08)', border: 'rgba(160,120,64,0.22)' },
  { type: 'workouts_50', nom: 'Vétéran', description: '50 entraînements complétés', Icone: Target, couleur: '#a07840', bg: 'rgba(160,120,64,0.14)', border: 'rgba(160,120,64,0.40)' },
  { type: 'workouts_100', nom: 'Cent Séances', description: '100 entraînements complétés', Icone: Dumbbell, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.16)' },
  { type: 'workouts_200', nom: 'Légende de la Salle', description: '200 entraînements complétés', Icone: Trophy, couleur: '#e0c080', bg: 'rgba(224,192,128,0.10)', border: 'rgba(224,192,128,0.35)' },
  { type: 'weight_milestone', nom: 'Objectif Poids', description: 'Atteignez votre poids cible', Icone: TrendingUp, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.10)' },
  { type: 'measurements_5', nom: 'Précis', description: '5 prises de mesures enregistrées', Icone: Star, couleur: '#c8a060', bg: 'rgba(160,120,64,0.08)', border: 'rgba(160,120,64,0.30)' },
  { type: 'first_measurement', nom: 'Point de Départ', description: 'Enregistrez votre première mesure corporelle', Icone: Ruler, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.10)' },
  { type: 'weight_logged_20', nom: 'Suivi de Précision', description: '20 pesées enregistrées', Icone: Star, couleur: '#a07840', bg: 'rgba(160,120,64,0.14)', border: 'rgba(160,120,64,0.38)' },
  { type: 'program_complete', nom: 'Programme Terminé', description: 'Complétez un programme de 8 semaines', Icone: Trophy, couleur: '#e0c080', bg: 'rgba(224,192,128,0.08)', border: 'rgba(224,192,128,0.30)' },
  { type: 'first_program', nom: 'Sur Mesure', description: 'Créez votre premier programme', Icone: Sparkles, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.10)' },
  { type: 'programs_created_5', nom: 'Architecte', description: '5 versions de programme générées', Icone: Sparkles, couleur: '#c8a060', bg: 'rgba(160,120,64,0.08)', border: 'rgba(160,120,64,0.28)' },
  { type: 'all_exercises', nom: 'Polyvalent', description: 'Entraînez 15 exercices différents', Icone: Award, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.10)' },
  { type: 'all_exercises_30', nom: 'Encyclopédie Vivante', description: '30 exercices différents entraînés', Icone: Award, couleur: '#e0c080', bg: 'rgba(224,192,128,0.10)', border: 'rgba(224,192,128,0.32)' },
  { type: 'recipes_favorited_5', nom: 'Gourmet', description: '5 recettes ajoutées en favoris', Icone: Heart, couleur: '#ff6090', bg: 'rgba(255,96,144,0.08)', border: 'rgba(255,96,144,0.25)' },
  { type: 'recipes_favorited_15', nom: 'Cordon Bleu', description: '15 recettes ajoutées en favoris', Icone: Heart, couleur: '#e0708a', bg: 'rgba(255,96,144,0.14)', border: 'rgba(255,96,144,0.38)' },
  { type: 'meals_logged_10', nom: 'Chef Cuisinier', description: '10 repas enregistrés dans le journal alimentaire', Icone: ChefHat, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.14)' },
  { type: 'meals_logged_50', nom: 'Discipline Alimentaire', description: '50 repas enregistrés dans le journal', Icone: ChefHat, couleur: '#c8a060', bg: 'rgba(160,120,64,0.10)', border: 'rgba(160,120,64,0.30)' },
  { type: 'journal_streak_7', nom: 'Journal Assidu', description: '7 jours consécutifs de journal alimentaire rempli', Icone: BookOpen, couleur: '#c8a060', bg: 'rgba(160,120,64,0.08)', border: 'rgba(160,120,64,0.28)' },
  { type: 'hydration_streak_7', nom: 'Bien Hydraté', description: "7 jours consécutifs à l'objectif d'hydratation", Icone: Droplets, couleur: '#4de8ff', bg: 'rgba(0,200,255,0.06)', border: 'rgba(0,200,255,0.16)' },
] as const;

export default function AchievementsPage() {
  const { user } = useAuth();
  const [badges, setBadges] = useState<Badge[]>([]);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');

  const charger = useCallback(async () => {
    if (!user) return;
    setErreur('');
    try {
      const [{ data: badgesData, error: e1 }, { data: streakData, error: e2 }] = await Promise.all([
        supabase.from('achievements').select('*').eq('user_id', user.id).order('earned_at', { ascending: false }),
        supabase.from('workout_streaks').select('*').eq('user_id', user.id).maybeSingle(),
      ]);
      if (e1 || e2) throw new Error();
      setBadges(badgesData ?? []);
      setStreak(streakData);
    } catch {
      setErreur('Impossible de charger les badges.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  const typesObtenus = useMemo(() => new Set(badges.map(b => b.badge_type)), [badges]);
  // PR badges are per-exercise and open-ended (see achievements.ts) — they
  // don't belong to the fixed TOUS_BADGES catalogue, so they're excluded
  // from that progress ratio and shown in their own section instead.
  const recordsPersonnels = useMemo(
    () => badges.filter(b => b.badge_type.startsWith(PR_BADGE_PREFIX)),
    [badges],
  );
  const badgesCatalogue = useMemo(
    () => badges.filter(b => !b.badge_type.startsWith(PR_BADGE_PREFIX)),
    [badges],
  );
  const nbObtenu = badgesCatalogue.length;
  const pctProgression = Math.round((nbObtenu / TOUS_BADGES.length) * 100);

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>
        Badges et succès
      </h1>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
        </div>
      )}

      {/* Stats streak + badges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading ? (
          [1,2,3].map(k => <div key={k} className="card animate-pulse h-28" />)
        ) : (
          <>
            <div className="card-ember">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-lg" style={{ background: 'rgba(0,200,255,0.10)' }}>
                  <Trophy className="w-5 h-5" style={{ color: '#4de8ff' }} />
                </div>
              </div>
              <p className="stat-label">Badges obtenus</p>
              <p className="stat-value mt-1" style={{ color: '#4de8ff' }}>{nbObtenu}<span className="text-lg font-normal" style={{ color: '#40425a' }}>/{TOUS_BADGES.length}</span></p>
            </div>
            <div className="card-steel">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-lg" style={{ background: 'rgba(160,120,64,0.10)' }}>
                  <Flame className="w-5 h-5" style={{ color: '#c8a060' }} />
                </div>
              </div>
              <p className="stat-label">Série actuelle</p>
              <p className="stat-value mt-1" style={{ color: '#c8a060' }}>{streak?.current_streak || 0}<span className="text-base font-normal" style={{ color: '#40425a' }}> jours</span></p>
            </div>
            <div className="card">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)' }}>
                  <Star className="w-5 h-5" style={{ color: '#e0c080' }} />
                </div>
              </div>
              <p className="stat-label">Meilleure série</p>
              <p className="stat-value mt-1" style={{ color: '#f0f2fa' }}>{streak?.longest_streak || 0}<span className="text-base font-normal" style={{ color: '#40425a' }}> jours</span></p>
            </div>
          </>
        )}
      </div>

      {/* Barre de progression */}
      <div className="card">
        <div className="flex justify-between text-sm mb-3">
          <span style={{ color: '#a0a2b8' }}>Progression globale</span>
          <span className="font-bold" style={{ color: '#4de8ff' }}>{pctProgression}%</span>
        </div>
        <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pctProgression}%`, background: 'linear-gradient(90deg, #00c8ff, #c8a060)' }} />
        </div>
      </div>

      {/* Records personnels — famille de badges dynamique, un par exercice */}
      {!loading && recordsPersonnels.length > 0 && (
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <Medal className="w-4 h-4" style={{ color: '#c8a060' }} />
            <p className="text-sm font-bold" style={{ color: '#c0c2d8' }}>
              Records personnels <span style={{ color: '#40425a' }}>({recordsPersonnels.length})</span>
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {recordsPersonnels.map(badge => (
              <div key={badge.id} className="flex items-center gap-2.5 p-2.5 rounded-lg" style={{ background: 'rgba(160,120,64,0.08)', border: '1px solid rgba(160,120,64,0.22)' }}>
                <Medal className="w-4 h-4 flex-shrink-0" style={{ color: '#c8a060' }} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate" style={{ color: '#d8daf0' }}>{badge.badge_name}</p>
                  <p className="text-xs" style={{ color: '#40425a' }}>{new Date(badge.earned_at).toLocaleDateString('fr-FR')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grille badges */}
      {!loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TOUS_BADGES.map(badge => {
            const obtenu = typesObtenus.has(badge.type);
            const Icone = badge.Icone;
            const donneeBadge = badges.find(b => b.badge_type === badge.type);

            return (
              <div key={badge.type} className="rounded-xl p-4 transition-all duration-200"
                style={{
                  background: obtenu ? badge.bg : 'rgba(255,255,255,0.02)',
                  border: `1px solid ${obtenu ? badge.border : 'rgba(255,255,255,0.06)'}`,
                  opacity: obtenu ? 1 : 0.45,
                }}>
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl flex-shrink-0"
                    style={{ background: obtenu ? badge.bg : 'rgba(255,255,255,0.04)', border: `1px solid ${obtenu ? badge.border : 'rgba(255,255,255,0.06)'}` }}>
                    <Icone className="w-5 h-5" style={{ color: obtenu ? badge.couleur : '#505070' }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold" style={{ color: obtenu ? '#d8daf0' : '#40425a' }}>{badge.nom}</p>
                    <p className="text-xs mt-0.5" style={{ color: obtenu ? '#a0a2b8' : '#304050' }}>{badge.description}</p>
                    {obtenu && donneeBadge && (
                      <p className="text-xs mt-1.5" style={{ color: '#40425a' }}>
                        Obtenu le {new Date(donneeBadge.earned_at).toLocaleDateString('fr-FR')}
                      </p>
                    )}
                  </div>
                  {obtenu && (
                    <Star className="w-4 h-4 flex-shrink-0" style={{ color: badge.couleur, fill: badge.couleur }} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && badges.length === 0 && !erreur && (
        <div className="flex items-center gap-3 p-4 rounded-xl text-sm" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
          <AlertCircle className="w-4 h-4" />
          Commencez à vous entraîner pour débloquer des badges !
        </div>
      )}
    </div>
  );
}