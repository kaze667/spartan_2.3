import { useId } from 'react';

// Frise de méandre grec bronze, ornement validé en maquette. Purement
// décorative : masquée aux lecteurs d'écran.
export function Meander({ height = 14 }: { height?: number }) {
  const id = useId().replace(/:/g, '');
  const w = height * 2;
  const k = height / 14;
  return (
    <svg width="100%" height={height} aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <pattern id={`mea${id}`} width={w} height={height} patternUnits="userSpaceOnUse">
          <path
            d={`M0 ${13 * k} H${14 * k} V${3 * k} H${6 * k} V${9 * k} H${10 * k} M${14 * k} ${13 * k} H${28 * k} V${3 * k} H${20 * k} V${9 * k} H${24 * k}`}
            fill="none" stroke="#3a3220" strokeWidth={1.5}
          />
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#mea${id})`} />
    </svg>
  );
}

// Quatre angles bronze posés sur un panneau en position relative.
export function HudCorners() {
  return (
    <>
      <span className="hud-corner" style={{ top: -1, left: -1, borderWidth: '2px 0 0 2px' }} aria-hidden="true" />
      <span className="hud-corner" style={{ top: -1, right: -1, borderWidth: '2px 2px 0 0' }} aria-hidden="true" />
      <span className="hud-corner" style={{ bottom: -1, left: -1, borderWidth: '0 0 2px 2px' }} aria-hidden="true" />
      <span className="hud-corner" style={{ bottom: -1, right: -1, borderWidth: '0 2px 2px 0' }} aria-hidden="true" />
    </>
  );
}

// Anneau "bouclier" : cercle bronze pointillé, jauge cyan, pointe de lance
// ou texte au centre. value et max sont des nombres (ex. 2 séances sur 3).
export function ShieldRing({ value, max, size = 84, label, center }: { value: number; max: number; size?: number; label: string; center?: string }) {
  const r = 29;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 84 84" role="img" aria-label={label} style={{ flexShrink: 0 }}>
      <circle cx="42" cy="42" r="40" fill="#0f1119" stroke="#3a3220" strokeWidth="1.5" />
      <circle cx="42" cy="42" r="36" fill="none" stroke="#6a4c20" strokeWidth="1" strokeDasharray="2 4" />
      <circle cx="42" cy="42" r={r} fill="none" stroke="#1c2233" strokeWidth="6" />
      <circle cx="42" cy="42" r={r} fill="none" stroke="#00c8ff" strokeWidth="6"
        strokeDasharray={`${(c * pct).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 42 42)" />
      {center
        ? <text x="42" y="50" textAnchor="middle" fontFamily="Rajdhani, Inter, sans-serif" fontWeight="700" fontSize="22" fill="#f0f2fa">{center}</text>
        : <path d="M42 22 L48 36 L42 33 L36 36 Z" fill="#c8a060" />}
    </svg>
  );
}
