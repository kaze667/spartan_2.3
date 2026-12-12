import { cheminPublic, LOGO } from './chemins';

// Image de record au format story (1080 × 1920) : le chiffre, l'exercice,
// la date et le logo. Aucune photo : on partage la performance, pas le
// corps. Dessinée dans un canvas, partagée par le menu du téléphone ou
// téléchargée si le partage de fichiers n'existe pas.

export interface DonneesRecord { exercice: string; detail: string; chiffre: string; date: string }

function lignes(ctx: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  const mots = texte.split(' ');
  const res: string[] = [];
  let ligne = '';
  for (const m of mots) {
    const essai = ligne ? `${ligne} ${m}` : m;
    if (ctx.measureText(essai).width > largeur && ligne) { res.push(ligne); ligne = m; } else ligne = essai;
  }
  if (ligne) res.push(ligne);
  return res;
}

function chargerImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function dessinerRecord(d: DonneesRecord): Promise<Blob | null> {
  const W = 1080, H = 1920;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  try { await document.fonts?.ready; } catch { /* polices système */ }

  const fond = ctx.createLinearGradient(0, 0, 0, H);
  fond.addColorStop(0, '#0b0d14');
  fond.addColorStop(1, '#141826');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, W, H);

  // Frise grecque discrète en haut et en bas, comme dans l'appli.
  ctx.strokeStyle = '#6a4c20';
  ctx.lineWidth = 4;
  for (const y of [150, H - 150]) {
    for (let x = 90; x < W - 90; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, y + 20); ctx.lineTo(x, y - 20); ctx.lineTo(x + 40, y - 20); ctx.lineTo(x + 40, y + 6); ctx.lineTo(x + 18, y + 6); ctx.lineTo(x + 18, y - 4);
      ctx.stroke();
    }
  }

  const logo = await chargerImage(cheminPublic(LOGO));
  if (logo) ctx.drawImage(logo, W / 2 - 90, 280, 180, 180);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c8a060';
  ctx.font = '600 44px Cinzel, Georgia, serif';
  ctx.fillText('SPARTAN', W / 2, 530);

  ctx.fillStyle = '#4de8ff';
  ctx.font = '600 46px Inter, system-ui, sans-serif';
  ctx.fillText('Nouveau record', W / 2, 760);

  ctx.fillStyle = '#f0f2fa';
  ctx.font = '700 84px Cinzel, Georgia, serif';
  let y = 900;
  for (const l of lignes(ctx, d.exercice, W - 160).slice(0, 3)) { ctx.fillText(l, W / 2, y); y += 100; }

  ctx.fillStyle = '#e0c080';
  ctx.font = '700 170px Rajdhani, Inter, sans-serif';
  ctx.fillText(d.chiffre, W / 2, y + 170);

  ctx.fillStyle = '#c0c2d8';
  ctx.font = '400 46px Inter, system-ui, sans-serif';
  y += 290;
  for (const l of lignes(ctx, d.detail, W - 200).slice(0, 3)) { ctx.fillText(l, W / 2, y); y += 62; }

  ctx.fillStyle = '#8d90ad';
  ctx.font = '400 40px Inter, system-ui, sans-serif';
  ctx.fillText(d.date, W / 2, H - 260);

  return new Promise(resolve => c.toBlob(b => resolve(b), 'image/png'));
}

/** Partage l'image (menu du téléphone) ou la télécharge. */
export async function partagerRecord(d: DonneesRecord): Promise<'partage' | 'telecharge' | 'echec'> {
  const blob = await dessinerRecord(d);
  if (!blob) return 'echec';
  const nom = `spartan-record-${d.exercice.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  const fichier = new File([blob], nom, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [fichier] })) {
    try { await nav.share({ files: [fichier], title: 'Nouveau record' }); return 'partage'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'partage'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'telecharge';
}
