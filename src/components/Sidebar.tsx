import { useState } from 'react';
import {
  Dumbbell, LayoutDashboard, Apple, TrendingUp, Settings,
  LogOut, ChartBar as BarChart3, Ruler, Zap, Download,
  Trophy, Menu, X, User, Layers, Sword, PlayCircle, Waves,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export type View = 'dashboard' | 'program' | 'workout' | 'guided' | 'mobility' | 'nutrition' | 'progress' | 'charts' | 'measurements' | 'builder' | 'export' | 'achievements' | 'profile' | 'settings';

const NAV_ITEMS: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard',    label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'program',      label: 'Programme',       icon: Dumbbell },
  { id: 'workout',      label: 'Entraînements',   icon: Zap },
  { id: 'guided',       label: 'Séance guidée',   icon: PlayCircle },
  { id: 'mobility',     label: 'Mobilité',        icon: Waves },
  { id: 'nutrition',    label: 'Nutrition',        icon: Apple },
  { id: 'progress',     label: 'Progression',      icon: TrendingUp },
  { id: 'charts',       label: 'Graphiques',       icon: BarChart3 },
  { id: 'measurements', label: 'Mesures',          icon: Ruler },
  { id: 'achievements', label: 'Succès',           icon: Trophy },
  { id: 'builder',      label: 'Créer / Générer',  icon: Layers },
  { id: 'profile',      label: 'Mon Profil',       icon: User },
  { id: 'export',       label: 'Export',           icon: Download },
  { id: 'settings',     label: 'Paramètres',       icon: Settings },
];

interface SidebarProps {
  activeView: View;
  onViewChange: (view: View) => void;
}

export default function Sidebar({ activeView, onViewChange }: SidebarProps) {
  const { signOut } = useAuth();
  const { theme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isDark = theme === 'dark';

  const bgMain = isDark ? 'rgba(8, 9, 14, 0.93)' : 'rgba(245, 247, 250, 0.95)';
  const bgSidebar = isDark ? 'rgba(8, 9, 14, 0.88)' : 'rgba(255, 255, 255, 0.90)';
  const textColor = isDark ? '#f0f2fa' : '#0a1020';
  const mutedColor = isDark ? '#40425a' : '#8a9aaa';
  const hoverColor = isDark ? '#a0a2b8' : '#4a5a6a';
  const borderColor = isDark ? 'rgba(0,200,255,0.10)' : 'rgba(0,180,220,0.15)';

  const activeStyle = isDark
    ? {
        background: 'linear-gradient(135deg, rgba(0,200,255,0.14) 0%, rgba(0,144,192,0.08) 100%)',
        border: '1px solid rgba(0,200,255,0.30)',
        color: '#4de8ff',
        boxShadow: '0 0 16px rgba(0,200,255,0.10)',
      }
    : {
        background: 'linear-gradient(135deg, rgba(0,180,220,0.12) 0%, rgba(0,144,192,0.06) 100%)',
        border: '1px solid rgba(0,180,220,0.35)',
        color: '#0080a0',
        boxShadow: '0 0 12px rgba(0,180,220,0.08)',
      };

  const inactiveStyle = { background: 'transparent', border: '1px solid transparent', color: mutedColor };

  const handleSignOut = () => {
    if (window.confirm('Se déconnecter de Spartan ?')) {
      signOut();
    }
  };

  const handleNav = (view: View) => {
    onViewChange(view);
    setMobileOpen(false);
  };

  return (
    <>
      {/* ── Mobile header ── */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-3 border-b"
        style={{
          background: bgMain,
          backdropFilter: 'blur(20px)',
          borderColor: borderColor,
        }}>
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg overflow-hidden"
            style={{ boxShadow: '0 0 14px rgba(0,200,255,0.35)' }}>
            <img src="/IMG_1246.png" alt="Spartan" className="w-full h-full object-cover" />
          </div>
          <span className="font-black text-base tracking-wide" style={{ color: textColor }}>
            Spartan
          </span>
        </div>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-1.5 rounded-lg transition-colors"
          style={{ color: mutedColor }}
          aria-label={mobileOpen ? 'Fermer le menu de navigation' : 'Ouvrir le menu de navigation'}
          aria-expanded={mobileOpen}
          onMouseEnter={e => (e.currentTarget.style.color = '#4de8ff')}
          onMouseLeave={e => (e.currentTarget.style.color = mutedColor)}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* ── Mobile backdrop ── */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40"
          style={{ background: isDark ? 'rgba(0,0,0,0.80)' : 'rgba(0,0,0,0.40)', backdropFilter: 'blur(4px)' }}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Sidebar ── */}
      <aside
        className={`w-64 flex flex-col fixed md:relative inset-y-0 left-0 z-50 transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        style={{
          background: bgSidebar,
          backdropFilter: 'blur(28px)',
          borderRight: `1px solid ${borderColor}`,
        }}>

        {/* Logo zone */}
        <div className="px-5 py-6"
          style={{ borderBottom: borderColor }}>
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl overflow-hidden flex-shrink-0"
              style={{ boxShadow: '0 0 22px rgba(0,200,255,0.30), 0 0 8px rgba(160,120,64,0.20)' }}>
              <img src="/IMG_1246.png" alt="Spartan" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="font-black text-lg leading-tight tracking-tight" style={{ color: textColor }}>
                Spartan
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <Sword className="w-2.5 h-2.5" style={{ color: '#00c8ff' }} />
                <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: mutedColor, letterSpacing: '0.12em' }}>
                  Guerrier
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5 scrollbar-thin" aria-label="Navigation principale">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeView === id;
            return (
              <button
                key={id}
                onClick={() => handleNav(id)}
                aria-current={isActive ? 'page' : undefined}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left"
                style={isActive ? activeStyle : inactiveStyle}
                onMouseEnter={e => {
                  if (!isActive) {
                    e.currentTarget.style.color = hoverColor;
                    e.currentTarget.style.background = isDark ? 'rgba(0,200,255,0.05)' : 'rgba(0,180,220,0.08)';
                    e.currentTarget.style.borderColor = isDark ? 'rgba(0,200,255,0.12)' : 'rgba(0,180,220,0.20)';
                  }
                }}
                onMouseLeave={e => {
                  if (!isActive) {
                    e.currentTarget.style.color = mutedColor;
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.borderColor = 'transparent';
                  }
                }}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{label}</span>
                {isActive && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ background: '#00c8ff', boxShadow: '0 0 6px rgba(0,200,255,0.9)' }} />
                )}
              </button>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="px-3 py-4"
          style={{ borderTop: borderColor }}>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200"
            style={{ color: mutedColor, border: '1px solid transparent' }}
            onMouseEnter={e => {
              e.currentTarget.style.color = '#c8a060';
              e.currentTarget.style.background = isDark ? 'rgba(160,120,64,0.08)' : 'rgba(160,120,64,0.10)';
              e.currentTarget.style.borderColor = 'rgba(160,120,64,0.20)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.color = mutedColor;
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.borderColor = 'transparent';
            }}
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>
    </>
  );
}