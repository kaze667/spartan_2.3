import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { NUTRIMENTS } from '../lib/nutrientInfo';

export default function NutrientInfoCard() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="card space-y-4">
      <button onClick={() => setExpanded(e => !e)} className="w-full flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5" style={{ color: '#4de8ff' }} />
          <div className="text-left">
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Comprendre tes macronutriments</h2>
            <p className="text-xs" style={{ color: '#8083a9' }}>À quoi correspondent calories, protéines, glucides et lipides</p>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-5 h-5" style={{ color: '#8083a9' }} /> : <ChevronDown className="w-5 h-5" style={{ color: '#8083a9' }} />}
      </button>

      {expanded && (
        <div className="space-y-3 animate-fade-in">
          {NUTRIMENTS.map(n => {
            const Icon = n.icon;
            return (
              <div key={n.key} className="p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <div className="flex items-center gap-2 mb-1.5">
                  <Icon className="w-4 h-4 flex-shrink-0" style={{ color: n.couleur }} />
                  <span className="text-sm font-bold" style={{ color: n.couleur }}>{n.label}</span>
                  {n.kcalParG !== null && (
                    <span className="text-xs" style={{ color: '#8083a9' }}>{n.kcalParG} kcal par gramme</span>
                  )}
                </div>
                <p className="text-sm mb-1.5" style={{ color: '#a0a2b8' }}>{n.role}</p>
                <p className="text-xs" style={{ color: '#8083a9' }}><span className="font-semibold">Sources : </span>{n.sources}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}