/** @type {import('tailwindcss').Config} */
export default {
  content: ['./client/index.html', './client/src/**/*.jsx'],
  theme: {
    extend: {
      colors: {
        ink: '#1B2B2D',
        muted: '#526668',
        mat: { DEFAULT: '#17494D', deep: '#0F3539', light: '#CFE3E0' },
        paper: '#F3F7F6',
        line: '#C9D7D4',
        plum: { DEFAULT: '#7A2A5B', deep: '#5E1D45' },
        owned: '#23704A',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', 'sans-serif'],
        body: ['"Atkinson Hyperlegible"', 'sans-serif'],
      },
    },
  },
};
