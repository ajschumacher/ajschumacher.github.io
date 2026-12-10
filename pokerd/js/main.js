// App shell: header, navigation, settings.
import { Progress } from './trainer/progress.js';
import { MODULE_BY_ID } from './trainer/modules.js';
import { TrainView } from './ui/train.js';
import { PlayView } from './ui/play.js';
import { LearnView } from './ui/learn.js';
import { ProgressView } from './ui/progressView.js';
import { $, $$ } from './ui/dom.js';

class App {
  constructor() {
    this.progress = new Progress();
    this.views = { train: new TrainView(this), play: new PlayView(this), learn: new LearnView(this), progress: new ProgressView(this) };
    this.main = $('#app');
    this.view = null;
    $$('nav.tabs button').forEach((b) => b.addEventListener('click', () => this.go(b.dataset.v)));
    this.applySettings();
    this.updateHeader();
    const first = !this.progress.s.history.length && !localStorage.getItem('pokerd.seenWelcome');
    if (first) { localStorage.setItem('pokerd.seenWelcome', '1'); this.go('learn'); }
    else this.go('train');
  }

  go(name, opts = {}) {
    const v = this.views[name];
    if (name === 'train' && opts.module && MODULE_BY_ID[opts.module]) {
      if (!this.progress.isUnlocked(opts.module)) this.progress.unlock(opts.module);
      v.selected = opts.module;
      v.spot = null; v.state = 'idle';
    }
    if (name === 'learn') v.open(opts);
    if (this.view && this.view !== v && this.view.leave) this.view.leave();
    this.view = v;
    this.viewName = name;
    $$('nav.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === name));
    v.mount(this.main);
  }

  applySettings() {
    document.body.classList.toggle('twocolor', !this.progress.settings.fourColor);
  }

  updateHeader() {
    const P = this.progress;
    const lp = P.levelProgress();
    const acc = P.accuracy(() => true, 50);
    $('#hdr-stats').innerHTML = `
      <span class="pill" title="Decisions today">🎯 <b>${P.todayCount()}</b> today</span>
      <span class="pill" title="Average rating points over your last 50 decisions">📈 <b>${acc === null ? '—' : Math.round(acc) + '%'}</b> accuracy</span>
      <span class="pill fire" title="Consecutive Good/Best decisions">🔥 <b>${P.s.streak}</b></span>
      <div class="lvl" title="${P.s.xp} XP"><div class="badge" style="--p:${Math.round(lp.frac * 100)}" data-l="${lp.level}"></div><div class="t"><b>${lp.title}</b><span>${lp.into}/${lp.need} XP</span></div></div>`;
  }
}

window.addEventListener('DOMContentLoaded', () => { window.pokerd = new App(); });
