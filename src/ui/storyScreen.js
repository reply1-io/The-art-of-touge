// The story's screens: the ads you start with, your phone and garage, talking face to face, and
// the lines that pop up in a race.
import { STORY, EPILOGUE, FAULTS, LISTINGS, RARE, CHECKS_BEFORE_BUYING, START_CASH, haggled } from '../game/story.js';
import { money } from '../game/wallet.js';
import { portrait, UNKNOWN } from './portraits.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const button = (cls, text, onClick) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

export class StoryScreen {
  // ctx: { root, talk, bubble, story, wallet, car: { id, name }, onBuy(listing), onRace(rival),
  // onDrive(), onShop(), onLeave(), onRestart(), onRepair() }
  constructor(ctx) {
    Object.assign(this, ctx);
    this.openAd = null;
    this.note = '';
    this.sureOver = false;
    this.bubbleTimer = 0;
  }

  get isOpen() {
    return !this.root.classList.contains('hidden');
  }
  open(note = '') {
    this.note = note;
    this.sureOver = false;
    this.root.classList.remove('hidden');
    this.render();
  }
  close() {
    this.root.classList.add('hidden');
  }

  render() {
    const top = el('header', 'st-head');
    top.append(el('h2', '', this.story.s.bought ? 'STORY' : 'YOU NEED A CAR'), el('span', 'st-cash', money(this.wallet.balance)), button('st-link', 'FREE PLAY', () => this.onLeave()));
    const body = el('div', 'st-body');
    body.append(...(this.story.s.bought ? [this.#phone(), this.#garage()] : this.#ads()));
    this.root.replaceChildren(top, body);


  }

  // ---- The ads ----
  #ads() {
    if (this.openAd) return [this.#ad(this.openAd)];
    const list = el('div', 'st-ads');
    for (const l of LISTINGS) {
      const b = button('st-ad', null, () => {
        this.openAd = l;
        this.note = '';
        this.render();
      });
      const sw = el('i', 'st-paint');
      sw.style.background = l.paint;
      b.append(sw, el('strong', '', l.title), el('span', 'st-price', money(l.price)), el('p', '', `"${l.ad}"`), el('small', '', `Seller: ${l.seller}`));
      list.append(b);
    }
    return [el('p', 'st-lead', `You have ${money(START_CASH)} and nothing to drive. These are the only three you can afford. Every one of them has something wrong with it.`), list];
  }

  #ad(l) {
    const found = this.story.foundOn(l.id);
    const left = CHECKS_BEFORE_BUYING - found.length;
    const price = haggled(l, found);
    const box = el('div', 'st-inspect');
    const info = el('div', 'st-col');
    info.append(el('h3', '', l.title), el('p', 'st-dim', `"${l.ad}" Seller: ${l.seller}`));
    const p = el('p', 'st-price st-now', money(price));
    if (price < l.price) p.append(el('s', '', money(l.price)));
    info.append(p, el('p', 'st-dim', left > 0 ? `${l.seller} gives you ${left} more ${left === 1 ? 'check' : 'checks'}. Every problem you find brings the price down.` : `${l.seller} is done waiting. Buy it or walk.`));
    const row = el('div', 'row');
    row.append(
      button('big', `BUY ${money(price)}`, () => this.onBuy(l)),
      button('big ghost', 'BACK', () => {
        this.openAd = null;
        this.render();
      }),
    );
    info.append(row);
    const checks = el('div', 'st-col st-checks');
    for (const [id, f] of Object.entries(FAULTS)) {
      const seen = found.includes(id);
      const bad = seen && l.faults.includes(id);
      const b = button(`st-check${seen ? (bad ? ' bad' : ' good') : ''}`, null, () => {
        if (this.story.check(l.id, id)) this.render();
      });
      b.disabled = seen || left <= 0;
      b.append(el('strong', '', f.check), el('span', '', seen ? (bad ? f.sign : f.fine) : 'Not checked'));
      checks.append(b);
    }
    box.append(info, checks);
    return box;
  }

  // ---- Your phone ----
  #phone() {
    const s = this.story;
    const r = s.rival;
    const col = el('div', 'st-col st-phone');
    const who = el('div', 'st-who');
    const img = el('img', 'st-face');
    img.alt = '';
    img.src = portrait(r ? r.face : UNKNOWN);
    const name = el('div');
    name.append(el('strong', '', r ? r.full : EPILOGUE.name), el('small', '', r ? `${r.title} · ${r.carName}` : 'No number, no name'));
    who.append(img, name);
    const log = el('div', 'st-log');
    for (const t of (r || EPILOGUE).texts) log.append(el('p', 'st-msg', t));
    if (r) log.append(el('p', 'st-msg me', r.reply));
    const tries = r ? s.s.tries[r.id] || 0 : 0;
    if (tries) log.append(el('p', 'st-msg', tries === 1 ? 'Same place. Whenever you\'re ready to lose again.' : 'Still here. Still faster.'));
    col.append(who, log);
    if (r) {
      const prize = [money(r.purse), r.part ? RARE[r.part].name : null, r.winCar ? `his ${r.carName}` : null].filter(Boolean).join(' + ');
      col.append(el('p', 'st-prize', `Win: ${prize}`), button('big', `MEET ${r.name.toUpperCase()}`, () => this.onRace(r)));
    } else col.append(el('p', 'st-prize', 'You\'ve beaten everyone who has come forward so far. More rivals are on the way.'));
    return col;
  }

  // ---- Your car and what's wrong with it ----
  #garage() {
    const s = this.story;
    const id = this.car.id;
    const col = el('div', 'st-col st-garage');
    col.append(el('h3', '', this.car.name));
    const go = el('div', 'row st-go');
    go.append(button('big ghost', 'DRIVE', () => this.onDrive()), button('big ghost', 'TUNING SHOP', () => this.onShop()));
    col.append(go);
    if (this.note) col.append(el('p', 'st-note', this.note));
    if (s.s.faults[id]) {
      const list = el('div', 'st-parts');
      for (const [fid, f] of Object.entries(FAULTS)) {
        const c = s.condition(id, fid);
        const row = el('div', `st-part ${c}`);
        const text = el('div');
        text.append(el('strong', '', c === 'bad' ? f.name : f.check), el('small', '', c === 'bad' ? f.feel : c === 'good' ? f.fine : 'You haven\'t looked yet'));
        row.append(text);
        if (c === 'unknown')
          row.append(
            button('', 'CHECK', () => {
              const bad = s.inspect(id, fid);
              this.note = bad ? f.sign : f.fine;
              this.render();
            }),
          );
        else if (c === 'bad') {
          const b = button('', `FIX ${money(f.fix)}`, () => {
            if (s.repair(id, fid, this.wallet)) {
              this.note = `${f.job}: done.`;
              this.onRepair();
            } else this.note = `That's ${money(f.fix)}. You have ${money(this.wallet.balance)}. Drifting pays, and so does beating people on the road.`;
            this.render();
          });
          if (this.wallet.balance < f.fix) b.classList.add('poor');
          row.append(b);
        } else row.append(el('em', '', 'GOOD'));
        list.append(row);
      }
      col.append(list);
    } else col.append(el('p', 'st-dim', 'Nothing wrong with this one.'));
    for (const p of s.s.parts) {
      const row = el('div', 'st-part rare');
      const text = el('div');
      text.append(el('strong', '', RARE[p].name), el('small', '', RARE[p].blurb));
      row.append(text, el('em', '', 'RARE'));
      col.append(row);
    }
    col.append(
      button('st-link', this.sureOver ? 'TAP AGAIN TO ERASE THE STORY' : 'START OVER', () => {
        if (this.sureOver) return this.onRestart();
        this.sureOver = true;
        this.render();
      }),
    );
    return col;
  }

