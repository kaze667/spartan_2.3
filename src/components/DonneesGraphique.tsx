// Version texte d'un graphique : une phrase qui dit ce qu'il montre, et le
// tableau des valeurs dépliable. Les lecteurs d'écran lisent ça à la place
// du dessin (le graphique lui-même est masqué avec aria-hidden), et tout le
// monde peut s'en servir pour lire une valeur exacte.

type Valeur = string | number | null | undefined;

const fmt = (v: Valeur) => v === null || v === undefined || v === '' ? '–' : typeof v === 'number' ? String(v).replace('.', ',') : v;

export default function DonneesGraphique({ resume, colonnes, lignes }: { resume: string; colonnes: string[]; lignes: Valeur[][] }) {
  return (
    <div className="mt-2">
      <p className="text-xs m-0" style={{ color: '#a4a7c2' }}>{resume}</p>
      {lignes.length > 0 && (
        <details className="mt-1.5">
          <summary className="text-xs cursor-pointer" style={{ color: '#8d90ad' }}>Voir les valeurs</summary>
          <div className="overflow-x-auto mt-2" style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="w-full text-xs" style={{ color: '#c0c2d8', borderCollapse: 'collapse' }}>
              <thead>
                <tr>{colonnes.map(c => <th key={c} scope="col" className="text-left font-semibold py-1 pr-3" style={{ color: '#8d90ad', borderBottom: '1px solid #1f2535' }}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={i}>{l.map((v, j) => j === 0
                    ? <th key={j} scope="row" className="text-left font-normal py-1 pr-3">{fmt(v)}</th>
                    : <td key={j} className="py-1 pr-3">{fmt(v)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
