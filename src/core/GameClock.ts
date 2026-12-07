export type TimeOfDay = 'day' | 'golden' | 'night' | 'late';

/** One in-game day lasts DAY_SECONDS real seconds (design: about 20 minutes). */
export const DAY_SECONDS = 20 * 60;
const SECONDS_PER_HOUR = DAY_SECONDS / 24;

export class GameClock {
  /** Hours since day 1, 00:00. */
  hours: number;
  paused = false;

  constructor(day = 1, hour = 17) {
    this.hours = (day - 1) * 24 + hour;
  }

  tick(dt: number) {
    if (!this.paused) this.hours += dt / SECONDS_PER_HOUR;
  }

  get day() { return Math.floor(this.hours / 24) + 1; }
  get hour() { return this.hours % 24; }

  get timeOfDay(): TimeOfDay {
    const h = this.hour;
    if (h >= 2 && h < 5) return 'late';
    if (h >= 6 && h < 17) return 'day';
    if (h >= 17 && h < 20.5) return 'golden';
    return 'night';
  }

  /** Jump forward to the next time the clock shows `hour` (used by hard cuts and sleep). */
  advanceTo(hour: number) {
    let target = Math.floor(this.hours / 24) * 24 + hour;
    if (target <= this.hours) target += 24;
    this.hours = target;
  }

  /** True if the current hour is within [from, to), wrapping past midnight. */
  within(from: number, to: number) {
    const h = this.hour;
    return from <= to ? h >= from && h < to : h >= from || h < to;
  }

  label() {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    return `Day ${this.day}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
