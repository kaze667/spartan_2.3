import { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Utilisateur de la session enregistrée sur l'appareil, quand le jeton n'a
 * pas pu être renouvelé faute de réseau. */
function utilisateurGarde(): User | null {
  try {
    const cle = Object.keys(localStorage).find(k => /^sb-.+-auth-token$/.test(k));
    const brut = cle ? localStorage.getItem(cle) : null;
    return brut ? ((JSON.parse(brut) as { user?: User }).user ?? null) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Session gardée sur le téléphone. Avant, getUser() interrogeait le
    // serveur à chaque ouverture : sans réseau (salle en sous-sol), l'appli
    // tombait sur l'écran de connexion et le programme était inaccessible.
    // La sécurité des données reste assurée par la base, qui vérifie le
    // jeton à chaque requête.
    supabase.auth.getSession()
      .then(({ data, error }) => {
        const horsLigne = typeof navigator !== 'undefined' && navigator.onLine === false;
        setUser(data.session?.user ?? (error || horsLigne ? utilisateurGarde() : null));
      })
      .catch(() => {
        setUser(utilisateurGarde());
      })
      .finally(() => {
        setLoading(false);
      });

    // Subscribe to auth changes and cleanup on unmount
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    // Les données gardées pour le mode hors ligne ne doivent pas rester sur
    // le téléphone après une déconnexion.
    try { await caches.delete('spartan-api'); } catch { /* pas de cache disponible */ }
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}