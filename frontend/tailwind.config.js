/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Primary Healthcare Colors (Refined Deep Teal & Modern Cyan)
        primary: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#0d9488',
          600: '#0f766e',
          700: '#115e59',
          800: '#134e4a',
          900: '#042f2e',
        },
        // Health Green Colors (Refined Emerald)
        health: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
        },
        // Modern Cyan Accents
        cyanAccent: {
          50: '#ecfeff',
          100: '#cffafe',
          200: '#a5f3fc',
          300: '#67e8f9',
          400: '#22d3ee',
          500: '#06b6d4',
          600: '#0891b2',
          700: '#0e7490',
          800: '#155e75',
          900: '#164e63',
        },
        // Existing AyuRaksha Colors (maintained for backward compatibility)
        ayuBlue: '#00d4ff',   
        ayuGreen: '#00ffa3',  
        ayuLightBg: '#f8fafc', 
        ayuLightMid: '#f0fdfa',
        ayuGrayText: '#334155',
        ayuMidGray: '#64748b',
        ayuDark: '#0f172a',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        inter: ['Inter', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'sans-serif'],
        rajdhani: ['Rajdhani', 'sans-serif'],
        poppins: ['Poppins', 'sans-serif'],
      },
      boxShadow: {
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'glow': '0 0 20px rgba(13, 148, 136, 0.4), 0 0 35px rgba(16, 185, 129, 0.25)',
        'glow-sm': '0 0 10px rgba(13, 148, 136, 0.3), 0 0 20px rgba(16, 185, 129, 0.15)',
        'glow-md': '0 0 25px rgba(6, 182, 212, 0.5), 0 0 45px rgba(16, 185, 129, 0.3)',
        'health': '0 8px 30px rgba(16, 185, 129, 0.12)',
        'medical': '0 8px 30px rgba(13, 148, 136, 0.12)',
        'card': '0 10px 30px -5px rgba(15, 23, 42, 0.05), 0 4px 12px -2px rgba(15, 23, 42, 0.02)',
        'card-hover': '0 20px 40px -10px rgba(15, 23, 42, 0.1), 0 8px 20px -4px rgba(13, 148, 136, 0.08)',
        'button': '0 4px 14px rgba(13, 148, 136, 0.25)',
        'glass': '0 8px 32px 0 rgba(15, 23, 42, 0.06)',
        'glass-hover': '0 16px 40px 0 rgba(13, 148, 136, 0.12)',
      },
      spacing: {
        '18': '4.5rem',
        '22': '5.5rem',
        '88': '22rem',
        '92': '23rem',
        '96': '24rem',
        '100': '25rem',
        '104': '26rem',
        '108': '27rem',
        '112': '28rem',
        '116': '29rem',
        '120': '30rem',
      },
      borderRadius: {
        'health': '16px',
        'medical': '20px',
        'card': '20px',
      },
      keyframes: {
        'underline-glow': {
          '0%, 100%': { boxShadow: '0 0 5px rgba(13, 148, 136, 0.5), 0 0 10px rgba(16, 185, 129, 0.3)' },
          '50%': { boxShadow: '0 0 12px rgba(13, 148, 136, 0.7), 0 0 20px rgba(16, 185, 129, 0.5)' },
        },
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.8' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        'underline-glow': 'underline-glow 2s ease-in-out infinite',
        'fade-in': 'fade-in 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-in': 'slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
        'float': 'float 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}