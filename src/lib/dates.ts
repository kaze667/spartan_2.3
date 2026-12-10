// Dates au format AAAA-MM-JJ, à l'heure du téléphone.
//
// `new Date().toISOString().slice(0, 10)` donne la date à Londres (UTC). À
// La Réunion (UTC+4), une séance faite entre minuit et 4 h était rangée à
// la veille, et un minuit local converti ainsi devenait la veille : le
// bouton « jour suivant » du journal des repas restait bloqué sur le même
// jour.

/** Date locale du jour (ou de `d`) au format AAAA-MM-JJ. */
export function dateLocale(d: Date = new Date()): string {
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${j}`;
}

/** Ajoute (ou retire) des jours à une date AAAA-MM-JJ, sans passer par UTC. */
export function ajouterJours(iso: string, jours: number): string {
  const [a, m, j] = iso.split('-').map(Number);
  return dateLocale(new Date(a, m - 1, j + jours));
}
