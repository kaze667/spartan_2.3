import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { nomExercice } from '../lib/nomExercice';
import type { RapportCoach } from '../lib/rapportCoach';
import { MATERIEL_PLAFONNABLE } from '../lib/plafonds';

// Bilan des 4 dernières semaines pour un coach ou un kiné. Page blanche
// pour l'impression, mêmes couleurs que le PDF du programme.

const C = { navy: '#171833', ink: '#33344a', muted: '#6b6d85', gold: '#a4793f', goldLight: '#f3ead9', cyan: '#0b7fa3', red: '#a3402b', border: '#e2e3ee', alt: '#f7f7fb' };

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 54, paddingHorizontal: 40, fontSize: 9.5, fontFamily: 'Helvetica', color: C.ink },
  titre: { fontSize: 20, fontFamily: 'Helvetica-Bold', color: C.navy },
  sous: { fontSize: 10, color: C.gold, marginTop: 3 },
  meta: { fontSize: 8.5, color: C.muted, marginTop: 4 },
  regle: { borderBottomWidth: 2, borderBottomColor: C.gold, marginTop: 10, marginBottom: 16 },
  h2: { fontSize: 12, fontFamily: 'Helvetica-Bold', color: C.navy, marginTop: 14, marginBottom: 6 },
  p: { fontSize: 9, lineHeight: 1.45, marginBottom: 3 },
  note: { fontSize: 8, color: C.muted, marginTop: 4, lineHeight: 1.4 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  stat: { flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 5, paddingVertical: 8, alignItems: 'center' },
  statV: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: C.cyan },
  statL: { fontSize: 7.5, color: C.muted, marginTop: 2, textAlign: 'center' },
  table: { borderWidth: 1, borderColor: C.border, borderRadius: 4 },
  thRow: { flexDirection: 'row', backgroundColor: C.goldLight },
  tr: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border },
  th: { fontFamily: 'Helvetica-Bold', fontSize: 7.8, color: C.gold, paddingVertical: 4, paddingHorizontal: 6 },
  td: { fontSize: 8.4, paddingVertical: 4, paddingHorizontal: 6 },
  footer: { position: 'absolute', bottom: 22, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: C.muted, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 6 },
});

const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const kg = (n: number | null) => (n === null ? '-' : `${String(n).replace('.', ',')} kg`);
const nb = (n: number | null, u = '') => (n === null ? '-' : `${String(n).replace('.', ',')}${u}`);
const serie = (x: { kg: number | null; reps: number | null } | null) => (!x || x.kg === null ? '-' : `${kg(x.kg)}${x.reps ? ` × ${x.reps}` : ''}`);

const RAISON: Record<string, string> = { materiel: 'matériel', douleur: 'gêne', autre: 'autre' };

