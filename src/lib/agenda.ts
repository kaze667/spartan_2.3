import type { Semaine } from './programTemplates';
import { findTodaysSession } from './workoutIntegration';

// ─────────────────────────────────────────────────────────────────────────────
// Export des séances du programme au format iCalendar (.ics), importable dans
// Google Agenda, Apple Calendrier ou Outlook. Les heures sont « flottantes »
// (sans fuseau) : l'agenda les place à l'heure locale de la personne.
// Chaque séance a un identifiant stable : réimporter après une modification
// du programme met à jour les séances au lieu de les doubler (selon l'agenda).
// ─────────────────────────────────────────────────────────────────────────────

function deuxChiffres(n: number): string {
  return String(n).padStart(2, '0');
}

function dateIcs(d: Date): string {
  return `${d.getFullYear()}${deuxChiffres(d.getMonth() + 1)}${deuxChiffres(d.getDate())}T${deuxChiffres(d.getHours())}${deuxChiffres(d.getMinutes())}00`;
}

function echapper(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Coupe les lignes trop longues (75 octets max par ligne selon la norme). */
function plier(ligne: string): string {
  const octets = new TextEncoder();
  if (octets.encode(ligne).length <= 75) return ligne;
  const morceaux: string[] = [];
  let courant = '';
  for (const c of ligne) {
    if (octets.encode(courant + c).length > (morceaux.length === 0 ? 75 : 74)) {
      morceaux.push(courant);
      courant = c;
    } else {
      courant += c;
    }
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

export interface OptionsAgenda {
  weeks: Semaine[];
  durationWeeks: number;
  createdAt: string;
  /** Heure de début, « HH:MM ». */
  heure: string;
  /** Premier jour exporté (aujourd'hui par défaut). */
  depuis?: Date;
  programmeId?: string;
}

export function genererIcs({ weeks, durationWeeks, createdAt, heure, depuis = new Date(), programmeId = 'spartan' }: OptionsAgenda): { ics: string; nombre: number } {
  const [h, m] = heure.split(':').map(n => parseInt(n, 10));
  const creation = new Date(createdAt);
  // Dernier jour exporté : la veille du jour où la semaine suivant la
  // dernière commencerait (le programme ne déborde pas).
  const fin = new Date(creation.getFullYear(), creation.getMonth(), creation.getDate());
  fin.setDate(fin.getDate() + Math.max(durationWeeks, 1) * 7);

  const jour = new Date(depuis.getFullYear(), depuis.getMonth(), depuis.getDate());
  const maintenant = new Date();
  const horodatage = `${maintenant.getUTCFullYear()}${deuxChiffres(maintenant.getUTCMonth() + 1)}${deuxChiffres(maintenant.getUTCDate())}T${deuxChiffres(maintenant.getUTCHours())}${deuxChiffres(maintenant.getUTCMinutes())}00Z`;

  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Spartan//Programme//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Spartan'];
  let nombre = 0;
  while (jour < fin) {
    const midi = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), 12);
    const s = findTodaysSession(weeks, durationWeeks, createdAt, midi);
    if (s) {
      const debut = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), Number.isFinite(h) ? h : 18, Number.isFinite(m) ? m : 0);
      const finSeance = new Date(debut.getTime() + Math.max(s.session.duration_minutes, 15) * 60_000);
      const detail = s.session.exercises.map(e => `${e.sets} × ${e.reps} ${e.name}`).join('\n');
      const id = `${programmeId}-${jour.getFullYear()}${deuxChiffres(jour.getMonth() + 1)}${deuxChiffres(jour.getDate())}@spartan`;
      lignes.push(
        'BEGIN:VEVENT',
        `UID:${id}`,
        `DTSTAMP:${horodatage}`,
        `DTSTART:${dateIcs(debut)}`,
        `DTEND:${dateIcs(finSeance)}`,
        plier(`SUMMARY:${echapper(`Spartan · ${s.session.session_type}`)}`),
        plier(`DESCRIPTION:${echapper(`Semaine ${s.weekNumber}\n${detail}`)}`),
        'END:VEVENT',
      );
      nombre++;
    }
    jour.setDate(jour.getDate() + 1);
  }
  lignes.push('END:VCALENDAR');
  return { ics: lignes.join('\r\n') + '\r\n', nombre };
}
