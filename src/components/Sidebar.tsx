import { useConfirm } from '../context/ConfirmContext';
import { useEffect, useState } from 'react';
import {
  Dumbbell, LayoutDashboard, Apple, TrendingUp, Settings,
  LogOut, ChartBar as BarChart3, Ruler, Zap, Download,
  Trophy, X, User, Layers, PlayCircle, Waves, MoreHorizontal, Moon, HelpCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { cheminPublic, LOGO } from '../lib/chemins';

export type View = 'dashboard' | 'program' | 'workout' | 'guided' | 'mobility' | 'recovery' | 'nutrition' | 'progress' | 'charts' | 'measurements' | 'builder' | 'export' | 'achievements' | 'profile' | 'settings';

type NavItem = { id: View; label: string; icon: typeof LayoutDashboard };

// Navigation regroupée par usage, comme sur la maquette validée : le tableau
// de bord seul en tête, puis Entraînement, Suivi et Atelier.
const NAV_GROUPS: { titre: string | null; items: NavItem[] }[] = [
  { titre: null, items: [{ id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard }] },
  {
    titre: 'Entraînement',
    items: [
      { id: 'program',  label: 'Programme',     icon: Dumbbell },
      { id: 'guided',   label: 'Séance guidée', icon: PlayCircle },
      { id: 'workout',  label: 'Entraînements', icon: Zap },
      { id: 'mobility', label: 'Mobilité',      icon: Waves },
    ],
  },
  {
    titre: 'Suivi',
    items: [
      { id: 'recovery',     label: 'Récupération', icon: Moon },
      { id: 'progress',     label: 'Progression', icon: TrendingUp },
      { id: 'charts',       label: 'Graphiques',  icon: BarChart3 },
      { id: 'measurements', label: 'Mesures',     icon: Ruler },
      { id: 'achievements', label: 'Succès',      icon: Trophy },
      { id: 'nutrition',    label: 'Nutrition',   icon: Apple },
    ],
  },
  {
    titre: 'Atelier',
    items: [
      { id: 'builder',  label: 'Créer ou générer', icon: Layers },
      { id: 'profile',  label: 'Mon profil',       icon: User },
      { id: 'export',   label: 'Export',           icon: Download },
      { id: 'settings', label: 'Paramètres',       icon: Settings },
    ],
  },
];

const BARRE_BAS: { id: View | 'plus'; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Accueil',   icon: LayoutDashboard },
  { id: 'program',   label: 'Programme', icon: Dumbbell },
  { id: 'guided',    label: 'Séance',    icon: PlayCircle },
  { id: 'progress',  label: 'Progrès',   icon: TrendingUp },
  { id: 'plus',      label: 'Plus',      icon: MoreHorizontal },
];

const NIVEAUX: Record<string, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

interface SidebarProps {
  activeView: View;
  onViewChange: (view: View) => void;
  onAide?: () => void;
}

function Logo({ size }: { size: number }) {
  return (
    <div className="flex items-center justify-center overflow-hidden flex-shrink-0"
      style={{ width: size, height: size, borderRadius: 6, border: '1px solid #6a4c20', boxShadow: '0 0 14px rgba(0,200,255,0.18)' }}>
      <img src={cheminPublic(LOGO)} alt="Spartan" className="w-full h-full object-cover" />
    </div>
  );
}

export default function Sidebar({ activeView, onViewChange, onAide }: SidebarProps) {
  const { user, signOut } = useAuth();
  const demanderConfirmation = useConfirm();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Sur téléphone, le menu fermé est hors écran : on le rend inerte pour
  // que la tabulation ne s'y perde pas.
  const [estBureau, setEstBureau] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const maj = () => setEstBureau(mq.matches);
    mq.addEventListener('change', maj);
    return () => mq.removeEventListener('change', maj);
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [mobileOpen]);
  const [profil, setProfil] = useState<{ nom: string; niveau: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    let annule = false;
    supabase.from('profiles').select('full_name, sport_level').eq('id', user.id).maybeSingle()
      .then(({ data }) => {
        if (annule || !data) return;
        setProfil({ nom: data.full_name || 'Spartiate', niveau: NIVEAUX[data.sport_level] ?? '' });
      });
    return () => { annule = true; };
  }, [user]);

  const handleSignOut = async () => {
    if (await demanderConfirmation({ message: 'Se déconnecter de Spartan ?', titre: 'Déconnexion', confirmer: 'Se déconnecter' })) signOut();
  };

  const handleNav = (view: View) => {
    onViewChange(view);
    setMobileOpen(false);
  };

  const nom = profil?.nom ?? 'Spartiate';

  return (
    <>
      {/* En-tête mobile */}
      <div className="barre-haut md:hidden fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-3"
        style={{ background: 'rgba(12,14,21,0.96)', backdropFilter: 'blur(20px)', borderBottom: '1px solid #1a1f2d', paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <div className="flex items-center gap-3">
          <Logo size={32} />
          <span className="font-display" style={{ font: '800 16px Cinzel, serif', letterSpacing: '0.12em', color: '#f0f2fa' }}>SPARTAN</span>
        </div>
        {mobileOpen ? (
          <button onClick={() => setMobileOpen(false)} className="hud-icon-btn" style={{ width: 40, height: 40 }} aria-label="Fermer le menu">
            <X className="w-5 h-5" />
          </button>
        ) : onAide && (
          <button onClick={onAide} data-tuto="aide" className="hud-icon-btn" style={{ width: 40, height: 40 }} aria-label="Tutoriels" title="Tutoriels">
            <HelpCircle className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Barre du bas (téléphone) : les écrans du quotidien à portée de pouce.
          « Plus » ouvre le menu complet. Avant, tout passait par un menu en
          haut à droite, la zone la plus dure à atteindre d'une main. */}
      <nav className="barre-bas md:hidden fixed bottom-0 left-0 right-0 z-[60] flex items-stretch justify-around"
        style={{ background: 'rgba(12,14,21,0.97)', backdropFilter: 'blur(20px)', borderTop: '1px solid #1a1f2d', paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Navigation rapide">
        {BARRE_BAS.map(({ id, label, icon: Icon }) => {
          const actif = id === 'plus' ? mobileOpen : activeView === id && !mobileOpen;
          const seance = id === 'guided';
          return (
            <button
              key={id}
              onClick={() => (id === 'plus' ? setMobileOpen(o => !o) : handleNav(id))}
              aria-current={actif && id !== 'plus' ? 'page' : undefined}
              aria-expanded={id === 'plus' ? mobileOpen : undefined}
              className="flex-1 flex flex-col items-center justify-center gap-1 pt-2 pb-1.5"
              style={{ minHeight: 58, color: actif ? '#4de8ff' : '#a4a7c2' }}
            >
              <span className="flex items-center justify-center" style={seance
                ? { width: 40, height: 28, borderRadius: 14, background: actif ? '#00c8ff' : '#123a48', color: actif ? '#04121a' : '#4de8ff' }
                : undefined}>
                <Icon className="w-5 h-5" />
              </span>
              <span className="text-xs font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40"
          style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        inert={!estBureau && !mobileOpen}
        className={`w-64 flex flex-col fixed md:sticky md:top-0 md:h-screen inset-y-0 left-0 z-50 pb-nav md:pb-0 transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        style={{ background: '#0c0e15', borderRight: '1px solid #1a1f2d' }}>

        <div className="flex items-center gap-3 px-5 pt-6 pb-5">
          <Logo size={38} />
          <div>
            <p className="m-0" style={{ font: '800 18px Cinzel, serif', letterSpacing: '0.12em', color: '#f0f2fa' }}>SPARTAN</p>
            <p className="m-0 mt-0.5 text-xs font-medium" style={{ color: '#8d90ad' }}>Forge ton corps</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 flex flex-col gap-4 scrollbar-thin" aria-label="Navigation principale">
          {NAV_GROUPS.map(groupe => (
            <div key={groupe.titre ?? 'accueil'} className="flex flex-col gap-0.5">
              {groupe.titre && <p className="hud-lbl px-3 pb-1.5" style={{ color: '#a07840' }}>{groupe.titre}</p>}
              {groupe.items.map(({ id, label, icon: Icon }) => {
                const actif = activeView === id;
                return (
                  <button
                    key={id}
                    onClick={() => handleNav(id)}
                    aria-current={actif ? 'page' : undefined}
                    className="w-full flex items-center gap-2.5 px-3 py-3 rounded text-sm font-medium text-left transition-colors"
                    style={actif
                      ? { background: '#161b27', color: '#f0f2fa', boxShadow: 'inset 2px 0 0 #4de8ff' }
                      : { color: '#a4a7c2' }}
                    onMouseEnter={e => { if (!actif) { e.currentTarget.style.background = '#161b27'; e.currentTarget.style.color = '#f0f2fa'; } }}
                    onMouseLeave={e => { if (!actif) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#a4a7c2'; } }}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" style={{ color: actif ? '#4de8ff' : undefined }} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 px-4 py-3.5" style={{ borderTop: '1px solid #1a1f2d' }}>
          <div className="flex items-center justify-center flex-shrink-0"
            style={{ width: 34, height: 34, borderRadius: '50%', background: '#161b27', border: '1px solid #6a4c20', font: '700 13px Cinzel, serif', color: '#e0c080' }}
            aria-hidden="true">
            {nom.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="m-0 text-sm font-semibold truncate" style={{ color: '#f0f2fa' }}>{nom}</p>
            {profil?.niveau && <p className="m-0 mt-0.5 text-xs" style={{ color: '#8d90ad' }}>{profil.niveau}</p>}
          </div>
          {onAide && (
            <button onClick={onAide} data-tuto="aide" className="hud-icon-btn" style={{ width: 44, height: 44 }} aria-label="Tutoriels" title="Tutoriels">
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          <button onClick={handleSignOut} className="hud-icon-btn" style={{ width: 44, height: 44 }} aria-label="Se déconnecter" title="Se déconnecter">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>
    </>
  );
}
