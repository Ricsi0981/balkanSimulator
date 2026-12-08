import * as THREE from 'three';
import { loadPeople } from '../npc/Rigged';
import { Physics } from '../world/Physics';
import { buildCourtyard, type CourtyardBuild } from '../world/Courtyard';
import { Atmosphere } from '../world/Atmosphere';
import { Props, type Prop } from '../world/Props';
import { PostFX } from '../ui/PostFX';
import { Hud } from '../ui/Hud';
import { Sound } from '../ui/Sound';
import { Input } from './Input';
import { EventBus } from './Events';
import { GameClock, DAY_SECONDS } from './GameClock';
import { Save, type SaveData } from './Save';
import { PlayerState, POCKET_SLOTS } from '../player/PlayerState';
import { PlayerController, SETTINGS } from '../player/PlayerController';
import { QUALITY, loadQuality, saveQuality, type QualityLevel } from './Quality';
import { Hands } from '../player/Hands';
import { Smoke } from '../art/Smoke';
import { Npc } from '../npc/Npc';
import { Rules } from '../social/Rules';
import { Gossip } from '../social/Gossip';
import { Director } from '../social/Director';
import { HardCuts, HARDCUTS } from '../social/HardCuts';
import { Combat } from '../combat/Combat';
import { Conversation } from '../dialogue/Conversation';
import { KeywordReplies } from '../dialogue/TypedReplies';
import { selectLine, type UsageMap } from '../dialogue/select';
import { specificity } from '../dialogue/conditions';
import type { Line } from '../dialogue/types';
import { ITEMS, itemName } from '../data/items';
import { NPC_CARDS } from '../data/npcs';
import generic from '../data/generic.json';
import gossipData from '../data/gossip.json';

