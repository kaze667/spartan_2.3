export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Pierre/ardoise profond — fond, surfaces
        stone: {
          950: '#08090e',
          900: '#0c0e15',
          800: '#10121a',
          700: '#161b27',
          600: '#1c2233',
        },
        // Cyan électrique — foudre, accent principal
        volt: {
          900: '#003a50',
          800: '#005878',
          700: '#007aa0',
          600: '#0090c0',
          500: '#00c8ff',
          400: '#4de8ff',
          300: '#7ff0ff',
          200: '#b8f6ff',
          100: '#e0fbff',
        },
        // Bronze/cuivre sacré — accent secondaire, cadre runique
        bronze: {
          900: '#2a1e08',
          800: '#4a3410',
          700: '#6a4c20',
          600: '#8a6430',
          500: '#a07840',
          400: '#c8a060',
          300: '#e0c080',
          200: '#ecd8a8',
          100: '#f8f0d8',
        },
        // Alias rétro-compat
        ember: {
          900: '#003a50',
          800: '#005878',
          700: '#007aa0',
          600: '#0090c0',
          500: '#00c8ff',
          400: '#4de8ff',
          300: '#7ff0ff',
          200: '#b8f6ff',
          100: '#e0fbff',
        },
        steel: {
          900: '#2a1e08',
          800: '#4a3410',
          700: '#6a4c20',
          600: '#8a6430',
          500: '#a07840',
          400: '#c8a060',
          300: '#e0c080',
          200: '#ecd8a8',
          100: '#f8f0d8',
        },
        // Hiérarchie texte
        ash: {
          50:  '#f0f2fa',
          100: '#d8daf0',
          200: '#c0c2d8',
          300: '#a0a2b8',
          400: '#808298',
          500: '#606278',
          600: '#505268',
          700: '#383a52',
          800: '#242638',
          900: '#161820',
        },
        // Void
        void: {
          950: '#08090e',
          900: '#0c0e15',
          800: '#10121a',
          700: '#161b27',
          600: '#1c2233',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      backgroundImage: {
        'power-bg': 'radial-gradient(ellipse at 15% 60%, rgba(0,200,255,0.07) 0%, transparent 50%), radial-gradient(ellipse at 85% 15%, rgba(0,200,255,0.05) 0%, transparent 45%), radial-gradient(ellipse at 50% 95%, rgba(160,120,64,0.08) 0%, transparent 45%)',
        'card-surface': 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
        'volt-glow': 'radial-gradient(circle, rgba(0,200,255,0.30) 0%, transparent 70%)',
        'bronze-glow': 'radial-gradient(circle, rgba(160,120,64,0.28) 0%, transparent 70%)',
        'rank-gradient': 'linear-gradient(135deg, #00c8ff 0%, #c8a060 100%)',
      },
      boxShadow: {
        'volt':         '0 0 25px rgba(0,200,255,0.30), 0 4px 20px rgba(0,0,0,0.55)',
        'bronze':       '0 0 25px rgba(160,120,64,0.28), 0 4px 20px rgba(0,0,0,0.55)',
        'card':         '0 2px 30px rgba(0,0,0,0.60), inset 0 1px 0 rgba(255,255,255,0.04)',
        'card-hover':   '0 4px 40px rgba(0,0,0,0.70), 0 0 25px rgba(0,200,255,0.12)',
        'btn-primary':  '0 0 22px rgba(0,200,255,0.45), 0 4px 15px rgba(0,0,0,0.50)',
        'btn-primary-hover': '0 0 35px rgba(0,200,255,0.65), 0 4px 20px rgba(0,0,0,0.55)',
        'input-focus':  '0 0 0 3px rgba(0,200,255,0.12), 0 0 15px rgba(0,200,255,0.07)',
      },
    },
  },
  plugins: [],
};
