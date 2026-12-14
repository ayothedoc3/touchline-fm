import { FORMATION_IDS } from '../sim/formations';
import { hashHex } from '../sim/hash';
import { formatClock } from '../sim/rules';
import type { FormationId, MatchEvent, MatchState, TeamIndex } from '../sim/types';

export interface HudCallbacks {
  onTogglePause(): void;
  onSpeed(speed: number): void;
  onFormation(team: TeamIndex, formation: FormationId): void;
  onRestart(): void;
}

export const SPEEDS = [1, 2, 4, 8, 16, 32];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Plain DOM overlay: scoreboard, event feed, basic stats and the match controls. */
export class Hud {
  private readonly score = el('div', 'score');
  private readonly clock = el('div', 'clock');
  private readonly phase = el('div', 'phase');
  private readonly feed = el('ul', 'feed');
  private readonly stats = el('div', 'stats');
  private readonly banner = el('div', 'banner');
  private readonly pauseBtn = el('button', '', 'Pause');
  private readonly speedSel = el('select', '');
  private readonly formSel: [HTMLSelectElement, HTMLSelectElement] = [el('select', ''), el('select', '')];
  private readonly hash = el('div', 'hash');
  private bannerUntil = 0;

  constructor(root: HTMLElement, s: MatchState, cb: HudCallbacks) {
    const board = el('div', 'scoreboard');
    const home = el('div', 'team', s.teams[0].data.short);
    home.style.borderLeft = '6px solid ' + s.teams[0].data.colors.shirt;
    const away = el('div', 'team', s.teams[1].data.short);
    away.style.borderRight = '6px solid ' + s.teams[1].data.colors.shirt;
    board.append(home, this.score, away, this.clock);
    root.append(board, this.phase, this.feed, this.stats, this.banner);

    const bar = el('div', 'controls');
    this.pauseBtn.addEventListener('click', () => cb.onTogglePause());
    for (const sp of SPEEDS) {
      const o = el('option', '', sp + 'x');
      o.value = String(sp);
      this.speedSel.append(o);
    }
    this.speedSel.addEventListener('change', () => cb.onSpeed(Number(this.speedSel.value)));
    const restart = el('button', '', 'Restart');
    restart.addEventListener('click', () => cb.onRestart());
    bar.append(this.pauseBtn, label('Speed', this.speedSel));
    ([0, 1] as TeamIndex[]).forEach((t) => {
      const sel = this.formSel[t];
      for (const f of FORMATION_IDS) {
        const o = el('option', '', f);
        o.value = f;
        sel.append(o);
      }
      sel.value = s.teams[t].formation;
      sel.addEventListener('change', () => cb.onFormation(t, sel.value as FormationId));
      bar.append(label(s.teams[t].data.short, sel));
    });
    bar.append(restart, this.hash);
    root.append(bar);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        cb.onTogglePause();
      }
    });
  }

  setSpeed(speed: number): void {
    this.speedSel.value = String(speed);
  }

  setFormations(s: MatchState): void {
    this.formSel[0].value = s.teams[0].formation;
    this.formSel[1].value = s.teams[1].formation;
  }

  clearFeed(): void {
    this.feed.replaceChildren();
  }

  handle(events: MatchEvent[], now: number): void {
    for (const e of events) {
      if (e.type === 'shot' || e.type === 'throwin' || e.type === 'goalkick') continue;
      const li = el('li', e.type, e.minute + "' " + e.text);
      this.feed.prepend(li);
      while (this.feed.children.length > 7) this.feed.lastElementChild?.remove();
      if (e.type === 'goal' || e.type === 'halftime' || e.type === 'fulltime') {
        this.banner.textContent = e.type === 'goal' ? 'GOAL!' : e.text;
        this.banner.classList.add('show');
        this.bannerUntil = now + (e.type === 'fulltime' ? 1e9 : 2500);
      }
    }
  }

  update(s: MatchState, paused: boolean, now: number): void {
    this.score.textContent = s.teams[0].score + ' - ' + s.teams[1].score;
    this.clock.textContent = formatClock(s);
    this.phase.textContent = paused ? 'PAUSED' : s.phase === 'halftime' ? 'HALF TIME' : s.phase === 'fulltime' ? 'FULL TIME' : '';
    this.pauseBtn.textContent = paused ? 'Play' : 'Pause';
    if (now > this.bannerUntil) this.banner.classList.remove('show');
    const a = s.teams[0].stats;
    const b = s.teams[1].stats;
    const poss = a.possessionTicks + b.possessionTicks;
    const pa = poss > 0 ? Math.round((100 * a.possessionTicks) / poss) : 50;
    const rows: [string, string, string][] = [
      [pa + '%', 'Possession', 100 - pa + '%'],
      [String(a.shots), 'Shots', String(b.shots)],
      [String(a.onTarget), 'On target', String(b.onTarget)],
      [String(a.passesCompleted) + '/' + a.passes, 'Passes', String(b.passesCompleted) + '/' + b.passes],
      [String(a.saves), 'Saves', String(b.saves)],
    ];
    this.stats.replaceChildren(
      ...rows.map(([l, m, r]) => {
        const row = el('div', 'row');
        row.append(el('span', 'l', l), el('span', 'm', m), el('span', 'r', r));
        return row;
      }),
    );
    this.hash.textContent = 'seed ' + s.config.seed + ' / hash ' + hashHex(s.hash);
  }
}

function label(text: string, control: HTMLElement): HTMLLabelElement {
  const l = el('label', '', text + ' ');
  l.append(control);
  return l;
}
