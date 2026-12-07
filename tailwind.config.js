/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', '"Silkscreen"', 'monospace'],
        arcade: ['"Silkscreen"', '"Press Start 2P"', 'monospace'],
        thai: ['"Noto Sans Thai"', '"Mali"', 'sans-serif'],
        cute: ['"Mali"', '"Noto Sans Thai"', 'sans-serif'],
        prompt: ['"Prompt"', 'sans-serif'],
      },
      boxShadow: {
        pixel: '4px 4px 0px 0px #120d1d',
        'pixel-sm': '2px 2px 0px 0px #120d1d',
        'pixel-lg': '6px 6px 0px 0px #120d1d',
        'pixel-inset': 'inset 3px 3px 0px 0px rgba(255,255,255,0.22), inset -3px -3px 0px 0px rgba(0,0,0,0.35)',
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-8px)' },
          '40%': { transform: 'translateX(8px)' },
          '60%': { transform: 'translateX(-6px)' },
          '80%': { transform: 'translateX(6px)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        popIn: {
          '0%': { transform: 'scale(0.6)', opacity: '0' },
          '70%': { transform: 'scale(1.08)', opacity: '1' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        emoteRise: {
          '0%': { transform: 'translate(-50%, 0) scale(0.6)', opacity: '0' },
          '20%': { transform: 'translate(-50%, -14px) scale(1.15)', opacity: '1' },
          '80%': { transform: 'translate(-50%, -28px) scale(1)', opacity: '1' },
          '100%': { transform: 'translate(-50%, -40px) scale(0.85)', opacity: '0' },
        },
      },
      animation: {
        shake: 'shake 0.28s ease-in-out',
        'float-slow': 'floatSlow 2.6s ease-in-out infinite',
        'pop-in': 'popIn 0.25s ease-out forwards',
        'emote-rise': 'emoteRise 1.6s ease-out forwards',
      },
    },
  },
  plugins: [],
};
