/** All DOM UI. The screen stays nearly empty (design §15): replies, subtitles, what's in your hands. */

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface ReplyView {
  key: number;
  text: string;
  isDefault?: boolean;
}

export class Hud {
  private talk = $('talk');
  private who = $('subtitle').querySelector('.who') as HTMLElement;
  private what = $('subtitle').querySelector('.what') as HTMLElement;
  private replies = $('replies');
  private silenceBar = $('silence').firstElementChild as HTMLElement;
  private barkEl = $('bark');
  private barkTimer = 0;
  private promptEl = $('prompt');
  private crosshair = $('crosshair');
  private toasts = $('toasts');
  private wallet = $('wallet');
  private typedBox = $('typed');
  private typedInput = $<HTMLInputElement>('typed-input');
  private cut = $('hardcut');
  private debugEl = $('debug');

  showTalk(on: boolean) {
    this.talk.classList.toggle('on', on);
    if (on) { this.barkEl.classList.remove('on'); this.barkTimer = 0; }
    if (!on) { this.replies.innerHTML = ''; this.what.textContent = ''; }
  }

  subtitle(speaker: string, text: string) {
    this.who.textContent = speaker;
    if (this.what.textContent !== text) {
      // Restart the fade-in for each new line.
      this.what.style.animation = 'none'; void this.what.offsetWidth; this.what.style.animation = '';
      this.what.textContent = text;
    }
  }

  showReplies(list: ReplyView[]) {
    this.replies.innerHTML = '';
    for (const r of list) {
      const li = document.createElement('li');
      if (r.isDefault) li.className = 'default';
      li.innerHTML = `<b>${r.key}</b>`;
      li.append(document.createTextNode(r.text));
      this.replies.append(li);
    }
  }

  markPicked(index: number) {
    this.replies.children[index]?.classList.add('picked');
  }

  silence(frac: number) {
    this.silenceBar.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
  }

  bark(speaker: string, text: string, seconds = 3.5) {
    this.barkEl.innerHTML = '';
    const w = document.createElement('span');
    w.className = 'who';
    w.textContent = speaker;
    this.barkEl.append(w, document.createTextNode(text));
    this.barkEl.classList.add('on');
    this.barkTimer = seconds;
  }

  prompt(key: string | null, text = '') {
    this.crosshair.classList.toggle('aim', !!key);
    if (!key) { this.promptEl.innerHTML = ''; return; }
    this.promptEl.innerHTML = `<b>${key}</b>`;
    this.promptEl.append(document.createTextNode(text));
  }

  toast(text: string) {
    const d = document.createElement('div');
    d.textContent = text;
    this.toasts.append(d);
    setTimeout(() => d.remove(), 3300);
  }

  showWallet(on: boolean, html = '') {
    this.wallet.classList.toggle('on', on);
    if (on) this.wallet.innerHTML = html;
  }

  /** Opens the "type anything" box. Resolves with the text, or null if cancelled. */
  typed(): Promise<string | null> {
    this.typedBox.classList.add('on');
    this.typedInput.value = '';
    this.typedInput.focus();
    return new Promise((resolve) => {
      const done = (v: string | null) => {
        this.typedInput.removeEventListener('keydown', onKey);
        this.typedBox.classList.remove('on');
        this.typedInput.blur();
        resolve(v);
      };
      const onKey = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === 'Enter') done(this.typedInput.value.trim() || null);
        if (e.key === 'Escape') done(null);
      };
      this.typedInput.addEventListener('keydown', onKey);
    });
  }

  /** Instant black, no fade (design §12). */
  async hardCut(lines: string[]) {
    const box = this.cut.querySelector('.lines') as HTMLElement;
    box.innerHTML = '';
    this.cut.classList.add('on');
    await wait(900);
    for (const l of lines) {
      const d = document.createElement('div');
      d.textContent = l;
      box.append(d);
      await wait(1300);
    }
    await wait(900);
  }

  endHardCut() {
    this.cut.classList.remove('on');
  }

  debug(on: boolean, text = '') {
    this.debugEl.classList.toggle('on', on);
    if (on) this.debugEl.textContent = text;
  }

  update(dt: number) {
    if (this.barkTimer > 0) {
      this.barkTimer -= dt;
      if (this.barkTimer <= 0) this.barkEl.classList.remove('on');
    }
  }
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
