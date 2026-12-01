// core/calendar.js — the game year: a real 365-day calendar starting on 1 March.
// Seasons follow the months. One job is about one day of sunlight.
// Rust: `struct Calendar { day: u16 }` with the same arithmetic.
B.MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
B.Calendar = class {
  constructor(day = 0) { this.day = day; this.money = 0; this.today = 0; }   // today = earned since the morning      // day 0 = 1 March of year 1
  get year() { return Math.floor(this.day / 365) + 1; }
  // month 0..11 (0 = January) and day of month 1..31
  get date() {
    let d = (this.day + 59) % 365, m = 0;                        // 59 = days in Jan + Feb
    while (d >= B.MONTH_DAYS[m]) { d -= B.MONTH_DAYS[m]; m++; }
    return { month: m, dom: d + 1 };
  }
  get season() {
    const m = this.date.month;
    return m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter';
  }
  advance() { this.day++; this.today = 0; }
};
