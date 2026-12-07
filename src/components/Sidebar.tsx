import { useEffect, useState } from 'react';
import {
  Dumbbell, LayoutDashboard, Apple, TrendingUp, Settings,
  LogOut, ChartBar as BarChart3, Ruler, Zap, Download,
  Trophy, Menu, X, User, Layers, PlayCircle, Waves,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { cheminPublic, LOGO } from '../lib/chemins';

export type View = 'dashboard' | 'program' | 'workout' | 'guided' | 'mobility' | 'nutrition' | 'progress' | 'charts' | 'measurements' | 'builder' | 'export' | 'achievements' | 'profile' | 'settings';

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

const NIVEAUX: Record<string, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

interface SidebarProps {
  activeView: View;
  onViewChange: (view: View) => void;
}

function Logo({ size }: { size: number }) {
  return (
    <div className="flex items-center justify-center overflow-hidden flex-shrink-0"
      style={{ width: size, height: size, borderRadius: 6, border: '1px solid #6a4c20', boxShadow: '0 0 14px rgba(0,200,255,0.18)' }}>
      <img src={cheminPublic(LOGO)} alt="Spartan" className="w-full h-full object-cover" />
    </div>
  );
}

export default function Sidebar({ activeView, onViewChange }: SidebarProps) {
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profil, setProfil] = useState<{ nom: string; niveau: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    let annule = false;
    supabase.from('profiles').select('full_name, sport_level').eq('id', user.id).maybeSingle()
      .then(({ data }) => {
        if (annule || !data) return;
        setProfil({ nom: data.full_name || 'Guerrier', niveau: NIVEAUX[data.sport_level] ?? '' });
      });
    return () => { annule = true; };
  }, [user]);

  const handleSignOut = () => {
    if (window.confirm('Se déconnecter de Spartan ?')) signOut();
  };

  const handleNav = (view: View) => {
    onViewChange(view);
    setMobileOpen(false);
  };

  const nom = profil?.nom ?? 'Guerrier';

  return (
    <>
      {/* En-tête mobile */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-3"
        style={{ background: 'rgba(12,14,21,0.96)', backdropFilter: 'blur(20px)', borderBottom: '1px solid #1a1f2d' }}>
        <div className="flex items-center gap-3">
          <Logo size={32} />
          <span className="font-display" style={{ font: '800 16px Cinzel, serif', letterSpacing: '0.12em', color: '#f0f2fa' }}>SPARTAN</span>
        </div>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="hud-icon-btn"
          style={{ width: 40, height: 40 }}
          aria-label={mobileOpen ? 'Fermer le menu de navigation' : 'Ouvrir le menu de navigation'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40"
          style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`w-64 flex flex-col fixed md:sticky md:top-0 md:h-screen inset-y-0 left-0 z-50 transition-transform duration-300 ${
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
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-sm font-medium text-left transition-colors"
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
          <button onClick={handleSignOut} className="hud-icon-btn" style={{ width: 36, height: 36 }} aria-label="Se déconnecter" title="Se déconnecter">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>
    </>
  );
}
