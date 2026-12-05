/** @type {import('tailwindcss').Config} */
module.exports = {
  // Сканируем все шаблоны (вкл. инлайновые <script> с литеральными классами) и
  // serviceTypes.js — там catalogColor хранит классы бейджей групп каталога.
  content: [
    './src/views/**/*.ejs',
    './src/config/serviceTypes.js',
  ],
  theme: {
    extend: {
      colors: {
        // фирменный синий под логотип (05.12.2026): классы emerald-* в шаблонах теперь синие
        emerald: { 50:'#eff5fd', 100:'#dbe8f9', 200:'#bcd4f2', 300:'#8fb6e8', 400:'#5b8fd6', 500:'#2563c0', 600:'#0f4c9c', 700:'#0b3d80', 800:'#0a3268', 900:'#0b2545', 950:'#071a33' },
        // нейтральный серый вместо тёплого «stone» — спокойнее рядом с синим
        stone: { 50:'#f8fafc', 100:'#f1f4f8', 200:'#e3e8ef', 300:'#cbd3de', 400:'#94a0b2', 500:'#64708a', 600:'#4a5468', 700:'#353e50', 800:'#1f2737', 900:'#121826', 950:'#0a0f1a' },
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Georgian"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', '"Noto Sans Georgian"', 'ui-monospace', 'monospace'],
      },
    },
  },
  // Классы, которые в JS переключаются через classList.toggle(...) — в шаблонах они
  // есть как строковые литералы, но держим явный список на случай рефактора.
  safelist: [
    'bg-emerald-600', 'bg-white', 'text-white', 'text-stone-600',
    'border-emerald-600', 'border-stone-200',
    'bg-red-50', 'text-red-700', 'border-red-200', 'text-red-600',
    'bg-emerald-50', 'text-emerald-700', 'border-emerald-200', 'text-emerald-600',
    'rotate-180', 'hidden', 'flex',
  ],
};
