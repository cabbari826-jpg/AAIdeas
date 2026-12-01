// ui/strings.js — all player-facing text, per language. Data only.
B.STRINGS = {
  az: { hint: 'Barmağınızı ekranda sürüşdürün', done: 'Qazon biçildi!', sub: 'Gözəl iş. Vaxt: ', again: 'Yenidən', next: 'Növbəti' },
  ru: { hint: 'Ведите пальцем по экрану', done: 'Газон скошен!', sub: 'Красота. Время: ', again: 'Ещё раз', next: 'Дальше' },
  en: { hint: 'Drag anywhere to drive', done: 'Lawn mowed!', sub: 'Lovely work. Time: ', again: 'Again', next: 'Next' },
};
B.pickStrings = lang => B.STRINGS[lang] || B.STRINGS.en;
