import { useEffect, useRef } from 'react';

// Sons de la séance guidée, pour un téléphone posé loin : bips de tempo
// pendant une série, annonces à voix haute pendant le repos. Tout passe
// par le navigateur (Web Audio, synthèse vocale), sans fichier à charger.

export type Tempo = 'aucun' | '2-0-1' | '3-0-1' | '4-0-1';
export const TEMPOS: { v: Tempo; label: string; aide: string }[] = [
  { v: 'aucun', label: 'Sans', aide: 'Pas de bips pendant la série' },
  { v: '2-0-1', label: '2-0-1', aide: 'Descente en 2 s, remontée en 1 s' },
  { v: '3-0-1', label: '3-0-1', aide: 'Descente en 3 s, remontée en 1 s' },
  { v: '4-0-1', label: '4-0-1', aide: 'Descente en 4 s, remontée en 1 s' },
];

export interface PrefsSon { voix: boolean; tempo: Tempo }
const CLE = 'spartan_sons_v1';

export function lirePrefsSon(): PrefsSon {
  try {
    const p = JSON.parse(localStorage.getItem(CLE) ?? '{}') as Partial<PrefsSon>;
    return { voix: p.voix ?? true, tempo: TEMPOS.some(t => t.v === p.tempo) ? p.tempo! : 'aucun' };
  } catch { return { voix: true, tempo: 'aucun' }; }
}

export function ecrirePrefsSon(p: PrefsSon): void {
  try { localStorage.setItem(CLE, JSON.stringify(p)); } catch { /* navigation privée */ }
}

/** Durées d'un cycle de tempo en secondes : descente, pause, remontée. */
export function cycleTempo(t: Tempo): [number, number, number] | null {
  if (t === 'aucun') return null;
  const [d, p, r] = t.split('-').map(Number);
  return [d, p, r];
}

let contexte: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!contexte || contexte.state === 'closed') contexte = new Ctx();
    if (contexte.state === 'suspended') void contexte.resume();
    return contexte;
  } catch { return null; }
}

/** Bip court : grave au début de la descente, aigu au début de la remontée. */
export function bipTempo(aigu: boolean): void {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = aigu ? 1046 : 523;
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.1);
}

/** Bips de tempo tant que `actif` est vrai. */
export function useMetronome(actif: boolean, tempo: Tempo): void {
  const timer = useRef<number | null>(null);
  useEffect(() => {
    const cycle = cycleTempo(tempo);
    if (!actif || !cycle) return;
    const [d, p, r] = cycle;
    const etapes: { duree: number; aigu: boolean | null }[] = [{ duree: d, aigu: false }];
    if (p > 0) etapes.push({ duree: p, aigu: null });
    etapes.push({ duree: r, aigu: true });
    let i = 0;
    const suivant = () => {
      const e = etapes[i % etapes.length];
      if (e.aigu !== null) bipTempo(e.aigu);
      i++;
      timer.current = window.setTimeout(suivant, e.duree * 1000);
    };
    // Une seconde pour se mettre en place avant le premier bip.
    timer.current = window.setTimeout(suivant, 1000);
    return () => { if (timer.current !== null) clearTimeout(timer.current); };
  }, [actif, tempo]);
}

/** Lit une phrase à voix haute, en français, en coupant la précédente. */
export function annoncer(texte: string): void {
  try {
    if (!('speechSynthesis' in window)) return;
    const s = window.speechSynthesis;
    s.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = 'fr-FR';
    u.rate = 1.05;
    const voix = s.getVoices().find(v => v.lang?.toLowerCase().startsWith('fr'));
    if (voix) u.voice = voix;
    s.speak(u);
  } catch { /* synthèse vocale absente : rien */ }
}

export const voixDisponible = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;