const GENERIC_LINES = (generic as { lines: Line[] }).lines;
const REACH = 1.9;
const TALK_RANGE = 4;
const PICKUP_RANGE = 2.3;
const HOURS_PER_SEC = 24 / DAY_SECONDS;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  physics = new Physics();
  bus = new EventBus();
  clock = new GameClock(1, 17);
  input: Input;
  hud = new Hud();
  sound = new Sound();
  player = new PlayerState();
  controller!: PlayerController;
  hands!: Hands;
  smoke!: Smoke;
  private peakFn: (() => void) | null = null;
  private wispT = 0;
  world!: CourtyardBuild;
  atmosphere!: Atmosphere;
  fx!: PostFX;
  props!: Props;
  npcs: Npc[] = [];
  rules!: Rules;
  conversation!: Conversation;
  combat!: Combat;
  gossip!: Gossip;
  director!: Director;
  hardcuts!: HardCuts;
  usage: UsageMap = {};

  private watchers: THREE.Object3D[] = [];
  private paused = true;
  private frozen = false;
  private hitStopT = 0;
  private flash = 0;
  private debugOn = false;
  private saveT = 0;
  private routineT = 0;
  private globalBarkCd = 5;
  private lastDay = 1;
  private inShop = false;
  private lmbDownAt = -1;
  private elapsed = 0;
  private approachT = new Map<string, number>();
  private mumbleT = 0;
  private lastSubtitleLen = 0;
  private wastedTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[loadQuality()].pixelRatio));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.info.autoReset = false;
    this.input = new Input(canvas);
  }

  async init() {
    await Promise.all([this.physics.init(), loadPeople()]);
    this.world = buildCourtyard(this.scene, this.physics);
    this.atmosphere = new Atmosphere(this.scene, this.world);
    this.props = new Props(this.scene, this.physics);
    this.controller = new PlayerController(this.physics, this.input, this.player);
    this.scene.add(this.controller.camera);
    this.hands = new Hands(this.controller.camera);
    this.hands.onPeak(() => { const f = this.peakFn; this.peakFn = null; f?.(); });
    this.smoke = new Smoke(this.scene);
    this.fx = new PostFX(this.renderer, this.scene, this.controller.camera);

    for (const card of NPC_CARDS) this.npcs.push(new Npc(card, this.physics, this.scene));
    this.spawnWatchers();

    this.rules = new Rules({
      player: this.player,
      clock: this.clock,
      bus: this.bus,
      worldEvent: (tag, npc) => this.worldEvent(tag, npc),
      fistsRaised: () => this.player.fists,
    });
    this.gossip = new Gossip(this.npcs, (gossipData as { mutations: Record<string, string> }).mutations, this.physics, this.clock, this.world.watcherSpots);
    this.combat = new Combat(this.player, {
      bark: (npc, topic) => this.bark(npc, topic, true),
      worldEvent: (tag, npc) => this.worldEvent(tag, npc),
      lose: (npc) => this.loseFight(npc),
      surrender: (npc) => { npc.brain = 'talk'; this.conversation.start(npc, 'surrender'); },
      flee: (npc) => this.stormOff(npc, 1),
      cameraKick: (s) => { this.controller.kick(s); this.flash = Math.max(this.flash, s * 0.08); },
      hitStop: (s) => (this.hitStopT = s),
      toast: (t) => this.hud.toast(t),
      sound: (k) => this.sound.hit(k),
      playerPos: () => this.controller.position,
    });
    this.conversation = new Conversation(this.rules, this.hud, this.input, this.player, this.usage, new KeywordReplies(), {
      onEnd: (npc, how, hc) => this.onConversationEnd(npc, how, hc),
      distanceTo: (npc) => npc.position.distanceTo(this.controller.position),
    });
    this.director = new Director({
      npcs: this.npcs,
      player: this.player,
      playerPos: () => this.controller.position,
      approachScore: (npc) => {
        const l = this.pickLine(npc, 'approach');
        return l ? specificity(l.when) + (l.weight ?? 0) - (this.usage[l.id] ?? 0) * 1.5 : null;
      },
      busy: () => this.conversation.active || this.combat.active || this.npcs.some((n) => n.brain === 'approach') || this.hardcuts.running,
      startApproach: (npc) => { npc.brain = 'approach'; this.approachT.set(npc.id, 0); },
    });
    this.hardcuts = new HardCuts({
      hud: this.hud,
      rules: this.rules,
      clock: this.clock,
      npcs: this.npcs,
      teleport: (spot) => this.teleport(spot),
      freeze: (on) => (this.frozen = on),
      afterWake: (def) => {
        this.resetDay();
        if (def.decor === 'candles') this.spawnCandles(this.controller.position);
        this.autosave();
      },
    });

    for (const ps of this.world.propSpawns) this.props.spawn(PlayerState.stack(ps.item), ps.pos);

    const save = Save.load();
    if (save) this.loadSave(save);
    else {
      const door = this.world.spots.flat_door;
      this.controller.spawn(door.pos.clone(), door.face + Math.PI);
      this.player.give('cigarettes');
    }
    this.lastDay = this.clock.day;
    this.placeNpcsNow();

    addEventListener('resize', () => this.resize());
    addEventListener('beforeunload', () => this.autosave());
    this.bus.on('player:bought', () => this.sound.hit('coin'));
  }

  // ---------- Flow ----------

  start() {
    this.sound.init();
    this.controller.onStep = (run) => {
      const p = this.controller.position;
      const onPath = Math.abs(p.z + 19) < 2 || (Math.abs(p.x + 8) < 1.5 && p.z > -19 && p.z < 15) || (Math.abs(p.z - 15) < 1.5 && p.x > -9 && p.x < 17) || Math.abs(p.x + 28) < 2 || (Math.abs(p.x - 14) < 1.5 && p.z > -17 && p.z < 5);
      this.sound.step(this.inShop ? 'tile' : onPath ? 'concrete' : 'grass', run);
    };
    this.paused = false;
    this.input.lock();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (!p) this.input.lock();
  }

  get isPaused() { return this.paused; }

  run() {
    let last = performance.now();
    const loop = (now: number) => {
      const raw = (now - last) / 1000;
      const dt = Math.min(0.05, raw);
      last = now;
      this.fps += (1 / Math.max(raw, 1e-3) - this.fps) * 0.05;
      this.renderer.info.reset();
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private fps = 60;

  private frame(dt: number) {
    this.elapsed += dt;
    if (!this.paused && !this.frozen) {
      if (this.hitStopT > 0) this.hitStopT -= dt; // freeze on a solid hit
      else this.update(dt);
    }
    this.input.endFrame();
    this.flash = Math.max(0, this.flash - dt * 0.6);
    this.atmosphere.update(this.clock, this.controller.position, this.elapsed);
    const pain = Math.max(0, (70 - this.player.health) / 60);
    this.fx.render(this.elapsed, pain, Math.max(0, this.player.drunk - 1) / 5, this.flash);
  }

  private update(dt: number) {
    const p = this.player;
    this.clock.tick(dt);
    if (this.clock.day !== this.lastDay) { this.lastDay = this.clock.day; this.resetDay(); }
    p.tick(dt, HOURS_PER_SEC);
    this.handleInput();
    this.controller.update(dt);
    const moving = Math.hypot(this.input.held('KeyW') || this.input.held('KeyS') ? 1 : 0, this.input.held('KeyA') || this.input.held('KeyD') ? 1 : 0);
    this.hands.update(dt, p, moving, this.controller.lookDelta);
    this.smoke.update(dt);
    this.world.dressing.update(this.elapsed, 0.5);
    // A lit cigarette smokes on its own.
    if (this.hands.emberWorld) {
      this.wispT -= dt;
      if (this.wispT <= 0) {
        this.wispT = 0.09;
        this.smoke.emit(this.hands.emberWorld, new THREE.Vector3((Math.random() - 0.5) * 0.02, 0.12, (Math.random() - 0.5) * 0.02), 0.01, 1.6, 0.18, 6);
      }
    }

    this.updateNpcs(dt);
    this.conversation.update(dt);
    this.combat.update(dt);
    this.gossip.update(dt, (n) => n.brain === 'talk' || n.brain === 'fight' || n.brain === 'standoff');
    this.director.update(dt);
    this.props.update(dt);
    this.checkThrownHits();
    this.physics.step();
    this.updateMumble(dt);
    this.updateWatchers();
    this.updateShop();
    this.updatePrompt();
    this.hud.update(dt);
    this.sound.setLampBuzz(this.atmosphere.night);
    this.sound.ambience(dt, this.atmosphere.night, this.inShop);

    // Wasted: you fall over, hard cut.
    if (p.drunk >= 6 && !this.hardcuts.running) {
      this.wastedTimer += dt;
      if (this.wastedTimer > 5) { this.wastedTimer = 0; this.endEverything(); void this.hardcuts.run('wasted'); }
    } else this.wastedTimer = 0;

    this.saveT += dt;
    if (this.saveT > 30) { this.saveT = 0; this.autosave(); }
    if (this.debugOn) this.hud.debug(true, this.debugText());
  }

  // ---------- Input ----------

  private handleInput() {
    const i = this.input;
    const p = this.player;
    const talking = this.conversation.active;
    const focus = this.focusTarget();

    // RMB: raise fists (a threat people react to) / block in a fight.
    const rmb = i.held('Mouse2');
    if (i.pressed('Mouse2')) this.combat.notifyBlockPressed();
    p.blocking = rmb && this.combat.active;
    const wasFists = p.fists;
    p.fists = rmb && !this.combat.active && !p.carrying;
    if (p.fists && !wasFists && !talking && focus.npc && focus.dist < TALK_RANGE && focus.npc.brain === 'routine') {
      // Raise your fists at someone: they react.
      this.conversation.start(focus.npc, this.pickLine(focus.npc, 'fists') ? 'fists' : 'hello');
    }

    // LMB: tap quick hit / hold heavy hit / use held item.
    if (i.pressed('Mouse0')) this.lmbDownAt = this.elapsed;
    if (i.released('Mouse0') && this.lmbDownAt >= 0) {
      const heavy = this.elapsed - this.lmbDownAt > 0.4;
      this.lmbDownAt = -1;
      this.primaryAction(heavy, focus.npc && focus.dist < REACH ? focus.npc : null);
    }

    if (i.pressed('KeyQ')) {
      this.hands.play('kick');
      const t = focus.npc && focus.dist < REACH ? focus.npc : null;
      if (t) { if (this.conversation.npc === t) this.conversation.end('fight'); this.worldEvent(`kicked_${t.id}`, t); this.combat.playerKick(t); }
      else this.sound.hit('whoosh');
    }

    if (i.pressed('KeyF') && p.hands) this.throwHeld();
    if (i.pressed('KeyG') && !talking && p.hands) this.dropHeld();
    if (i.wheel !== 0 && !talking) p.cycle(i.wheel > 0 ? 1 : -1);

    if (i.pressed('KeyE') && !talking && !this.combat.active) {
      if (focus.npc && focus.dist < TALK_RANGE && focus.npc.brain !== 'leaving') this.talkTo(focus.npc);
      else if (focus.prop && focus.dist < PICKUP_RANGE) this.pickUp(focus.prop);
    }
    if (i.pressed('KeyT') && !talking && focus.npc && focus.dist < TALK_RANGE && !this.combat.active) {
      this.talkTo(focus.npc);
      void this.conversation.typeReply().then(() => this.input.lock());
    }

    if (i.pressed('F3')) { this.debugOn = !this.debugOn; this.hud.debug(this.debugOn); }
    if (i.pressed('F4')) { this.clock.hours += 1; this.hud.toast(this.clock.label()); }
    if (i.held('Tab')) this.hud.showWallet(true, this.walletHtml()); else this.hud.showWallet(false);
  }

  private talkTo(npc: Npc) {
    npc.brain = 'talk';
    npc.target = null;
    const topic = this.player.fists && this.pickLine(npc, 'fists') ? 'fists' : 'hello';
    this.conversation.start(npc, topic);
  }

  private primaryAction(heavy: boolean, target: Npc | null) {
    const p = this.player;
    if (target && (this.combat.active || !this.isUsable(p.holding) || heavy)) {
      if (this.conversation.npc === target) this.conversation.end('fight');
      this.hands.play('swing');
      this.worldEvent(target.card.invincible ? `swung_at_${target.id}` : `hit_${target.id}`, target);
      target.nudge('like', -3);
      this.combat.playerAttack(target, heavy);
      return;
    }
    if (p.hands && this.isUsable(p.hands.id)) { this.useHeld(); return; }
    this.hands.play('swing');
    this.sound.hit('whoosh');
  }

  private isUsable(id: string | null) {
    if (!id) return false;
    const d = ITEMS[id];
    return !!d?.use || !!d?.lights || id === 'butt';
  }

  private useHeld() {
    const p = this.player;
    const s = p.hands!;
    const def = ITEMS[s.id];
    if (this.hands.busy) return;

    // Cigarettes: take one out, light it, and it's in your fingers.
    if (def.lights) {
      this.hands.play('light');
      setTimeout(() => this.sound.hit('click'), 650);
      setTimeout(() => this.sound.hit('flame'), 760);
      this.peakFn = () => {
        const pack = p.hands;
        if (!pack || pack.id !== s.id) return;
        pack.uses -= 1;
        p.hands = PlayerState.stack(def.lights!);
        // The pack goes back in your pocket (or on the ground if your pockets are full).
        if (pack.uses > 0) {
          if (p.pockets.length < POCKET_SLOTS) p.pockets.push(pack);
          else this.props.spawn(pack, this.controller.position.clone().add(new THREE.Vector3(0, 0.3, 0)));
        }
        this.hands.burn = 1;
        this.sound.hit('inhale');
        this.worldEvent('smoked', null);
        setTimeout(() => this.smoke.exhale(this.hands.mouthWorld(this.controller.camera), this.controller.forward()), 900);
      };
      return;
    }

    // A finished cigarette: flick the butt away.
    if (s.id === 'butt') {
      this.hands.play('flick');
      this.peakFn = () => {
        if (p.hands?.id !== 'butt') return;
        const b = p.hands;
        p.hands = null;
        const dir = this.controller.forward();
        this.props.spawn(b, this.controller.camera.position.clone().addScaledVector(dir, 0.4).add(new THREE.Vector3(0.1, -0.15, 0)), dir.multiplyScalar(6).add(new THREE.Vector3(0, 2, 0)));
        this.sound.hit('whoosh');
      };
      return;
    }

    const first = s.uses === (def.uses ?? 1);
    const smoking = s.id === 'cigarette_lit';
    this.hands.play(smoking ? 'puff' : 'drink');
    if (!smoking && first && (s.id === 'beer' || s.id === 'energy')) this.sound.hit(s.id === 'beer' ? 'pop' : 'click');
    this.peakFn = () => {
      if (p.hands !== s) return;
      this.sound.hit(smoking ? 'inhale' : 'gulp');
      this.rules.apply(def.use, null);
      s.uses -= 1;
      if (smoking) {
        this.hands.burn = s.uses / (def.uses ?? 8);
        setTimeout(() => this.smoke.exhale(this.hands.mouthWorld(this.controller.camera), this.controller.forward()), 800);
      }
      if (first && !smoking) this.worldEvent(s.id === 'beer' ? 'drank_beer' : s.id === 'energy' ? 'drank_energy' : `used_${s.id}`, null);
      this.bus.emit('player:used', { item: s.id });
      if (s.uses <= 0) p.hands = def.leaves ? PlayerState.stack(def.leaves) : null;
      if (p.drunk >= 3 && first && s.id === 'beer') this.hud.toast(p.drunk >= 5 ? 'The ground is closer than usual.' : 'You feel brave.');
    };
  }

  private throwHeld() {
    const p = this.player;
    const s = p.hands!;
    p.hands = null;
    s.wear += 2; // throwing uses 2 hits of its life
    const cam = this.controller.camera;
    const dir = this.controller.forward();
    const pos = cam.position.clone().addScaledVector(dir, 0.6);
    const strength = ITEMS[s.id]?.twoHanded ? 7 : 14;
    this.props.spawn(s, pos, dir.multiplyScalar(strength).add(new THREE.Vector3(0, 1.5, 0)));
    this.hands.play('throw');
    this.sound.hit('whoosh');
  }

  private dropHeld() {
    const s = this.player.hands!;
    this.player.hands = null;
    const pos = this.controller.camera.position.clone().addScaledVector(this.controller.forward().setY(0).normalize(), 0.7);
    pos.y -= 0.6;
    this.props.spawn(s, pos);
  }

  private pickUp(prop: Prop) {
    if (this.player.give(prop.stack.id)) {
      // Keep wear/uses: it's the same bottle.
      const slot = this.player.hands?.id === prop.stack.id && this.player.hands.wear === 0 ? this.player.hands : this.player.pockets.find((s) => s.id === prop.stack.id && s.wear === 0);
      if (slot) Object.assign(slot, prop.stack);
      this.props.remove(prop);
      this.hud.toast(`+ ${itemName(prop.stack.id)}`);
      if (prop.stack.id === 'car_part') this.worldEvent('took_feri_part', null);
    } else this.hud.toast('Your hands are full.');
  }

  private checkThrownHits() {
    for (const pr of this.props.list) {
      if (pr.flying <= 0) continue;
      const t = pr.body.translation();
      const pos = new THREE.Vector3(t.x, t.y, t.z);
      for (const n of this.npcs) {
        if (!n.visible) continue;
        const chest = n.position.clone().setY(n.position.y + n.card.height * 0.6);
        if (chest.distanceTo(pos) > 0.65) continue;
        pr.flying = 0;
        const def = ITEMS[pr.stack.id];
        if (this.conversation.npc === n) this.conversation.end('fight');
        this.worldEvent(`threw_at_${n.id}`, n);
        n.nudge('like', -3);
        this.combat.thrownHit(n, def?.throwDamage ?? 5);
        this.flash = 0.05;
        if (pr.stack.wear >= (def?.durability ?? 1)) {
          this.sound.hit('break');
          this.hud.toast(`${itemName(pr.stack.id)} breaks.`);
          this.props.remove(pr);
        }
        return;
      }
    }
  }

  /** What's under the crosshair: an NPC or a prop. */
  private focusTarget(): { npc: Npc | null; prop: Prop | null; dist: number } {
    const cam = this.controller.camera;
    const fwd = this.controller.forward();
    const hit = this.physics.raycast(cam.position, fwd, 6, this.controller.collider);
    // People are easy to target: a forgiving cone toward their body, not a pixel-perfect ray.
    let best: Npc | null = null;
    let bestDist = Infinity;
    for (const n of this.npcs) {
      if (!n.visible) continue;
      const base = n.position;
      const top = base.y + n.card.height;
      const y = Math.min(Math.max(cam.position.y + fwd.y * base.distanceTo(cam.position), base.y + 0.4), top);
      const p = new THREE.Vector3(base.x, y, base.z);
      const to = p.clone().sub(cam.position);
      const dist = to.length();
      if (dist > 6 || dist >= bestDist) continue;
      const angle = fwd.angleTo(to);
      if (angle > Math.atan2(0.45, dist) + 0.06) continue;
      if (hit && hit.owner?.kind === 'static' && hit.toi < dist - 0.5) continue;
      best = n;
      bestDist = dist;
    }
    if (best && (!hit || hit.owner?.kind !== 'prop' || hit.toi > bestDist)) return { npc: best, prop: null, dist: bestDist };
    if (hit?.owner?.kind === 'npc') {
      const id = hit.owner.id;
      return { npc: this.npcs.find((n) => n.id === id) ?? null, prop: null, dist: hit.toi };
    }
    if (hit?.owner?.kind === 'prop') return { npc: null, prop: this.props.get(hit.owner.id) ?? null, dist: hit.toi };
    // Forgiving: in a fight, your opponent counts as in focus if roughly in front.
    const opp = this.combat.npc;
    if (opp) {
      const d = opp.position.clone().setY(cam.position.y).sub(cam.position);
      const dist = d.length();
      if (d.normalize().dot(this.controller.forward().setY(0).normalize()) > 0.8) return { npc: opp, prop: null, dist };
    }
    return { npc: null, prop: null, dist: Infinity };
  }

  private updatePrompt() {
    if (this.conversation.active || this.combat.active) { this.hud.prompt(null); return; }
    const f = this.focusTarget();
    if (f.npc && f.dist < TALK_RANGE && f.npc.brain !== 'leaving') this.hud.prompt('E', `Talk to ${f.npc.card.name}`);
    else if (f.prop && f.dist < PICKUP_RANGE) this.hud.prompt('E', `Pick up ${itemName(f.prop.stack.id).toLowerCase()}`);
    else this.hud.prompt(null);
  }

  // ---------- NPCs ----------

  pickLine(npc: Npc, topic: string): Line | null {
    const ctx = this.rules.ctx(npc);
    return selectLine(npc.card.lines, topic, ctx, this.usage) ?? selectLine(GENERIC_LINES, topic, ctx, this.usage);
  }

  /** Short line said in passing, not a conversation. */
  bark(npc: Npc, topic: string, force = false): boolean {
    if (!force && (this.conversation.active || this.globalBarkCd > 0 || npc.barkCooldown > 0)) return false;
    const line = this.pickLine(npc, topic);
    if (!line) return false;
    this.usage[line.id] = (this.usage[line.id] ?? 0) + 1;
    const res = this.rules.apply(line.do, npc);
    res.notes.forEach((n) => this.hud.toast(n));
    this.hud.bark(npc.card.name, this.rules.text(line.say, npc).replace(/\s*\|\s*/g, ' '));
    this.mumbleFor(npc, line.say.length);
    npc.barkCooldown = 40;
    this.globalBarkCd = 9;
    return true;
  }

  private routineSpotFor(npc: Npc): string {
    if (npc.awayUntil > this.clock.hours) return 'home';
    const slot = npc.card.routine.find((r) => this.clock.within(r.from, r.to));
    return slot?.at ?? 'home';
  }

  private homeSpot(npc: Npc) {
    return this.world.spots[`home_${npc.id}`] ?? this.world.spots.flat_door;
  }

  /** Put everyone where their routine says, instantly (load / hard cut). */
  private placeNpcsNow() {
    for (const n of this.npcs) {
      const at = this.routineSpotFor(n);
      n.at = at;
      n.brain = 'routine';
      if (at === 'home') { n.show(false); n.setPosition(this.homeSpot(n).pos); continue; }
      const spot = this.world.spots[at];
      n.routineSpot = spot;
      n.show(true);
      n.setPosition(spot.pos, spot.face);
    }
  }

  private updateNpcs(dt: number) {
    this.globalBarkCd = Math.max(0, this.globalBarkCd - dt);
    this.routineT -= dt;
    const pp = this.controller.position;
    const checkRoutine = this.routineT <= 0;
    if (checkRoutine) this.routineT = 1;

    for (const n of this.npcs) {
      n.update(dt, pp);
      if (n.brain === 'approach') {
        const t = (this.approachT.get(n.id) ?? 0) + dt;
        this.approachT.set(n.id, t);
        if (this.conversation.active || this.combat.active || t > 30) {
          n.brain = 'routine';
          if (t > 30) this.bark(n, 'gave_up', true);
          continue;
        }
        n.walkTo(pp, n.position.distanceTo(pp) > 8);
        if (n.position.distanceTo(pp) < 1.5) {
          n.target = null;
          this.controller.glanceAt(n.headPos);
          this.conversation.start(n, 'approach');
        }
        continue;
      }
      if (n.brain === 'leaving') {
        if (!n.target) { n.show(false); n.brain = 'routine'; n.at = 'home'; }
        continue;
      }
      if (n.brain !== 'routine' || !checkRoutine) continue;

      const want = this.routineSpotFor(n);
      if (want !== n.at) {
        n.at = want;
        if (want === 'home') {
          n.walkTo(this.homeSpot(n).pos);
          n.brain = 'leaving';
        } else {
          if (!n.visible) { n.setPosition(this.homeSpot(n).pos); n.show(true); }
          n.routineSpot = this.world.spots[want];
          n.walkTo(n.routineSpot.pos);
        }
      } else if (n.visible && !n.target && n.routineSpot && n.position.distanceTo(n.routineSpot.pos) < 0.3) {
        n.group.rotation.y = n.routineSpot.face;
      }
      // Barks in passing
      if (n.visible && !this.conversation.active && !this.combat.active && n.position.distanceTo(pp) < (n.card.gossipHub ? 9 : 6)) {
        this.bark(n, 'bark');
      }
    }
  }

  private stormOff(npc: Npc, hours: number) {
    npc.awayUntil = this.clock.hours + hours;
    npc.brain = 'leaving';
    npc.at = 'home';
    npc.walkTo(this.homeSpot(npc).pos, true);
  }

  private onConversationEnd(npc: Npc, how: string, hardcut?: string) {
    this.controller.lookTarget = null;
    npc.look(null);
    npc.esc = Math.max(0, npc.esc - 1);
    switch (how) {
      case 'fight':
        this.combat.startFight(npc);
        break;
      case 'leave':
        this.stormOff(npc, 1.5);
        break;
      case 'hardcut':
        npc.brain = 'routine';
        this.endEverything();
        void this.hardcuts.run(hardcut!);
        break;
      default:
        npc.brain = 'routine';
        if (npc.routineSpot) npc.walkTo(npc.routineSpot.pos);
    }
  }

  private endEverything() {
    if (this.conversation.active) this.conversation.end('ended');
    this.combat.end();
  }

  private loseFight(npc: Npc) {
    this.worldEvent(`lost_to_${npc.id}`, npc);
    npc.brain = 'routine';
    const id = `lost_to_${npc.id}`;
    void this.hardcuts.run(HARDCUTS[id] ? id : 'lost_fight');
  }

  private teleport(spotName: string) {
    const s = this.world.spots[spotName] ?? this.world.spots.flat_door;
    this.controller.spawn(s.pos.clone(), s.face + Math.PI);
    this.placeNpcsNow();
  }

  private resetDay() {
    for (const n of this.npcs) {
      n.esc = 0;
      n.health = n.card.health;
      if (n.mood === 'angry' || n.mood === 'scared') n.mood = n.card.startMood;
    }
    this.player.flags.delete('banned');
    this.player.hurtToday = false;
  }

  // ---------- Social plumbing ----------

  worldEvent(tag: string, npc: Npc | null) {
    const seen = this.gossip.witness(tag, this.controller.eye, npc);
    this.bus.emit('world:event', { tag, npc: npc?.id });
    // Fighting inside the ABC gets you banned for the day.
    if (this.inShop && /^(hit|kicked|threw_at|fought)_/.test(tag)) {
      this.player.flags.add('banned');
      const marika = this.npcs.find((n) => n.card.shopkeeper);
      marika?.remember('fought_in_shop', 'saw', this.clock.day, true);
    }
    return seen;
  }

  private updateShop() {
    const inside = this.world.abcBounds.containsPoint(this.controller.position);
    if (inside && !this.inShop) {
      const m = this.npcs.find((n) => n.card.shopkeeper && n.visible);
      if (m && !this.conversation.active) { m.barkCooldown = 0; this.globalBarkCd = 0; this.bark(m, 'enter_shop'); }
    }
    this.inShop = inside;
  }

  // ---------- Presentation ----------

  private mumbleFor(npc: Npc, chars: number) {
    const pitch = npc.card.id === 'bozsi' ? 330 : npc.card.id === 'marika' ? 260 : 150;
    const n = Math.min(14, Math.ceil(chars / 6));
    for (let k = 0; k < n; k++) setTimeout(() => this.sound.mumble(pitch), k * 95);
    npc.talk(n * 0.095 + 0.2);
  }

  private updateMumble(dt: number) {
    // Mumble while an NPC's subtitle is typing out.
    const npc = this.conversation.npc;
    if (!npc) { this.lastSubtitleLen = 0; return; }
    npc.look(this.controller.eye);
    this.mumbleT -= dt;
    const el = document.querySelector('#subtitle .what');
    const len = el?.textContent?.length ?? 0;
    const who = document.querySelector('#subtitle .who')?.textContent ?? '';
    if (len > this.lastSubtitleLen && this.mumbleT <= 0 && who !== 'You:') {
      this.sound.mumble(npc.card.id === 'bozsi' ? 330 : npc.card.id === 'marika' ? 260 : 150);
      this.mumbleT = 0.09;
      npc.talk(0.22);
    }
    this.lastSubtitleLen = len;
  }

  /** Proof of last night: a ring of candles, some still lit. */
  private spawnCandles(center: THREE.Vector3) {
    const wax = new THREE.MeshStandardMaterial({ color: '#efe6cf', roughness: 0.6 });
    const flame = new THREE.MeshBasicMaterial({ color: '#ffb84a' });
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12 + Math.random() * 0.1, 8), wax);
      c.position.set(center.x + Math.cos(a) * 1.4, 0.08, center.z + Math.sin(a) * 1.4);
      this.scene.add(c);
      if (Math.random() < 0.6) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), flame);
        f.position.copy(c.position).setY(0.22);
        f.scale.y = 1.8;
        this.scene.add(f);
      }
    }
  }

  private spawnWatchers() {
    const mat = new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 1 });
    for (const pos of this.world.watcherSpots) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 0.25), mat);
      body.position.y = 0.35;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat);
      head.position.y = 0.85;
      g.add(body, head);
      g.position.copy(pos).setY(pos.y - 0.6);
      this.scene.add(g);
      this.watchers.push(g);
    }
  }

  private updateWatchers() {
    const pp = this.controller.position;
    for (const w of this.watchers) {
      const d = pp.clone().sub(w.position);
      w.rotation.y = Math.atan2(d.x, d.z);
    }
  }

  private walletHtml() {
    const p = this.player;
    const list = [p.hands ? `<b>In hands:</b> ${itemName(p.hands.id)}${p.hands.uses > 1 ? ` (${p.hands.uses})` : ''}` : '<b>In hands:</b> nothing']
      .concat(p.pockets.map((s) => `• ${itemName(s.id)}${s.uses > 1 ? ` (${s.uses})` : ''}`));
    return `<b>${p.money} Ft</b>${p.debt ? ` · owes Marika ${p.debt} Ft` : ''}<br>${this.clock.label()}<br>${list.join('<br>')}<br><i>${p.drunkLevel}${p.wired >= 1 ? ', wired' : ''}${p.health < 60 ? ', hurt' : ''}</i>`;
  }

  private debugText() {
    const lines = [
      `${this.clock.label()} (${this.clock.timeOfDay})  ${this.fps.toFixed(0)} fps  ${this.renderer.info.render.calls} draws  ${(this.renderer.info.render.triangles / 1000).toFixed(0)}k tris  [${loadQuality()}]`,
      `money ${this.player.money}  debt ${this.player.debt}  hp ${this.player.health.toFixed(0)}  sta ${this.player.stamina.toFixed(0)}  drunk ${this.player.drunk.toFixed(2)}  wired ${this.player.wired.toFixed(2)}`,
      `flags: ${[...this.player.flags].join(', ') || '-'}`,
      `director: next in ${this.director.timer.toFixed(0)}s, last: ${this.director.note || '-'}`,
      '',
    ];
    for (const n of this.npcs) {
      lines.push(`${n.card.name} [${n.brain}${n.visible ? '' : ', home'}] mood ${n.mood} like ${n.like} resp ${n.respect} fear ${n.fear} esc ${n.esc} hp ${n.health.toFixed(0)}`);
      lines.push('   ' + n.memories.slice(-8).map((m) => `${m.tag}(${m.kind[0]}${m.hops || ''})`).join(' '));
    }
    lines.push('', 'gossip:');
    lines.push(...this.gossip.log.slice(0, 8).map((g) => `  ${g.t}  ${g.text}`));
    return lines.join('\n');
  }

  private resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.fx.setSize(innerWidth, innerHeight);
    this.controller.camera.aspect = innerWidth / innerHeight;
    this.controller.camera.updateProjectionMatrix();
  }

  // ---------- Save ----------

  autosave() {
    if (!this.controller?.body) return;
    const pos = this.controller.position;
    const data: SaveData = {
      version: 1,
      hours: this.clock.hours,
      player: this.player.toJSON(),
      pos: [pos.x, pos.y, pos.z],
      yaw: this.controller.yaw,
      npcs: Object.fromEntries(this.npcs.map((n) => [n.id, n.toSave()])),
      usage: this.usage,
    };
    Save.write(data);
  }

  private loadSave(d: SaveData) {
    this.clock.hours = d.hours;
    this.player.load(d.player);
    Object.assign(this.usage, d.usage);
    for (const n of this.npcs) if (d.npcs[n.id]) n.load(d.npcs[n.id]);
    this.controller.spawn(new THREE.Vector3(...d.pos), d.yaw);
  }

  /** Switch graphics preset live (pixel ratio, MSAA, shadows, bloom). */
  applyQuality(q: QualityLevel) {
    const p = QUALITY[q];
    saveQuality(q);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, p.pixelRatio));
    this.atmosphere.setShadowQuality(p.shadowMap, p.shadowRange);
    this.fx.setQuality(p.msaa, p.bloom);
    this.resize();
  }

  applySettings(fov: number, bob: boolean) {
    SETTINGS.fov = fov;
    SETTINGS.headBob = bob;
  }
}