  // ---- Face to face ----
  // lines: [['r' | 'me', text], ...]. Tap to go on; then done().
  talkTo(rival, lines, done, last = 'CONTINUE') {
    let k = 0;
    const box = this.talk;
    const img = el('img', 'talk-face');
    img.alt = '';
    img.src = portrait(rival.face);
    const name = el('strong');
    const text = el('p');
    const next = el('span', 'talk-next');
    const words = el('div', 'talk-words');
    words.append(name, text, next);
    const card = el('div', 'talk-card');
    card.append(img, words);
    const show = () => {
      const me = lines[k][0] === 'me';
      card.classList.toggle('me', me);
      name.textContent = me ? 'YOU' : rival.name.toUpperCase();
      text.textContent = lines[k][1];
      next.textContent = k === lines.length - 1 ? `${last} \u25b6` : 'TAP \u25b6';
    };
    show();
    const ready = performance.now() + 350; // (so the tap that opened this doesn't skip a line)
    box.onclick = () => {
      if (performance.now() < ready) return;
      if (++k < lines.length) return show();
      box.onclick = null;
      box.classList.add('hidden');
      done();
    };
    box.replaceChildren(card);
    box.classList.remove('hidden');
  }

  // A line during the race.
  say(rival, line) {
    const img = el('img');
    img.alt = '';
    img.src = portrait(rival.face);
    this.bubble.replaceChildren(img, el('p', '', line));
    this.bubble.classList.add('show');
    this.bubbleTimer = 3.2;
  }
  update(dt) {
    if (this.bubbleTimer <= 0) return;
    this.bubbleTimer -= dt;
    if (this.bubbleTimer <= 0) this.bubble.classList.remove('show');
  }
}
export const rivalById = (id) => STORY.find((r) => r.id === id) || null;
