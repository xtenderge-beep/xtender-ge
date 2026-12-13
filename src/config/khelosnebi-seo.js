// Свои заголовки и описания для разделов мастеров, под фразы, которые люди ищут в Google (2026-12-13, «Другие также ищут»).
// Ключ — 'cat:<code>' (раздел) или 'svc:<slug>' (услуга внутри раздела). Что здесь не указано, строит общий шаблон из khelosnebi.js.
// Цифры (число мастеров, цена «от») подставляются из базы; обещаний сверх объявлений мастеров не пишем.
const ruN = (n, a, b, c) => { const m = n % 100, d = n % 10; return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };
const tail = ' | xtender.ge';

module.exports = {
  'cat:doors': {
    ka: {
      h1: ({ where }) => `შიდა და მდფ კარების მონტაჟი ${where}`,
      title: ({ n, from, where }) => `კარის მონტაჟი ${where}: ${n} ხელოსანი${from ? ', ფასი ' + from : ''}${tail}`,
      description: ({ n, from, where }) => `კარის მონტაჟი ${where}: მდფ (ემდეეფ) და შიდა კარების ჩასმა${from ? ' — ფასი ' + from : ''}. ${n} ხელოსანი — შეადარეთ ფასები, ნახეთ, რას აკეთებს თითოეული და დაურეკეთ პირდაპირ xtender.ge-ზე.`,
      intro: ({ n, where }) => `${n} კერძო ხელოსანი ამონტაჟებს შიდა და მდფ კარებს ${where}: კარების ჩასმა, სიმაღლეზე მორგება, საკეტის ამოჭრა, პლინტუსი. მონაცემები მათი ღია განცხადებებიდან; ნომერი იხსნება SMS-კოდის შემდეგ.`,
    },
    ru: {
      h1: ({ where }) => `Установка межкомнатных и МДФ-дверей ${where}`,
      title: ({ n, from, where }) => `Установка дверей ${where}: ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')}${from ? ', цена ' + from : ''}${tail}`,
      description: ({ n, from, where }) => `Установка межкомнатных и МДФ-дверей ${where}${from ? ': цена ' + from : ''}. ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')} — сравните цены, посмотрите, что делает каждый, и звоните напрямую на xtender.ge.`,
      intro: ({ n, where }) => `${n} ${ruN(n, 'частный мастер устанавливает', 'частных мастера устанавливают', 'частных мастеров устанавливают')} межкомнатные и МДФ-двери ${where}: монтаж, подрезка по высоте, врезка замка, плинтус. Данные из их открытых объявлений; номер открывается после кода из SMS.`,
    },
    en: {
      h1: ({ where }) => `Interior and MDF door installation in ${where}`,
      title: ({ n, from, where }) => `Door installation in ${where}: ${n} ${n === 1 ? 'installer' : 'installers'}${from ? ', price ' + from : ''}${tail}`,
      description: ({ n, from, where }) => `Interior and MDF door installation in ${where}${from ? ': price ' + from : ''}. ${n} ${n === 1 ? 'installer' : 'installers'} — compare prices, see what each one does and call directly on xtender.ge.`,
      intro: ({ n, where }) => `${n} independent ${n === 1 ? 'installer fits' : 'installers fit'} interior and MDF doors in ${where}: mounting, trimming to height, lock cut-outs, skirting. Details from their public ads; the number opens after an SMS code.`,
    },
  },
  'svc:mdf-karebi': {
    ka: {
      h1: ({ where }) => `მდფ კარის მონტაჟი ${where}`,
      title: ({ n, from, where }) => `მდფ კარის მონტაჟი ფასი ${where}: ${n} ხელოსანი${from ? ', ' + from : ''}${tail}`,
      description: ({ n, from, where }) => `მდფ (ემდეეფ, ენდეეფ) კარის მონტაჟი და ჩასმა ${where}${from ? ' — ფასი ' + from : ''}. ${n} ხელოსანი ფასით და განცხადებებით — აირჩიეთ და დაურეკეთ პირდაპირ.`,
      intro: ({ n, from, where }) => `${n} ხელოსანი ამონტაჟებს მდფ კარებს ${where} — ზოგი ემდეეფს ან ენდეეფს წერს, საქმე ერთია. ფასი მათი განცხადებებიდან${from ? ': ' + from : ''}; ნომერი იხსნება SMS-კოდის შემდეგ.`,
    },
    ru: {
      h1: ({ where }) => `Установка МДФ-дверей ${where}`,
      title: ({ n, from, where }) => `Установка МДФ-дверей ${where} — цена${from ? ' ' + from : ''}, ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')}${tail}`,
      description: ({ n, from, where }) => `Монтаж МДФ-дверей ${where}${from ? ': цена ' + from : ''}. ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')} с ценами из объявлений — выбирайте и звоните напрямую.`,
      intro: ({ n, from, where }) => `${n} ${ruN(n, 'мастер устанавливает', 'мастера устанавливают', 'мастеров устанавливают')} МДФ-двери ${where}. Цены из их объявлений${from ? ': ' + from : ''}; номер открывается после кода из SMS.`,
    },
    en: {
      h1: ({ where }) => `MDF door installation in ${where}`,
      title: ({ n, from, where }) => `MDF door installation in ${where} — price${from ? ' ' + from : ''}, ${n} ${n === 1 ? 'installer' : 'installers'}${tail}`,
      description: ({ n, from, where }) => `MDF door fitting in ${where}${from ? ': price ' + from : ''}. ${n} ${n === 1 ? 'installer' : 'installers'} with prices from their ads — choose and call directly.`,
      intro: ({ n, from, where }) => `${n} ${n === 1 ? 'installer fits' : 'installers fit'} MDF doors in ${where}. Prices come from their ads${from ? ': ' + from : ''}; the number opens after an SMS code.`,
    },
  },
};
