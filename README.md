# PANEL (working title)

First-person browser game set on a Balkan housing estate in summer 2002. You talk to people,
antagonize them, buy beer at the ABC, and everything you do comes back as gossip.

This is **step 1: the talk prototype**. Gray boxes, three people (Marika, Bözsi néni, Wizard Zoli),
the ABC, and every system they need. See [PLAN.md](PLAN.md) for scope and architecture.

## Run it

Needs Node.js 20+.

```bash
npm install
npm run dev      # then open http://localhost:5173
npm test         # dialogue engine + data file checks
npm run build    # typecheck + production build in dist/
```

## Controls

| Key | Does |
|---|---|
| WASD / Shift / Space | Walk / jog / jump |
| Mouse | Look |
| E | Talk to the person you're looking at, pick things up |
| 1–5 | Reply (choose early to interrupt them) |
| T | Type anything (offline keyword reader for now; AI later) |
| G | Offer what you're holding to the person you're talking to, or drop it |
| LMB | Use held item (drink, smoke). Tap on a person: hit. Hold: heavy hit |
| RMB | Raise your fists (people react). In a fight: block, tap just in time to parry |
| Q / F | Kick / throw held item |
| Wheel | Switch item between hands and pockets |
| Tab | Wallet, pockets, time |
| Esc | Pause (FOV, head bob, wipe save) |
| F3 / F4 | Debug panel (opinions, memories, gossip log) / skip one hour |

Staring silently, walking away mid-sentence, and raising your fists all count as answers.

## Things to try

- Let Bözsi néni come to you. Tell her which floor.
- Buy a whole case of beer, then walk past the bench.
- Wait for night (or press F4 a few times). Stand near the lamp. Say "...okay??" a lot.
- Tell Wizard Zoli you're a wizard too, and keep going.
- Swing at Bözsi néni. Once.

## Adding jokes

All writing lives in `src/data/` as JSON. A line looks like:

```json
{"id": "zoli.hello.4", "topic": "hello", "when": ["holding=beer"], "say": "Is that for the river?",
 "replies": [{"say": "Yes. For the river.", "do": ["take:held", "like+3", "event:gave_zoli_beer"], "goto": "river_beer"}]}
```

The line whose conditions match the most wins, and used lines retire. Conditions, effects and topics are
documented in [PLAN.md](PLAN.md#dialogue-mini-language). `npm test` checks every data file for typos,
missing topics and unknown items, so a broken joke fails the tests instead of a conversation.

- `src/data/npcs/*.json`: people (card + lines)
- `src/data/generic.json`: fallback lines anyone can say
- `src/data/gossip.json`: how rumors mutate with each retelling
- `src/data/hardcuts.json`: where you wake up after saying yes to something stupid
- `src/data/items.json`: ABC prices, what items do, how hard they hit
