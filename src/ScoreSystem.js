/**
 * ScoreSystem.js — score from completion time, number of moves and puzzle performance.
 *
 *   base                         5000
 * + time bonus      remaining seconds × 8
 * + battery bonus   battery % × 15
 * + room bonus      1000 per solved room
 * − moves penalty   moves × 12        (each lamp reposition / adjustment)
 * − miss penalty    wrong-moment lever pulls × 250
 * − fall penalty    falls into a chasm × 300
 * Final score is clamped at ≥ 0 and graded S / A / B / C / D.
 */
import { store } from './utils/helpers.js';

export class ScoreSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.moves = 0;
    this.misses = 0;
    this.falls = 0;
    this.roomsSolved = 0;
    this.roomTimes = [];
  }

  registerMove() {
    this.moves++;
  }
  registerMiss() {
    this.misses++;
  }
  registerFall() {
    this.falls++;
  }
  registerRoom(elapsed) {
    this.roomsSolved++;
    this.roomTimes.push(elapsed);
  }

  compute({ remaining, battery }) {
    const parts = [
      { label: 'Base', value: 5000 },
      { label: `Time bonus (${Math.ceil(remaining)} s left × 8)`, value: Math.round(remaining * 8) },
      { label: `Battery bonus (${Math.round(battery)}% × 15)`, value: Math.round(battery * 15) },
      { label: `Rooms solved (${this.roomsSolved} × 1000)`, value: this.roomsSolved * 1000 },
      { label: `Moves (${this.moves} × −12)`, value: -this.moves * 12 },
      { label: `Mistimed pulls (${this.misses} × −250)`, value: -this.misses * 250 },
      { label: `Falls (${this.falls} × −300)`, value: -this.falls * 300 },
    ];
    const total = Math.max(0, parts.reduce((s, p) => s + p.value, 0));
    const grade = total >= 13000 ? 'S' : total >= 11000 ? 'A' : total >= 9000 ? 'B' : total >= 7000 ? 'C' : 'D';
    const best = store.get('shadowwalker.best', 0);
    const isBest = total > best;
    if (isBest) store.set('shadowwalker.best', total);
    return { parts, total, grade, best: Math.max(best, total), isBest };
  }
}
