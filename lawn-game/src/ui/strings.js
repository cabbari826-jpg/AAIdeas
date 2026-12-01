// ui/strings.js — all player-facing text, per language. Data only.
B.STRINGS = {
  az: { hint: 'Barmağınızı ekranda sürüşdürün', done: 'Qazon biçildi!', sub: 'Gözəl iş. Vaxt: ', again: 'Yenidən', next: 'Növbəti',
    by: { lateMorning: 'Səhər bitənədək', noon: 'Günortayadək', evening: 'Axşamadək', sunset: 'Gün batanadək' },
    pay: 'Ödəniş', onTime: 'Vaxtında', late: 'Gecikmə', flowers: 'Çiçəklər', total: 'Cəmi', spill: 'Daşan benzin',
    refuel: 'Doldur', more: 'Daha bir', home: 'Evə', sunset: 'Gün batdı', partPay: 'Ödəniş ', tapDay: 'Günə başlamaq üçün toxunun', dayN: 'Gün',
    months: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun', 'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'],
    seasons: { spring: 'Yaz', summer: 'Yay', autumn: 'Payız', winter: 'Qış' }, quit: 'Çıxış', noCans: 'Kanistr qalmayıb', borrow: 'Müştəridən benzin al', borrowLine: 'Müştərinin benzini', canEmpty: 'Kanistr boşaldı', job: 'Sifariş', cont: 'Davam et', restart: 'Yenidən başla', settings: 'Ayarlar', soon: 'Tezliklə', exit: 'Menyuya çıx', save: 'Oyunu saxlayaq?', yes: 'Bəli', no: 'Xeyr', newGame: 'Yeni oyun', paused: 'Fasilə', getOff: 'Düş', getOn: 'Min', tooTall: 'Ot çox hündürdür. Düşüb dəryazı götürün', back: 'Biçənəyə qayıdın', tapGauge: 'Benzin göstəricisinə toxunun', empty: 'Benzin bitdi', refTitle: 'Yanacaq', hold: 'Tökmək üçün basılı saxlayın', full: 'Bak doludur!', spilled: 'Bir az daşdı' },
  ru: { hint: 'Ведите пальцем по экрану', done: 'Газон скошен!', sub: 'Красота. Время: ', again: 'Ещё раз', next: 'Дальше',
    by: { lateMorning: 'К концу утра', noon: 'К полудню', evening: 'К вечеру', sunset: 'До заката' },
    pay: 'Оплата', onTime: 'Вовремя', late: 'Опоздание', flowers: 'Клумбы', total: 'Итого', spill: 'Пролит бензин',
    refuel: 'Заправить', more: 'Ещё заказ', home: 'Домой', sunset: 'Солнце село', partPay: 'Оплата за ', tapDay: 'Нажмите, чтобы начать день', dayN: 'День',
    months: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    seasons: { spring: 'Весна', summer: 'Лето', autumn: 'Осень', winter: 'Зима' }, quit: 'Выход', noCans: 'Канистр больше нет', borrow: 'Взять бензин у клиента', borrowLine: 'Бензин клиента', canEmpty: 'Канистра пуста', job: 'Заказ', cont: 'Продолжить', restart: 'Начать заново', settings: 'Настройки', soon: 'Скоро', exit: 'Выйти в меню', save: 'Сохранить игру?', yes: 'Да', no: 'Нет', newGame: 'Новая игра', paused: 'Пауза', getOff: 'Слезть', getOn: 'Сесть', tooTall: 'Трава слишком высокая. Слезьте и возьмите косу', back: 'Вернитесь к косилке', tapGauge: 'Нажмите на датчик бензина', empty: 'Бензин закончился', refTitle: 'Заправка', hold: 'Удерживайте, чтобы налить', full: 'Полный бак!', spilled: 'Немного пролилось' },
  en: { hint: 'Drag anywhere to drive', done: 'Lawn mowed!', sub: 'Lovely work. Time: ', again: 'Again', next: 'Next',
    by: { lateMorning: 'By late morning', noon: 'By noon', evening: 'By evening', sunset: 'By sunset' },
    pay: 'Pay', onTime: 'On time', late: 'Late', flowers: 'Flowers', total: 'Total', spill: 'Spilled fuel',
    refuel: 'Refuel', more: 'Another job', home: 'Go home', sunset: 'The sun has set', partPay: 'Pay for ', tapDay: 'Tap to start the day', dayN: 'Day',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    seasons: { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' }, quit: 'Quit', noCans: 'No cans left', borrow: 'Borrow fuel from the client', borrowLine: "Client's fuel", canEmpty: 'The can is empty', job: 'Job', cont: 'Continue', restart: 'Restart', settings: 'Settings', soon: 'Coming soon', exit: 'Exit to menu', save: 'Save the game?', yes: 'Yes', no: 'No', newGame: 'New game', paused: 'Paused', getOff: 'Get off', getOn: 'Get on', tooTall: 'Grass too tall. Get off and use the scythe', back: 'Walk back to the mower', tapGauge: 'Tap the fuel gauge', empty: 'Out of fuel', refTitle: 'Refuelling', hold: 'Hold to pour', full: 'Tank full!', spilled: 'A little spilled' },
};
B.pickStrings = lang => B.STRINGS[lang] || B.STRINGS.en;
