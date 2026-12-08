# PANEL roadmap: from the 3% demo to the full game

Written 8 Dec 2026 after Ricsi played the game-feel pass and called it "like 3% of the full game": visual artifacts, weird stuff, and bad models for humans, houses and the shop.
This file is the plan. Every phase lands as reviewable PRs. The design itself lives in `PANEL-complete-project.md`, and this file does not change it.

**Order rule:** first make what is already there look right, then add more of it. A good-looking courtyard with 3 people beats an ugly estate with 60.

Legend: 🔴 next · 🟡 after that · ⚪ later. Each item has a **Done when**.

---

## Phase A: Make it look like a game (visual foundation) 🔴

Ricsi's top complaint. It blocks everything else, because every later feature gets judged through the look.

### A1. Kill the visual artifacts 🔴
What's wrong now:
- No antialiasing at all: the post-processing chain renders without MSAA, so edges are jagged and shimmer.
- Shadow problems: one 2048² shadow map stretched over the whole estate gives blurry, swimming shadows and acne on the big walls.
- Z-fighting where flat paths, curbs, doors and dirt sit on the ground or on walls.
- The bloom threshold catches sunlit white things, the grain is too strong, and the ABC ceiling renders black.

Fixes:
- Add an MSAA render target to the composer (4×), with SMAA as the fallback.
- Use a shadow frustum that follows the player, with tighter bounds, a texel snap so shadows don't swim, and tuned bias.
- Replace overlapping flat planes with decals that use polygonOffset, and give walls real thickness so nothing is coplanar.
- Bloom only on emissive things via a higher threshold. Tone down the grain and vignette.
- Add a settings menu with quality presets (Low/Med/High) and an FPS counter.

**Done when:** a slow 360° turn anywhere in the courtyard shows no shimmering edges, flickering surfaces or shadow crawl.

### A2. Real panel blocks 🔴
What's wrong now: the houses are boxes with a painted canvas texture.
- Build each block from modules (panel, window, balcony, stairwell, roof, plinth), generated from the existing `BLOCKS` list so the layout stays.
- Real depth: recessed windows with frames, sills and glass that reflects. Curtains in different colours, some yellow, plus TV flicker.
- Panel seams, stains running down from the balconies, darker plinths, basement windows.
- Balconies as real slabs with railings, frosted glass panels on block A as in photo 3, and green ones on B as in photo 1.
- Stairwell: a tall glazed strip, a canopy, and a door with a buzzer panel and a mailbox wall inside.
- Roofs: parapet, antennas, a lift tower.
- Procedural PBR textures for concrete, plaster and brick: base colour + normal + roughness, generated in code or baked in Blender.
- Instanced windows and balconies so it stays fast.

**Done when:** a screenshot of block A at golden hour reads as photo 3, not as a box.

### A3. Real people 🔴
What's wrong now: capsule puppets with joint gaps and tiny faces.
- **Route 1, the fastest real upgrade:** one CC0 or permissively licensed rigged human base mesh (glTF) with a shared skeleton. Retarget our procedural animation layer onto the real bones (the `Body.ts` joint names already map to a humanoid rig). Clothes are mesh swaps plus material colours.
- **Route 2, Hybrid as agreed:** Ricsi makes or exports base people in Blender 5.2 (MakeHuman/MPFB is CC0). We give him an export checklist (Mixamo-style bone names, ≤15k tris, 1 material atlas).
- Faces: slightly exaggerated (design §15), blendshapes for the mouth and blink if the mesh has them, otherwise our procedural eyes and mouth.
- Real animation clips: walk, idle variants, sit, talk gestures, punch, block, hit react, fall. Procedural layers stay on top for look-at, breathing, drunk sway and gestures.
- In the meantime, upgrade `Body.ts` (smooth skinned torso instead of separate capsules, proper hands and feet, hair and clothes meshes) so nobody looks like a pipe-cleaner.

