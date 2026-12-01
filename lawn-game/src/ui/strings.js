// ui/strings.js — all player-facing text, per language. Data only.
B.STRINGS = {
  az: { hint: 'Barmağınızı ekranda sürüşdürün', done: 'Qazon biçildi!', sub: 'Gözəl iş. Vaxt: ', again: 'Yenidən', next: 'Növbəti',
    by: { lateMorning: 'Səhər bitənədək', noon: 'Günortayadək', evening: 'Axşamadək', sunset: 'Gün batanadək' },
    pay: 'Ödəniş', onTime: 'Vaxtında', late: 'Gecikmə', flowers: 'Çiçəklər', total: 'Cəmi' },
  ru: { hint: 'Ведите пальцем по экрану', done: 'Газон скошен!', sub: 'Красота. Время: ', again: 'Ещё раз', next: 'Дальше',
    by: { lateMorning: 'К концу утра', noon: 'К полудню', evening: 'К вечеру', sunset: 'До заката' },
    pay: 'Оплата', onTime: 'Вовремя', late: 'Опоздание', flowers: 'Клумбы', total: 'Итого' },
  en: { hint: 'Drag anywhere to drive', done: 'Lawn mowed!', sub: 'Lovely work. Time: ', again: 'Again', next: 'Next',
    by: { lateMorning: 'By late morning', noon: 'By noon', evening: 'By evening', sunset: 'By sunset' },
    pay: 'Pay', onTime: 'On time', late: 'Late', flowers: 'Flowers', total: 'Total' },
};
B.pickStrings = lang => B.STRINGS[lang] || B.STRINGS.en;
