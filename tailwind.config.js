/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}"
  ],
  theme: {
    extend: {
      colors: {
        'terminal-green': '#4ade80',
        'terminal-red': '#f87171',
        'terminal-blue': '#60a5fa',
        'rusty-900': '#1a1512',
        'rusty-800': '#2d241f',
        'rusty-700': '#42322a',
        'hud-bg': '#2d372b',
        'hud-border': '#495845'
      },
      fontFamily: {
        'mono': ['Courier New', 'Courier', 'monospace'],
        'caveat': ['Caveat', 'cursive']
      }
    },
  },
  plugins: [
    // Celular deitado (tela baixa) e celular em pé, onde o tamanho por largura (sm, md, lg) não basta.
    // O `html` dá precedência sobre as variantes de largura.
    ({ addVariant }) => {
      addVariant('deitado', '@media (max-width: 1023.98px) and (max-height: 500px) and (orientation: landscape) { html & }');
      addVariant('tablet-em-pe', '@media (min-width: 768px) and (max-width: 1023.98px) and (orientation: portrait) { html & }');
      addVariant('retrato', '@media (max-width: 767.98px) and (orientation: portrait) { html & }');
    },
  ],
}
