# PANEL: plan for step 1, the talk prototype

Design source: `PANEL-complete-project.md` (Part A wins). This file says what step 1 builds, why, and
which foundations it lays for steps 2 to 5.

## Pass criterion

**It makes you laugh.** Everything below serves that. If a system doesn't produce a funny moment
in a 15-minute session, it waits.

## What a 15-minute session should contain

1. You spawn at your stairwell door at golden hour (17:00). Bözsi néni is on the bench, judging.
2. You buy something at the ABC. Marika comments on it, and remembers.
3. Bözsi néni already knows what you bought. Things you do spread, and come back changed.
4. Night falls (~3 real minutes later). Wizard Zoli comes out under the UFO lamp and accuses you
   of stepping in his river. Answering "I'm a wizard too" all the way through ends in a hard cut.
5. Antagonize someone three times and it turns into a (stub) fight. Swing at Bözsi néni and lose.
6. Next time you talk to anyone, they bring up what happened. Or what they *heard* happened.

## Scope of step 1

| In | Out (later step) |
|---|---|
| First-person controller per design §3 (walk/jog/jump, look, hands, head bob, FOV 85) | Ragdolls, full combat feel (step 2) |
| Gray-box courtyard: 4 panel blocks, ABC with interior, bench, UFO lamp, carpet rack, Feri's car, dirt lot | Blender art, baked light (step 3) |
| Rapier physics: player collision, NPC colliders, pickup/throwable props | Breakable meshes |
| Conversation system, data-driven, "most-specific line wins", used lines retire | AI typed replies (interface + offline keyword stub only) |
| Silence, walk-away, interrupting, antagonize escalation (3 steps), offering items | Third parties joining a conversation |
| NPC cards, mood, opinion (like/respect/fear), memory | 60 people (3 now: Marika, Bözsi néni, Wizard Zoli) |
| Witnesses (line of sight + balcony watchers), gossip spread with mutation | |
| Director: who approaches you, when, rhythm, never two insane in a row | |
| ABC: buying, Marika's judgement, credit notebook, empties return | Odd jobs, fight bets |
| Items + player condition: drunk, wired, hurt | Overwired pigeon audio |
| Hard cuts, data-driven | Waking-up explanations from others (partly) |
| Day clock (20 min/day), golden hour → night → 3 AM, routines | Weather |
| Save in localStorage | |
| Fight **stub**: antagonize past the limit → standoff → simple swings/blocks, Bözsi always wins | Real fight system (step 2) |

## Architecture

```
src/
  core/      Game loop, event bus, game clock, save, rng
  world/     Rapier wrapper, courtyard gray-box builder, procedural facade textures, props
  player/    Controller (Rapier kinematic character), condition, inventory, viewmodel hands
  npc/       NPC entity: card (static) + state (mood/opinion/memory) + brain (routine→notice→approach→talk→fight→leave)
  dialogue/  Condition + effect mini-languages, line selector, conversation runner, typed-reply provider
  social/    Witnesses, gossip, Director, hard cuts
  combat/    Fight stub. Same interface step 2 will implement for real
  ui/        Subtitles, replies, prompts, hard-cut card, debug panel, post-FX (grain, tint, pain)
  data/      ALL writing lives here as JSON: NPC cards + lines, items, gossip mutations, hard cuts
```

Design rules for the code:

- **Writing is data.** Adding a joke never needs code. A line is `{topic, when[], say, replies[], do[]}`.
- **Conditions and effects are short strings** a non-programmer can read: `"drunk>=3"`, `"heard:is_a_wizard"`,
  `"!mem:met"`, `"like+2"`, `"event:gave_zoli_beer"`, `"hardcut:wizard_candles"`.
- **Most-specific line wins**: score = number of conditions met, minus a penalty for every past use. `once`
  lines retire for good. This is the main cure for repetition, so it gets unit tests.
- **Everything talks through events** (`player:bought`, `npc:hit`, `world:event`…), so step 2's fight system,
  more NPCs and the AI provider plug in without rewiring.
- **No reputation meter.** Opinion numbers exist but are only shown in the debug panel (F3).

## Dialogue mini-language

Conditions (all must hold; each counts +1 specificity; `!` negates):

| Condition | Meaning |
|---|---|
| `drunk>=3`, `wired>=1`, `money>=400`, `health<50`, `day>=2` | Player numbers |
| `holding=beer`, `has:cigarettes`, `carrying` | Hands and pockets |
| `time=day/golden/night/late` | Time of day |
| `mood=angry`, `like>=3`, `respect<0`, `fear>=2`, `esc=2` | This NPC's state |
| `mem:tag` / `saw:tag` / `heard:tag`, `count:tag>=3` | This NPC's memory (any / firsthand / gossip) |
| `flag:name`, `fists` | World flags, fists raised |
| `chance:0.3` | Random gate (no specificity) |

Effects: `like+2`, `respect-1`, `fear+3`, `mood=angry`, `esc+1`, `mem:tag` (private memory),
`event:tag` (memory for this NPC *and every witness*, spreadable as gossip), `give:item`, `take:item`,
`buy:item`, `credit:item`, `return_empties`, `money+25`, `drunk+1`, `flag:name`, `hardcut:id`, `fight`,
`leave`, `end`.

## Controls (design §3)

WASD move, Shift jog, Space jump, mouse look, E talk/pick up/use, 1–5 reply, T type, LMB use held item
(drink, smoke, hit), RMB raise fists / block, Q kick, F throw, G drop or offer, mouse wheel cycles pockets,
Esc pause, F3 debug, F4 skip one hour.

Deviation: replies go up to 5 (2–3 specials + Be nice + Antagonize) because the design's Zoli example has 5.

## Order of work

1. Scaffold, physics, controller, courtyard → walk around and it already feels like the photos
2. Dialogue engine + tests
3. NPC cards, brain, routines; conversation UI
4. ABC + items + condition
5. Witnesses, gossip, Director, hard cuts
6. Fight stub
7. Write the three characters properly (the actual job)
8. Play it, tune timing, cut what isn't funny

## Step 2 hooks already in place

`combat/Combat.ts` owns health/stamina/block and exposes `startFight(npc)`, `playerAttack()`, `playerKick()`.
Props have `durability`, `damage`, `throwDamage`. NPC cards have `fightStyle`, `health`. The NPC brain has
`standoff/fighting/fleeing/knocked` states. Step 2 replaces the internals, not the interfaces.
