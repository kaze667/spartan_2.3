import { Document, Page, Text, View, Image, StyleSheet } from '@react-pdf/renderer';
import { cheminPublic, LOGO } from '../lib/chemins';

// ── Data shapes — mirrors what ExportPage.tsx already fetches from Supabase.
// Kept here (rather than re-imported from ExportPage) so this component has
// no dependency on the page that happens to render it.
export interface PdfExercise {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  intensite?: string;
}

export interface PdfSession {
  day: string;
  session_type: string;
  duration_minutes: number;
  exercises: PdfExercise[];
}

export interface PdfWeek {
  week_number: number;
  theme: string;
  sessions: PdfSession[];
}

export interface PdfProgram {
  title: string;
  version: number;
  duration_weeks: number;
  program_data?: { weeks: PdfWeek[] };
  ai_notes?: string;
}

export interface PdfProfile {
  full_name?: string;
  age?: number;
  weight_kg?: number;
  sport_discipline?: string;
  physical_goal?: string;
  training_frequency?: number;
}

export interface PdfNutritionPlan {
  daily_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  notes?: string;
}

interface ProgramPdfDocumentProps {
  programme: PdfProgram;
  profil: PdfProfile | null;
  planNutrition: PdfNutritionPlan | null;
  generatedOn: string; // already-formatted date string, so the component has no locale/Date dependency of its own
}

// ── Brand palette, tuned for print (white page background) rather than the
// app's own dark UI — a solid-black page would waste ink and look odd
// printed, but the accent colors carry the same identity.
const COLORS = {
  navy: '#171833',
  ink: '#33344a',
  muted: '#6b6d85',
  gold: '#a4793f',
  goldLight: '#f3ead9',
  cyan: '#0b7fa3',
  cyanLight: '#e6f5fa',
  border: '#e2e3ee',
  rowAlt: '#f7f7fb',
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 44,
    paddingBottom: 56,
    paddingHorizontal: 44,
    fontSize: 9.5,
    fontFamily: 'Helvetica',
    color: COLORS.ink,
  },

  // Cover header
  coverHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { fontSize: 22, fontFamily: 'Helvetica-Bold', color: COLORS.navy, letterSpacing: 1 },
  brandSub: { fontSize: 10, color: COLORS.gold, marginTop: 2, marginBottom: 2 },
  generatedOn: { fontSize: 8, color: COLORS.muted, marginTop: 6 },
  logo: { width: 52, height: 52, borderRadius: 6 },
  coverRule: { borderBottomWidth: 2, borderBottomColor: COLORS.gold, marginTop: 12, marginBottom: 18 },

  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 22 },
  statBox: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statValue: { fontSize: 16, fontFamily: 'Helvetica-Bold', color: COLORS.cyan },
  statLabel: { fontSize: 7.5, color: COLORS.muted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3 },

  sectionTitle: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: COLORS.navy,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  cardsRow: { flexDirection: 'row', gap: 12, marginBottom: 22 },
  card: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 12,
  },
  cardTitle: { fontSize: 8.5, fontFamily: 'Helvetica-Bold', color: COLORS.gold, textTransform: 'uppercase', marginBottom: 6, letterSpacing: 0.5 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  cardLabel: { color: COLORS.muted },
  cardValue: { fontFamily: 'Helvetica-Bold', color: COLORS.ink },

  programMeta: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 12,
    marginBottom: 22,
  },
  programTitle: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: COLORS.navy, marginBottom: 4 },
  programSub: { fontSize: 8.5, color: COLORS.muted, marginBottom: 6 },
  notesText: { fontSize: 8, color: COLORS.ink, lineHeight: 1.5 },

  weekHeader: {
    backgroundColor: COLORS.navy,
    color: '#ffffff',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    marginTop: 16,
    marginBottom: 10,
    fontFamily: 'Helvetica-Bold',
    fontSize: 10.5,
  },

  sessionBlock: { marginBottom: 14 },
  sessionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.cyan,
    backgroundColor: COLORS.cyanLight,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  sessionDayGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weekBadge: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: '#ffffff',
    backgroundColor: COLORS.navy,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 3,
  },
  sessionDay: { fontFamily: 'Helvetica-Bold', fontSize: 9.5, color: COLORS.navy },
  sessionType: { color: COLORS.muted, fontSize: 9 },
  sessionDuration: { fontSize: 8.5, color: COLORS.cyan, fontFamily: 'Helvetica-Bold' },

  table: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 4, overflow: 'hidden' },
  tableHeaderRow: { flexDirection: 'row', backgroundColor: COLORS.goldLight },
  tableRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: COLORS.border },
  tableRowAlt: { backgroundColor: COLORS.rowAlt },
  th: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: COLORS.gold, paddingVertical: 5, paddingHorizontal: 8, textTransform: 'uppercase' },
  td: { fontSize: 8.5, color: COLORS.ink, paddingVertical: 5, paddingHorizontal: 8 },
  colName: { flex: 3 },
  colSets: { flex: 1, textAlign: 'center' },
  colReps: { flex: 1.4, textAlign: 'center' },
  colRest: { flex: 1, textAlign: 'center' },
  continuTag: { color: COLORS.cyan, fontFamily: 'Helvetica-Bold', fontSize: 6.5, textTransform: 'uppercase', marginTop: 1 },

  tipsBlock: {
    marginTop: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 12,
  },
  tipLine: { flexDirection: 'row', marginBottom: 4 },
  tipBullet: { width: 10, color: COLORS.cyan, fontFamily: 'Helvetica-Bold' },
  tipText: { flex: 1, fontSize: 8.5, color: COLORS.ink },

  footer: {
    position: 'absolute',
    bottom: 24,
    left: 44,
    right: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: COLORS.muted,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
  },
});

