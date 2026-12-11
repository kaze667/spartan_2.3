// Découpe une consigne d'exercice en 2 ou 3 points courts pour l'écran de
// séance. Le titre de l'exercice est déjà affiché au-dessus : on retire
// donc le préfixe « Développé couché : » qui le répète.

function virgulesHorsParentheses(texte: string): string[] {
  const morceaux: string[] = [];
  let profondeur = 0, debut = 0;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (c === '(') profondeur++;
    else if (c === ')') profondeur = Math.max(0, profondeur - 1);
    else if (c === ',' && profondeur === 0) { morceaux.push(texte.slice(debut, i)); debut = i + 1; }
  }
  morceaux.push(texte.slice(debut));
  return morceaux.map(m => m.trim()).filter(Boolean);
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function consigneEnPoints(consigne: string, maxPoints = 3): string[] {
  let texte = consigne.trim();
  const deuxPoints = texte.indexOf(' : ');
  if (deuxPoints > 0 && deuxPoints <= 60) texte = texte.slice(deuxPoints + 3);
  // Deux phrases au plus : au-delà, c'est du détail pour la fiche exercice.
  const phrases = texte.split(/(?<=[.!?])\s+/).slice(0, 2);
  const bruts = phrases.flatMap(p => virgulesHorsParentheses(p.replace(/[.!?]+$/, '')));
  // « en engageant… », « sans… » complètent le geste d'avant : jamais seuls.
  const morceaux: string[] = [];
  for (const m of bruts) {
    if (morceaux.length > 0 && /^(en|sans|et|ou|jusqu)\b/i.test(m)) morceaux[morceaux.length - 1] += ', ' + m;
    else morceaux.push(m);
  }
  if (morceaux.length === 0) return [];
  if (morceaux.length <= maxPoints) return morceaux.map(m => majuscule(m.replace(/^puis\s+/i, '')));

  // Trop de morceaux : on les regroupe en maxPoints groupes de longueur proche,
  // sans jamais couper avant un « puis » (il ouvre un nouveau point).
  const total = morceaux.reduce((n, m) => n + m.length, 0);
  const cible = total / maxPoints;
  const groupes: string[][] = [[]];
  let longueur = 0;
  for (const m of morceaux) {
    const g = groupes[groupes.length - 1];
    const nouveauPoint = g.length > 0 && groupes.length < maxPoints && (longueur >= cible * 0.8 || /^puis\s/i.test(m));
    if (nouveauPoint) { groupes.push([m]); longueur = m.length; }
    else { g.push(m); longueur += m.length; }
  }
  return groupes.map(g => majuscule(g.join(', ').replace(/^puis\s+/i, '')));
}