**Done when:** Ricsi would screenshot Bözsi on the bench (the design's "look test").

### A4. Real ABC shop 🟡
- The building gets a plinth, big grid windows with reflections and stickers, a metal-frame door with a bell, a roller shutter, and the awning with the logo.
- Interior: real shelving units (metal uprights, price rails), a fridge with glass doors and cold light, a counter with an old till, scales, a lottery stand, a cigarette cabinet, and Marika's stool and radio.
- Lighting: fluorescent tubes with a slight flicker, and the neon reflected in a puddle outside.
- Buying flow on the counter: items appear on the counter and the till makes a sound.

**Done when:** walking in at night feels like walking into a real 2002 ABC.

### A5. Ground, props and light 🟡
- The ground gets cracked asphalt and concrete paths with seams, worn grass with dirt patches, puddles that reflect after rain, and manholes.
- Props pass: everything modelled at real scale with stains and rust (bins, benches, the carpet rack, the Golf, the garages with graffiti).
- Lighting: baked light probes / AO for the static estate (lightmaps from Blender when the scene stabilises), better sky with clouds, and fog that shows the lamp light.
- Night: TV glow from windows, lit stairwells, the moon, light rain.

**Done when:** golden hour and night each look like a chosen mood, not a default scene.

---

## Phase B: Feel (controls, hands, feedback) 🟡

- Camera: FOV slider, head bob options, landing dip, a lean when turning while running.
- Hands: better holding poses per item, an inspect key (look at what you're holding), drink/smoke/offer polish, and visible injuries on the hands.
- Pickups: a highlight outline instead of only the prompt, weight affecting the throw, and better throw physics.
- Audio: real recorded or CC0 sounds replace the synth (footsteps per surface, bottle clinks, door bells, crowd murmurs), plus positional audio for NPC voices.
- UI: pause menu, settings, controls screen, save/load slots, a subtle journal of what people say about you (diegetic, no quest log).

**Done when:** playing 10 minutes without talking to anyone still feels good.

---

## Phase C: Fight prototype (build step 2) 🟡

Per design §8: light/heavy hits, block and parry, kick, throw, objects breaking in 4–5 hits with visible cracks, hit locations, hit-stop, ragdolls via Rapier, 2 opponents, and talking during a fight.
**Done when:** hitting a guy with a plastic chair feels great.

---

## Phase D: The courtyard (build step 4) ⚪

- 12 star NPCs (design §5): Ilonka, Feri, Laci, Tibi, Gyuri, Mónika, the Caretaker, Öcsi and Sanyi join the current 3, each with a card, routine, lines and a fight style.
- Director rhythm and payoffs (design §6) tuned for an hour of play.
- Gossip mutations shown through lines, nicknames and people waiting for you (design §7).
- 3+ new hard cuts with proof objects (design §12).
- Player condition (design §11) fully wired: wired, overwired, hurt and lying about it.
- Places: your stairwell and flat 13 interior, the roof, the garages, and the bus stop.
- Weather: rain sends people under the ABC roof.
- Optional AI typed replies through a small local server (design §16).

**Done when:** Ricsi plays an hour and wants more.

---

## Phase E: Full estate (build step 5) ⚪

60 people (stars, regulars and crowd), the full day cycle including 3 AM, the flat 13 mystery, more blocks, performance work (LODs, impostors for far blocks, NPC update LOD), and polish.
**Done when:** it stays fresh after 10 hours.

---

## How the work lands

- One PR per numbered item (big ones split), each with before/after screenshots.
- Test checklists: `tsc`, `vitest`, a headless play-through script, and a GPU check by Ricsi.
- Assets: CC0 only, or made by us or Ricsi. Licence notes go in `ASSETS.md`. No GTA, RDR or Paint the Town Red names or assets.
- Blender work (Hybrid): when a step needs Ricsi's Blender, the PR says exactly what to export and where it goes.