const TIPS = [
  'Respectez la progression de votre programme',
  'Enregistrez vos charges après chaque séance',
  'Dormez 7-9 heures pour optimiser la récupération',
  "Hydratez-vous régulièrement (35-40 ml / kg / jour)",
  'Ajustez le plan après 8 semaines selon vos résultats',
];

function formatGoal(goal?: string): string {
  return goal ? goal.replace(/_/g, ' ') : '—';
}

// Same "is this a raw duration rather than a rep count" test used
// throughout the app (ProgramPage.tsx) — cardio machines, timed holds — so
// the table doesn't show a misleading "1 séries × 16 min" pairing for an
// exercise that has no repetitions at all.
function estContinu(reps: string): boolean {
  return /\d+\s*(min|s)\b/i.test(reps);
}

function Footer() {
  return (
    <View style={styles.footer} fixed>
      <Text>Spartan — Votre programme adapté à votre discipline sportive</Text>
      <Text render={(info: { pageNumber: number; totalPages: number }) => `${info.pageNumber} / ${info.totalPages}`} />
    </View>
  );
}

export default function ProgramPdfDocument({ programme, profil, planNutrition, generatedOn }: ProgramPdfDocumentProps) {
  const weeks = programme.program_data?.weeks ?? [];
  const totalSeances = weeks.reduce((sum, w) => sum + (w.sessions?.length ?? 0), 0);
  const dureesSeances = weeks.flatMap(w => (w.sessions ?? []).map(s => s.duration_minutes)).filter(d => d > 0);
  const dureeMoyenne = dureesSeances.length > 0 ? Math.round(dureesSeances.reduce((a, b) => a + b, 0) / dureesSeances.length) : null;

  return (
    <Document title={`${programme.title} — Spartan`} author="Spartan">
      {/* ── Page 1: cover — branding, profile, nutrition, program summary ── */}
      <Page size="A4" style={styles.page}>
        <View style={styles.coverHeader}>
          <View>
            <Text style={styles.brand}>SPARTAN</Text>
            <Text style={styles.brandSub}>Votre programme personnel</Text>
            <Text style={styles.generatedOn}>Généré le {generatedOn}</Text>
          </View>
          <Image src={cheminPublic(LOGO)} style={styles.logo} />
        </View>
        <View style={styles.coverRule} />

        <Text style={styles.sectionTitle}>Profil & objectifs</Text>
        <View style={styles.cardsRow}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Profil</Text>
            <View style={styles.cardRow}><Text style={styles.cardLabel}>Nom</Text><Text style={styles.cardValue}>{profil?.full_name || '—'}</Text></View>
            <View style={styles.cardRow}><Text style={styles.cardLabel}>Âge</Text><Text style={styles.cardValue}>{profil?.age ? `${profil.age} ans` : '—'}</Text></View>
            <View style={styles.cardRow}><Text style={styles.cardLabel}>Poids</Text><Text style={styles.cardValue}>{profil?.weight_kg ? `${profil.weight_kg} kg` : '—'}</Text></View>
            <View style={styles.cardRow}><Text style={styles.cardLabel}>Discipline</Text><Text style={styles.cardValue}>{profil?.sport_discipline || '—'}</Text></View>
            <View style={styles.cardRow}><Text style={styles.cardLabel}>Objectif</Text><Text style={styles.cardValue}>{formatGoal(profil?.physical_goal)}</Text></View>
            <View style={styles.cardRow}><Text style={styles.cardLabel}>Fréquence</Text><Text style={styles.cardValue}>{profil?.training_frequency ? `${profil.training_frequency}x / sem` : '—'}</Text></View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Plan nutritionnel</Text>
            {planNutrition ? (
              <>
                <View style={styles.cardRow}><Text style={styles.cardLabel}>Calories</Text><Text style={styles.cardValue}>{planNutrition.daily_calories} kcal</Text></View>
                <View style={styles.cardRow}><Text style={styles.cardLabel}>Protéines</Text><Text style={styles.cardValue}>{planNutrition.protein_g} g</Text></View>
                <View style={styles.cardRow}><Text style={styles.cardLabel}>Glucides</Text><Text style={styles.cardValue}>{planNutrition.carbs_g} g</Text></View>
                <View style={styles.cardRow}><Text style={styles.cardLabel}>Lipides</Text><Text style={styles.cardValue}>{planNutrition.fat_g} g</Text></View>
                {planNutrition.notes && <Text style={[styles.notesText, { marginTop: 4 }]}>{planNutrition.notes}</Text>}
              </>
            ) : (
              <Text style={styles.notesText}>Aucun plan nutritionnel généré pour l'instant.</Text>
            )}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Programme d'entraînement</Text>
        <View style={styles.programMeta}>
          <Text style={styles.programTitle}>{programme.title}</Text>
          <Text style={styles.programSub}>Version {programme.version} · {programme.duration_weeks} semaines</Text>
          {programme.ai_notes && <Text style={styles.notesText}>{programme.ai_notes}</Text>}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{programme.duration_weeks}</Text>
            <Text style={styles.statLabel}>Semaines</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{totalSeances}</Text>
            <Text style={styles.statLabel}>Séances au total</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{dureeMoyenne ?? '—'}</Text>
            <Text style={styles.statLabel}>Min / séance en moyenne</Text>
          </View>
        </View>

        <Footer />
      </Page>

      {/* ── Following pages: weeks / sessions / exercise tables ─────────── */}
      <Page size="A4" style={styles.page} wrap>
        {weeks.map(week => (
          <View key={week.week_number} wrap>
            <Text style={styles.weekHeader}>Semaine {week.week_number} — {week.theme}</Text>
            {(week.sessions ?? []).map((session, si) => (
              <View key={si} style={styles.sessionBlock} wrap={false}>
                <View style={styles.sessionHeaderRow}>
                  <View style={styles.sessionDayGroup}>
                    <Text style={styles.weekBadge}>S{week.week_number}</Text>
                    <Text style={styles.sessionDay}>{session.day} — {session.session_type}</Text>
                  </View>
                  <Text style={styles.sessionDuration}>{session.duration_minutes} min</Text>
                </View>
                <View style={styles.table}>
                  <View style={styles.tableHeaderRow}>
                    <Text style={[styles.th, styles.colName]}>Exercice</Text>
                    <Text style={[styles.th, styles.colSets]}>Séries</Text>
                    <Text style={[styles.th, styles.colReps]}>Reps</Text>
                    <Text style={[styles.th, styles.colRest]}>Repos</Text>
                  </View>
                  {(session.exercises ?? []).map((ex, ei) => {
                    const continu = estContinu(ex.reps);
                    return (
                      <View key={ei} style={[styles.tableRow, ei % 2 === 1 ? styles.tableRowAlt : {}]}>
                        <View style={[styles.td, styles.colName]}>
                          <Text>{ex.name}</Text>
                          {ex.intensite && <Text style={styles.continuTag}>{ex.intensite.split(' · ')[0]}</Text>}
                        </View>
                        <Text style={[styles.td, styles.colSets]}>{ex.sets}</Text>
                        <View style={[styles.td, styles.colReps, { alignItems: 'center' }]}>
                          <Text>{ex.reps}</Text>
                          {continu && <Text style={styles.continuTag}>Continu</Text>}
                        </View>
                        <Text style={[styles.td, styles.colRest]}>{ex.rest_seconds > 0 ? `${ex.rest_seconds}s` : '—'}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ))}

        {/* ── Tips ─────────────────────────────────────────────────────── */}
        <View style={styles.tipsBlock} wrap={false}>
          <Text style={styles.sectionTitle}>Conseils</Text>
          {TIPS.map((tip, i) => (
            <View key={i} style={styles.tipLine}>
              <Text style={styles.tipBullet}>•</Text>
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          ))}
        </View>

        <Footer />
      </Page>
    </Document>
  );
}