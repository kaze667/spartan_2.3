import { creerProgramme } from '../src/lib/programTemplates';
import { writeFileSync } from 'fs';
const salle=['poids_corps','halteres','barre','barre_ez','disques','kettlebell','poulies','machines','leg_press','elastiques','bench','rack','dip_station','pullup_bar'];
const p = creerProgramme('musculation',['Hypertrophie'],4,8,undefined,{sessionDurationMinutes:60,equipment:salle,healthIssues:'',fitnessLevel:'intermediaire',sexe:'homme', trainingDays:['Lundi','Mardi','Jeudi','Vendredi','Mercredi','Samedi','Dimanche']} as Parameters<typeof creerProgramme>[5]);
writeFileSync(new URL('./programme.json', import.meta.url), JSON.stringify({ weeks: p.weeks, constraints: { equipment: salle } }));
console.log(p.weeks[0].sessions.map(s=>s.day+' '+s.session_type).join(' | '));