export default function RapportCoachPdf({ r, nom, objectif, generePar }: { r: RapportCoach; nom: string; objectif: string | null; generePar: string }) {
  const sm = r.sommeil;
  const etatVol = { sous: 'en dessous', dans: 'dans la fourchette', 'au-dessus': 'au-dessus' } as const;
  const muscles = r.volume.filter(v => v.moyenne > 0 || v.etat === 'sous');
  return (
    <Document title={`Bilan 4 semaines, ${nom}`} author="Spartan">
      <Page size="A4" style={s.page}>
        <Text style={s.titre}>Bilan d'entraînement : {nom}</Text>
        <Text style={s.sous}>Du {date(r.debut)} au {date(r.fin)}, 4 semaines</Text>
        <Text style={s.meta}>{objectif ? `Objectif : ${objectif}. ` : ''}Document créé avec Spartan le {generePar}, à partir de ce que l'utilisateur a noté.</Text>
        <View style={s.regle} />

        <View style={s.stats}>
          <View style={s.stat}><Text style={s.statV}>{r.seances}</Text><Text style={s.statL}>séances</Text></View>
          <View style={s.stat}><Text style={s.statV}>{r.seancesAllegees}</Text><Text style={s.statL}>en version allégée</Text></View>
          <View style={s.stat}><Text style={s.statV}>{nb(sm.moyenne, ' h')}</Text><Text style={s.statL}>de sommeil en moyenne</Text></View>
          <View style={s.stat}><Text style={s.statV}>{r.poids ? `${r.poids.fin > r.poids.debut ? '+' : ''}${nb(Math.round((r.poids.fin - r.poids.debut) * 10) / 10, ' kg')}` : '-'}</Text><Text style={s.statL}>{r.poids ? `poids : ${kg(r.poids.debut)} à ${kg(r.poids.fin)}` : 'poids non suivi'}</Text></View>
        </View>

        <Text style={s.h2}>Gênes et limites</Text>
        {r.genes.length === 0 && <Text style={s.p}>Aucune gêne signalée sur la période.</Text>}
        {r.genes.map((g, i) => <Text key={i} style={s.p}>{g}</Text>)}
        {sm.courbaturesFortes > 0 && <Text style={s.p}>{sm.courbaturesFortes} matin{sm.courbaturesFortes > 1 ? 's' : ''} avec de fortes courbatures.</Text>}

        {r.plafonds.length > 0 && (
          <>
            <Text style={s.h2}>Charges plafonnées</Text>
            <View style={s.table}>
              <View style={s.thRow}><Text style={[s.th, { flex: 3 }]}>Exercice ou matériel</Text><Text style={[s.th, { flex: 1 }]}>Maximum</Text><Text style={[s.th, { flex: 1 }]}>Raison</Text></View>
              {r.plafonds.map((p, i) => (
                <View key={i} style={[s.tr, i % 2 ? { backgroundColor: C.alt } : {}]} wrap={false}>
                  <Text style={[s.td, { flex: 3 }]}>{p.scope === 'materiel' ? `Tout le matériel : ${MATERIEL_PLAFONNABLE[p.key] ?? p.key}` : nomExercice(p.key)}</Text>
                  <Text style={[s.td, { flex: 1 }]}>{kg(p.max_kg)}</Text>
                  <Text style={[s.td, { flex: 1, color: p.reason === 'douleur' ? C.red : C.ink }]}>{RAISON[p.reason] ?? p.reason}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={s.h2}>Sommeil et récupération</Text>
        <Text style={s.p}>{sm.nuits} nuit{sm.nuits > 1 ? 's' : ''} notée{sm.nuits > 1 ? 's' : ''}, moyenne {nb(sm.moyenne, ' h')} pour un besoin déclaré de {nb(sm.besoin, ' h')}. {sm.nuitsCourtes} nuit{sm.nuitsCourtes > 1 ? 's' : ''} de moins de 6 h, {sm.energieBasse} matin{sm.energieBasse > 1 ? 's' : ''} avec une énergie à plat.</Text>
        {(sm.fcRepos !== null || sm.vfc !== null || sm.pas !== null) && (
          <Text style={s.p}>Données de la montre en moyenne : fréquence cardiaque au repos {nb(sm.fcRepos, ' bpm')}, variabilité cardiaque {nb(sm.vfc, ' ms')}, {nb(sm.pas)} pas par jour.</Text>
        )}

        <Text style={s.h2}>Volume par muscle</Text>
        <Text style={[s.note, { marginTop: 0, marginBottom: 5 }]}>Séries de travail par semaine : 1 pour un muscle principal de l'exercice, 0,5 pour un muscle secondaire. Fourchette selon le niveau et l'objectif.</Text>
        <View style={s.table}>
          <View style={s.thRow}>
            <Text style={[s.th, { flex: 2.2 }]}>Muscle</Text>
            {r.semaines.map((w, i) => <Text key={i} style={[s.th, { flex: 1, textAlign: 'center' }]}>Sem. du {date(w.debut)}</Text>)}
            <Text style={[s.th, { flex: 1, textAlign: 'center' }]}>Moyenne</Text>
            <Text style={[s.th, { flex: 1.8 }]}>Fourchette</Text>
          </View>
          {muscles.map((v, i) => (
            <View key={v.muscle} style={[s.tr, i % 2 ? { backgroundColor: C.alt } : {}]} wrap={false}>
              <Text style={[s.td, { flex: 2.2 }]}>{v.muscle}</Text>
              {r.semaines.map((w, j) => <Text key={j} style={[s.td, { flex: 1, textAlign: 'center' }]}>{nb(Math.round((w.series[v.muscle] ?? 0) * 2) / 2)}</Text>)}
              <Text style={[s.td, { flex: 1, textAlign: 'center', fontFamily: 'Helvetica-Bold' }]}>{nb(v.moyenne)}</Text>
              <Text style={[s.td, { flex: 1.8, color: v.etat === 'dans' ? C.ink : C.red }]}>{v.bas} à {v.haut}, {etatVol[v.etat]}</Text>
            </View>
          ))}
        </View>
        <View style={s.footer} fixed>
          <Text>Spartan, bilan pour coach ou kiné</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>

      <Page size="A4" style={s.page}>
        <Text style={s.h2}>Séances et charges</Text>
        <Text style={[s.note, { marginTop: 0, marginBottom: 5 }]}>Meilleure série de la première et de la dernière séance de la période. L'évolution compare le maximum estimé sur une répétition (formule d'Epley). « Dures » : séries notées difficiles par l'utilisateur.</Text>
        {r.exercices.length === 0 && <Text style={s.p}>Aucune séance enregistrée sur la période.</Text>}
        {r.exercices.length > 0 && (
          <View style={s.table}>
            <View style={s.thRow} fixed>
              <Text style={[s.th, { flex: 3 }]}>Exercice</Text>
              <Text style={[s.th, { flex: 0.9, textAlign: 'center' }]}>Séances</Text>
              <Text style={[s.th, { flex: 2 }]}>Première</Text>
              <Text style={[s.th, { flex: 2 }]}>Dernière</Text>
              <Text style={[s.th, { flex: 1.1, textAlign: 'center' }]}>Évolution</Text>
              <Text style={[s.th, { flex: 1, textAlign: 'center' }]}>Dures</Text>
            </View>
            {r.exercices.map((x, i) => (
              <View key={x.exercice} style={[s.tr, i % 2 ? { backgroundColor: C.alt } : {}]} wrap={false}>
                <Text style={[s.td, { flex: 3 }]}>{nomExercice(x.exercice)}</Text>
                <Text style={[s.td, { flex: 0.9, textAlign: 'center' }]}>{x.seances}</Text>
                <Text style={[s.td, { flex: 2 }]}>{x.premiere ? `${date(x.premiere.date)} : ${serie(x.premiere)}` : '-'}</Text>
                <Text style={[s.td, { flex: 2 }]}>{x.derniere ? `${date(x.derniere.date)} : ${serie(x.derniere)}` : '-'}</Text>
                <Text style={[s.td, { flex: 1.1, textAlign: 'center', color: x.evolution !== null && x.evolution < 0 ? C.red : C.ink }]}>{x.evolution === null ? '-' : `${x.evolution > 0 ? '+' : ''}${nb(x.evolution, ' %')}`}</Text>
                <Text style={[s.td, { flex: 1, textAlign: 'center' }]}>{x.seriesTotal ? `${x.durs} / ${x.seriesTotal}` : '-'}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={s.note}>Jours d'entraînement : {(r.joursEntraines.map(date).join(', ') || 'aucun').replace(/\.?$/, '.')}</Text>
        <View style={s.footer} fixed>
          <Text>Spartan, bilan pour coach ou kiné</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
