import { useEffect, useState } from 'react';
import { Watch, Copy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';

// Paramètres, « Montres et applis santé ». Une clé personnelle permet à un
// raccourci iPhone (qui lit Santé, donc l'Apple Watch et Garmin Connect) ou à
// tout autre outil d'envoyer les données du matin à la fonction import-sante.
// Seule l'empreinte de la clé est enregistrée : elle n'est montrée qu'une fois.

const URL_FONCTION = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/import-sante`;
const CLE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

async function empreinte(cle: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle));
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function nouvelleCle(): string {
  const o = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function Ligne({ label, valeur }: { label: string; valeur: string }) {
  const { showToast } = useToast();
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>{label}</p>
        <p className="m-0 text-xs truncate" style={{ color: '#c0c2d8', fontFamily: 'ui-monospace, monospace' }}>{valeur}</p>
      </div>
      <button onClick={() => navigator.clipboard.writeText(valeur).then(() => showToast(`${label} copiée.`, 'success'), () => showToast('Copie impossible, sélectionne le texte à la main.', 'error'))}
        className="icon-btn flex-shrink-0" style={{ width: 44, height: 44 }} aria-label={`Copier : ${label}`}>
        <Copy className="w-4 h-4" />
      </button>
    </div>
  );
}

export default function SanteConnexion() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [etat, setEtat] = useState<{ existe: boolean; dernier: string | null } | null>(null);
  const [cle, setCle] = useState<string | null>(null);
  const [derniereDonnee, setDerniereDonnee] = useState<string | null>(null);
  const [etapes, setEtapes] = useState(false);

  useEffect(() => {
    if (!user) return;
    let annule = false;
    supabase.from('health_tokens').select('last_used_at').eq('user_id', user.id).maybeSingle().then(({ data, error }) => {
      if (annule) return;
      setEtat(error ? null : { existe: !!data, dernier: (data as { last_used_at?: string } | null)?.last_used_at ?? null });
    });
    supabase.from('health_daily').select('day').eq('user_id', user.id).order('day', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => { if (!annule) setDerniereDonnee((data as { day?: string } | null)?.day ?? null); });
    return () => { annule = true; };
  }, [user]);

  const creer = async () => {
    if (!user) return;
    if (etat?.existe && !(await confirm({ titre: 'Remplacer la clé ?', message: "L'ancienne clé cessera de marcher : il faudra coller la nouvelle dans ton raccourci.", confirmer: 'Remplacer' }))) return;
    const c = nouvelleCle();
    const { error } = await supabase.from('health_tokens').upsert({ user_id: user.id, token_hash: await empreinte(c), created_at: new Date().toISOString(), last_used_at: null }, { onConflict: 'user_id' });
    if (error) { showToast("La clé n'a pas pu être créée. La base doit d'abord être mise à jour (migration des données santé).", 'error'); return; }
    setCle(c);
    setEtat({ existe: true, dernier: null });
    setEtapes(true);
  };

  const revoquer = async () => {
    if (!user || !(await confirm({ titre: 'Couper la connexion ?', message: "Ton raccourci ne pourra plus envoyer de données. Celles déjà reçues restent.", confirmer: 'Couper', danger: true }))) return;
    const { error } = await supabase.from('health_tokens').delete().eq('user_id', user.id);
    if (error) { showToast("La clé n'a pas pu être supprimée. Réessaie.", 'error'); return; }
    setCle(null);
    setEtat({ existe: false, dernier: null });
    showToast('Connexion coupée.', 'success');
  };

  const tester = async () => {
    if (!cle) return;
    const r = await fetch(URL_FONCTION, { method: 'POST', headers: { Authorization: `Bearer ${CLE_ANON}`, apikey: CLE_ANON, 'x-spartan-cle': cle, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
    if (!r) showToast('Pas de réponse : la fonction import-sante est-elle déployée dans Supabase ?', 'error');
    else if (r.status === 400) showToast('Connexion prête : la clé est reconnue.', 'success');
    else if (r.status === 401) showToast("Clé refusée. Crée une nouvelle clé.", 'error');
    else showToast(`Réponse inattendue (${r.status}). Vérifie que la fonction import-sante est déployée.`, 'error');
  };

  if (etat === null && !cle) {
    return (
      <div className="card space-y-2">
        <h2 className="text-base font-bold m-0 flex items-center gap-2" style={{ color: '#d8daf0' }}><Watch className="w-4 h-4" style={{ color: '#4de8ff' }} aria-hidden="true" /> Montres et applis santé</h2>
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>La base doit d'abord être mise à jour (migration des données santé) pour connecter une montre.</p>
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <h2 className="text-base font-bold m-0 flex items-center gap-2" style={{ color: '#d8daf0' }}><Watch className="w-4 h-4" style={{ color: '#4de8ff' }} aria-hidden="true" /> Montres et applis santé</h2>
      <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
        Chaque matin, ta nuit, ta fréquence cardiaque au repos, ta variabilité cardiaque, tes pas et ton poids arrivent dans Spartan. Ils remplissent le bilan du matin et les pesées, et affinent le score de récupération.
      </p>
      <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>
        Sur iPhone, tout passe par Santé : Apple Watch directement, Garmin en activant Santé dans Garmin Connect (Paramètres, Apps connectées). Fitbit et les montres Android ne peuvent pas encore être reliées.
      </p>

      {etat?.existe && !cle && (
        <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
          Connexion active{derniereDonnee ? `, dernières données reçues pour le ${new Date(derniereDonnee + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ', aucune donnée reçue pour l\'instant'}.
        </p>
      )}

      {cle && (
        <div className="flex flex-col gap-2 p-3 rounded" style={{ border: '1px solid #00586f', background: '#0a141a' }}>
          <p className="m-0 text-xs" style={{ color: '#e0c080' }}>Copie la clé maintenant : elle ne sera plus affichée. Ne la partage pas.</p>
          <Ligne label="Clé personnelle" valeur={cle} />
          <Ligne label="Adresse" valeur={URL_FONCTION} />
          <Ligne label="Clé du projet" valeur={CLE_ANON} />
          <button onClick={tester} className="hud-btn-ghost self-start" style={{ padding: '10px 14px', fontSize: 13 }}>Tester la connexion</button>
        </div>
      )}

      <div className="flex gap-2 flex-wrap">
        <button onClick={creer} className={etat?.existe ? 'hud-btn-ghost' : 'hud-btn-bronze'} style={{ padding: '12px 16px', fontSize: 14 }}>
          {etat?.existe ? 'Nouvelle clé' : 'Connecter une montre'}
        </button>
        {etat?.existe && <button onClick={revoquer} className="hud-btn-ghost" style={{ padding: '12px 16px', fontSize: 14 }}>Couper la connexion</button>}
        <button onClick={() => setEtapes(e => !e)} className="hud-btn-ghost" style={{ padding: '12px 16px', fontSize: 14 }} aria-expanded={etapes}>
          {etapes ? 'Masquer les étapes' : 'Étapes du raccourci iPhone'}
        </button>
      </div>

      {etapes && (
        <ol className="m-0 pl-5 flex flex-col gap-2 text-sm" style={{ color: '#c0c2d8' }}>
          <li>Ouvre l'app Raccourcis, crée un raccourci nommé « Spartan santé ».</li>
          <li>Ajoute « Rechercher des échantillons de santé » : type Analyse du sommeil, date de début dans les 18 dernières heures, tri par date de début, les plus anciens en premier, limite 1. Puis « Obtenir les détails des échantillons de santé » : Date de début. Puis « Formater la date » au format ISO 8601. C'est ton heure de coucher.</li>
          <li>Refais la même chose avec un tri par date de fin, les plus récents en premier, et le détail Date de fin. C'est ton heure de lever.</li>
          <li>Ajoute trois recherches de plus, chacune avec limite 1 et les plus récents en premier, suivies du détail Valeur : Fréquence cardiaque au repos (aujourd'hui), Variabilité de la fréquence cardiaque (12 dernières heures), Poids (aujourd'hui).</li>
          <li>Pour les pas, recherche Nombre de pas avec une date de début hier, groupés par jour, puis le détail Valeur.</li>
          <li>Ajoute « Obtenir le contenu de l'URL » avec l'adresse ci-dessus, méthode POST. En-têtes : Authorization avec « Bearer » suivi d'un espace et de la clé du projet, apikey avec la clé du projet, x-spartan-cle avec ta clé personnelle. Corps de la requête en JSON avec les champs coucher, lever, fc_repos, vfc, pas et poids, chacun relié au résultat de l'étape correspondante.</li>
          <li>Dans l'onglet Automatisation, crée une automatisation « Heure de la journée », chaque jour vers 9 h, qui lance ce raccourci sans demander.</li>
          <li>Lance le raccourci une fois à la main : iOS te demande l'accès à Santé, accepte. Le bilan du matin de Spartan se remplit.</li>
        </ol>
      )}
    </div>
  );
}
