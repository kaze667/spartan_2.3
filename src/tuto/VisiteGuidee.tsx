import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { View } from '../components/Sidebar';
import type { EtapeVisite } from './tutos';

// Visite guidée sur les vrais écrans : un voile sombre couvre la page, un
// cadre découpe la zone expliquée et une bulle donne l'explication. La
// visite change de page toute seule quand l'étape suivante en dépend.
// « Passer » (ou Échap) l'arrête à tout moment.

const CONTENEURS = 'section, form, .card, .card-steel, .card-bronze, .card-volt, .card-ember, .hud';

function visible(el: Element): boolean {
  if (el.closest('[inert]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  return r.right > 0 && r.left < window.innerWidth;
}

function trouverCible(cible: string | string[] | undefined): HTMLElement | null {
  if (!cible) return null;
  for (const c of Array.isArray(cible) ? cible : [cible]) {
    if (c.startsWith('titre:')) {
      const texte = c.slice(6).trim();
      const titres = Array.from(document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main p, main span'));
      const t = titres.find(e => e.textContent?.trim() === texte && visible(e))
        ?? titres.find(e => e.textContent?.trim().startsWith(texte) && visible(e));
      if (t) return (t.closest(CONTENEURS) as HTMLElement | null) ?? t;
    } else {
      const el = Array.from(document.querySelectorAll<HTMLElement>(c)).find(visible);
      if (el) return el;
    }
  }
  return null;
}

interface Rect { top: number; left: number; width: number; height: number }

// Avec la taille du texte agrandie, la page entière est zoomée : les
// positions mesurées sont en pixels d'écran, celles qu'on écrit sont
// multipliées par le zoom. On divise donc par le zoom.
function zoomPage(): number {
  const z = parseFloat(getComputedStyle(document.body).zoom || '1');
  return Number.isFinite(z) && z > 0 ? z : 1;
}

const MARGE = 6;

export default function VisiteGuidee({ etapes, vue, allerVers, onFin }: {
  etapes: EtapeVisite[];
  vue: View;
  allerVers: (v: View) => void;
  onFin: (terminee: boolean) => void;
}) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [pretPour, setPretPour] = useState<EtapeVisite | null>(null);
  const cibleRef = useRef<HTMLElement | null>(null);
  const bulleRef = useRef<HTMLDivElement | null>(null);
  const suivantRef = useRef<HTMLButtonElement | null>(null);
  const [hBulle, setHBulle] = useState(0);
  const etape = etapes[i];
  const pret = pretPour === etape;
  const derniere = i === etapes.length - 1;

  const mesurer = useCallback(() => {
    const el = cibleRef.current;
    if (!el || !el.isConnected) { setRect(null); return; }
    const z = zoomPage();
    const b = el.getBoundingClientRect();
    const r = { top: b.top / z, bottom: b.bottom / z, left: b.left / z, width: b.width / z };
    // Un bloc plus haut que l'écran : on n'encadre que sa partie visible.
    const top = Math.max(r.top, 8), bas = Math.min(r.bottom, window.innerHeight / z - 8);
    setRect({ top: top - MARGE, left: r.left - MARGE, width: r.width + MARGE * 2, height: Math.max(0, bas - top) + MARGE * 2 });
  }, []);

  // Changement d'étape : on va sur la bonne page, puis on attend que la
  // cible apparaisse (pages chargées à la demande, données qui arrivent).
  useEffect(() => {
    if (!etape) return;
    let fini = false;
    cibleRef.current = null;
    if (etape.vue !== vue) { allerVers(etape.vue); return; }
    const debut = Date.now();
    const essai = () => {
      if (fini) return;
      const el = trouverCible(etape.cible);
      if (el || !etape.cible || Date.now() - debut > 3000) {
        cibleRef.current = el;
        if (el) {
          const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          el.scrollIntoView({ block: 'center', behavior: reduit ? 'auto' : 'smooth' });
        }
        setTimeout(() => { if (!fini) { mesurer(); setPretPour(etape); } }, el ? 380 : 0);
        return;
      }
      setTimeout(essai, 120);
    };
    essai();
    return () => { fini = true; };
  }, [etape, vue, allerVers, mesurer]);

  useEffect(() => {
    if (!pret) return;
    window.addEventListener('resize', mesurer);
    window.addEventListener('scroll', mesurer, true);
    return () => { window.removeEventListener('resize', mesurer); window.removeEventListener('scroll', mesurer, true); };
  }, [pret, mesurer]);

  useLayoutEffect(() => {
    if (pret && bulleRef.current) setHBulle(bulleRef.current.offsetHeight);
  }, [pret, i, rect]);

  useEffect(() => { if (pret) suivantRef.current?.focus({ preventScroll: true }); }, [pret, i]);

  const suivant = useCallback(() => { if (derniere) onFin(true); else setI(n => n + 1); }, [derniere, onFin]);
  const precedent = useCallback(() => setI(n => Math.max(0, n - 1)), []);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onFin(false); }
      else if (e.key === 'ArrowRight') suivant();
      else if (e.key === 'ArrowLeft') precedent();
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [suivant, precedent, onFin]);

  if (!etape) return null;

  // Bulle sous la cible s'il y a la place, sinon au-dessus, sinon au centre.
  const zoom = zoomPage();
  const vw = window.innerWidth / zoom, vh = window.innerHeight / zoom;
  const largeur = Math.min(360, vw - 32);
  let pos: React.CSSProperties;
  if (rect && pret) {
    const gauche = Math.min(Math.max(16, rect.left + rect.width / 2 - largeur / 2), vw - largeur - 16);
    const dessous = rect.top + rect.height + 12;
    const dessus = rect.top - 12 - hBulle;
    if (dessous + hBulle < vh - 8) pos = { top: dessous, left: gauche };
    else if (dessus > 8) pos = { top: dessus, left: gauche };
    else pos = { bottom: 16 + (vw < 768 ? 64 : 0), left: gauche };
  } else {
    pos = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  }

  return (
    <div className="fixed inset-0" style={{ zIndex: 100 }} data-visite-guidee>
      {/* Voile : il bloque les clics sur la page pendant la visite. */}
      <div className="absolute inset-0" style={{ background: rect && pret ? 'transparent' : 'rgba(4,6,12,0.78)' }} onClick={e => e.stopPropagation()} />
      {rect && pret && (
        <div aria-hidden="true" className="absolute pointer-events-none" style={{
          top: rect.top, left: rect.left, width: rect.width, height: rect.height,
          borderRadius: 8, border: '2px solid #4de8ff',
          boxShadow: '0 0 0 9999px rgba(4,6,12,0.78), 0 0 18px rgba(77,232,255,0.35)',
          transition: 'top .25s, left .25s, width .25s, height .25s',
        }} />
      )}
      <div
        ref={bulleRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="visite-titre"
        aria-describedby="visite-texte"
        className="absolute flex flex-col gap-3 p-4 rounded"
        style={{ ...pos, width: largeur, background: '#10131c', border: '1px solid #6a4c20', boxShadow: '0 12px 40px rgba(0,0,0,0.6)', visibility: pret ? 'visible' : 'hidden' }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="visite-titre" className="font-display m-0" style={{ fontSize: 19, color: '#f0f2fa' }}>{etape.titre}</h2>
          <span className="text-xs flex-shrink-0" style={{ color: '#8d90ad' }}>{i + 1} / {etapes.length}</span>
        </div>
        <p id="visite-texte" className="m-0 text-sm" style={{ color: '#c0c2d8', lineHeight: 1.5 }}>{etape.texte}</p>
        <div className="flex items-center gap-2 mt-1">
          <button onClick={() => onFin(false)} className="text-sm mr-auto" style={{ color: '#a4a7c2', minHeight: 40, padding: '0 4px' }}>
            Passer
          </button>
          {i > 0 && (
            <button onClick={precedent} className="hud-btn-ghost" style={{ padding: '9px 14px', fontSize: 14 }}>Précédent</button>
          )}
          <button ref={suivantRef} onClick={suivant} className="hud-btn-bronze" style={{ padding: '9px 16px', fontSize: 14 }}>
            {derniere ? 'Terminer' : 'Suivant'}
          </button>
        </div>
      </div>
    </div>
  );
}
