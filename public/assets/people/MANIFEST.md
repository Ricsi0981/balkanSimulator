# Quaternius CC0 characters and animations

Sources: https://quaternius.itch.io/universal-base-characters and https://quaternius.itch.io/universal-animation-library (free Standard versions, CC0; see LICENSE-quaternius.txt).

Characters and hair were packed from the pack's .gltf files (hair: "Rigged to Head Bone" set). Textures were converted to WebP, body max 2048 px, hair max 1024 px. Loaders need EXT_texture_webp (three.js GLTFLoader has it). The Light versions use the pack's light skin texture. Animation GLBs are unmodified; `_RM` has root motion baked in.

## Files

| File | Size |
|---|---|
| `people/Eyebrows_Female.glb` | 0.30 MB |
| `people/Eyebrows_Regular.glb` | 0.22 MB |
| `people/Hair_Beard.glb` | 0.22 MB |
| `people/Hair_Buns.glb` | 0.42 MB |
| `people/Hair_Buzzed.glb` | 0.21 MB |
| `people/Hair_BuzzedFemale.glb` | 0.21 MB |
| `people/Hair_Long.glb` | 0.40 MB |
| `people/Hair_SimpleParted.glb` | 0.23 MB |
| `people/Superhero_Female_Dark.glb` | 2.04 MB |
| `people/Superhero_Female_Light.glb` | 2.04 MB |
| `people/Superhero_Male_Dark.glb` | 1.83 MB |
| `people/Superhero_Male_Light.glb` | 1.82 MB |
| `anims/UAL1_Standard.glb` | 7.27 MB |
| `anims/UAL1_Standard_RM.glb` | 7.27 MB |
| `people/LICENSE-quaternius.txt` | 1233 B |

## Skeletons

**A** (65 bones): root, pelvis, spine_01, spine_02, spine_03, neck_01, Head, clavicle_l, upperarm_l, lowerarm_l, hand_l, index_01_l, index_02_l, index_03_l, index_04_leaf_l, middle_01_l, middle_02_l, middle_03_l, middle_04_leaf_l, pinky_01_l, pinky_02_l, pinky_03_l, pinky_04_leaf_l, ring_01_l, ring_02_l, ring_03_l, ring_04_leaf_l, thumb_01_l, thumb_02_l, thumb_03_l, thumb_04_leaf_l, clavicle_r, upperarm_r, lowerarm_r, hand_r, index_01_r, index_02_r, index_03_r, index_04_leaf_r, middle_01_r, middle_02_r, middle_03_r, middle_04_leaf_r, pinky_01_r, pinky_02_r, pinky_03_r, pinky_04_leaf_r, ring_01_r, ring_02_r, ring_03_r, ring_04_leaf_r, thumb_01_r, thumb_02_r, thumb_03_r, thumb_04_leaf_r, thigh_l, calf_l, foot_l, ball_l, ball_leaf_l, thigh_r, calf_r, foot_r, ball_r, ball_leaf_r

Bone name differences:
- none, all files share skeleton A

## Contents

### people/Eyebrows_Female.glb
- Skeleton: A (65 bones)
- Meshes: Eyebrows_Female (1480 triangles)
- Materials: MI_Hair_2
- Textures: T_Hair_2_Normal 1024x1024 image/webp, T_Hair_2_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Eyebrows_Regular.glb
- Skeleton: A (65 bones)
- Meshes: Cube.001 (984 triangles)
- Materials: MI_Hair_1
- Textures: T_Hair_1_Normal 1024x1024 image/webp, T_Hair_1_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Hair_Beard.glb
- Skeleton: A (65 bones)
- Meshes: Plane.006 (1034 triangles)
- Materials: MI_Hair_1
- Textures: T_Hair_1_Normal 1024x1024 image/webp, T_Hair_1_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Hair_Buns.glb
- Skeleton: A (65 bones)
- Meshes: Hair_Buns (3284 triangles)
- Materials: MI_Hair_2
- Textures: T_Hair_2_Normal 1024x1024 image/webp, T_Hair_2_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Hair_Buzzed.glb
- Skeleton: A (65 bones)
- Meshes: Cylinder.002 (830 triangles)
- Materials: MI_Hair_1
- Textures: T_Hair_1_Normal 1024x1024 image/webp, T_Hair_1_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Hair_BuzzedFemale.glb
- Skeleton: A (65 bones)
- Meshes: Hair_BuzzedFemale (830 triangles)
- Materials: MI_Hair_1
- Textures: T_Hair_1_Normal 1024x1024 image/webp, T_Hair_1_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Hair_Long.glb
- Skeleton: A (65 bones)
- Meshes: Hair_Long (2906 triangles)
- Materials: MI_Hair_2
- Textures: T_Hair_2_Normal 1024x1024 image/webp, T_Hair_2_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Hair_SimpleParted.glb
- Skeleton: A (65 bones)
- Meshes: Plane.002 (1301 triangles)
- Materials: MI_Hair_1
- Textures: T_Hair_1_Normal 1024x1024 image/webp, T_Hair_1_BaseColor 1024x1024 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Superhero_Female_Dark.glb
- Skeleton: A (65 bones)
- Meshes: Eyebrows, Eyes, Superhero_Female (15060 triangles)
- Materials: MI_Hair_2, MI_Eyes, MI_Superhero_Female
- Textures: T_Hair_2_Normal 2048x2048 image/webp, T_Hair_2_BaseColor 2048x2048 image/webp, T_Eye_Normal.png 256x256 image/webp, T_Eye_Brown 256x256 image/webp, T_Superhero_Female_Normal 2048x2048 image/webp, T_Superhero_Female_Dark_BaseColor 2048x2048 image/webp, T_Superhero_Female_Roughness 2048x2048 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Superhero_Female_Light.glb
- Skeleton: A (65 bones)
- Meshes: Eyebrows, Eyes, Superhero_Female (15060 triangles)
- Materials: MI_Hair_2, MI_Eyes, MI_Superhero_Female
- Textures: T_Hair_2_Normal 2048x2048 image/webp, T_Hair_2_BaseColor 2048x2048 image/webp, T_Eye_Normal.png 256x256 image/webp, T_Eye_Brown 256x256 image/webp, T_Superhero_Female_Normal 2048x2048 image/webp, T_Superhero_Female_Light_BaseColor 2048x2048 image/webp, T_Superhero_Female_Roughness 2048x2048 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Superhero_Male_Dark.glb
- Skeleton: A (65 bones)
- Meshes: Face, Face.001, Sphere.005_Retopology.004 (14318 triangles)
- Materials: MI_Hair_1, MI_Eyes, MI_Superhero_Male
- Textures: T_Hair_1_Normal.png 2048x2048 image/webp, T_Hair_1_BaseColor 2048x2048 image/webp, T_Eye_Normal.png 256x256 image/webp, T_Eye_Brown 256x256 image/webp, T_Superhero_Male_Normal 2048x2048 image/webp, T_Superhero_Male_Dark 2048x2048 image/webp, T_Superhero_Male_Roughness 2048x2048 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### people/Superhero_Male_Light.glb
- Skeleton: A (65 bones)
- Meshes: Face, Face.001, Sphere.005_Retopology.004 (14318 triangles)
- Materials: MI_Hair_1, MI_Eyes, MI_Superhero_Male
- Textures: T_Hair_1_Normal.png 2048x2048 image/webp, T_Hair_1_BaseColor 2048x2048 image/webp, T_Eye_Normal.png 256x256 image/webp, T_Eye_Brown 256x256 image/webp, T_Superhero_Male_Normal 2048x2048 image/webp, T_Superhero_Male_Ligh 2048x2048 image/webp, T_Superhero_Male_Roughness 2048x2048 image/webp
- Extensions: EXT_texture_webp
- Clips (0): none

### anims/UAL1_Standard.glb
- Skeleton: A (65 bones)
- Meshes: Mannequin (13744 triangles)
- Materials: M_Main, M_Joints
- Textures: none
- Extensions: none
- Clips (43): A_TPose (2.50s), Crouch_Fwd_Loop (2.00s), Crouch_Idle_Loop (2.93s), Dance_Loop (1.00s), Death01 (2.40s), Driving_Loop (1.67s), Fixing_Kneeling (5.20s), Hit_Chest (0.33s), Hit_Head (0.43s), Idle_Loop (2.50s), Idle_Talking_Loop (2.93s), Idle_Torch_Loop (1.27s), Interact (2.00s), Jog_Fwd_Loop (0.93s), Jump_Land (1.27s), Jump_Loop (2.50s), Jump_Start (1.33s), PickUp_Table (0.83s), Pistol_Aim_Down (0.17s), Pistol_Aim_Neutral (0.17s), Pistol_Aim_Up (0.17s), Pistol_Idle_Loop (1.67s), Pistol_Reload (1.67s), Pistol_Shoot (0.63s), Punch_Cross (1.00s), Punch_Jab (0.87s), Push_Loop (2.67s), Roll (1.47s), Sitting_Enter (1.30s), Sitting_Exit (1.03s), Sitting_Idle_Loop (1.67s), Sitting_Talking_Loop (2.93s), Spell_Simple_Enter (0.53s), Spell_Simple_Exit (0.43s), Spell_Simple_Idle_Loop (2.10s), Spell_Simple_Shoot (0.50s), Sprint_Loop (0.67s), Swim_Fwd_Loop (1.33s), Swim_Idle_Loop (3.33s), Sword_Attack (1.53s), Sword_Idle (1.67s), Walk_Formal_Loop (1.33s), Walk_Loop (1.33s)

### anims/UAL1_Standard_RM.glb
- Skeleton: A (65 bones)
- Meshes: Mannequin (13744 triangles)
- Materials: M_Main, M_Joints
- Textures: none
- Extensions: none
- Clips (43): A_TPose (2.50s), Crouch_Fwd_Loop (2.00s), Crouch_Idle_Loop (2.93s), Dance_Loop (1.00s), Death01 (2.40s), Driving_Loop (1.67s), Fixing_Kneeling (5.20s), Hit_Chest (0.33s), Hit_Head (0.43s), Idle_Loop (2.50s), Idle_Talking_Loop (2.93s), Idle_Torch_Loop (1.27s), Interact (2.00s), Jog_Fwd_Loop (0.93s), Jump_Land (1.27s), Jump_Loop (2.50s), Jump_Start (1.33s), PickUp_Table (0.83s), Pistol_Aim_Down (0.17s), Pistol_Aim_Neutral (0.17s), Pistol_Aim_Up (0.17s), Pistol_Idle_Loop (1.67s), Pistol_Reload (1.67s), Pistol_Shoot (0.63s), Punch_Cross (1.00s), Punch_Jab (0.87s), Push_Loop (2.67s), Roll (1.47s), Sitting_Enter (1.30s), Sitting_Exit (1.03s), Sitting_Idle_Loop (1.67s), Sitting_Talking_Loop (2.93s), Spell_Simple_Enter (0.53s), Spell_Simple_Exit (0.43s), Spell_Simple_Idle_Loop (2.10s), Spell_Simple_Shoot (0.50s), Sprint_Loop (0.67s), Swim_Fwd_Loop (1.33s), Swim_Idle_Loop (3.33s), Sword_Attack (1.53s), Sword_Idle (1.67s), Walk_Formal_Loop (1.33s), Walk_Loop (1.33s)


## Dressed NPCs (made in Blender)

Built by `tools/blender/build_people.py` from the base bodies; rebuild with Blender 5.2. One skinned mesh each, hair included, textures max 1024 px. Same bone names as skeleton A. Colours are per-material. No morph targets (mouth/blink) yet. Hunch is not baked in: rotate the spine bones at runtime. Base height 1.77 m (female) / 1.81 m (male, without hat): scale to the card height.

| File | NPC | Size | Triangles | Draw calls |
|---|---|---|---|---|
| `people/npc_bozsi.glb` | Bözsi néni | 1.75 MB | 23031 | 9 |
| `people/npc_marika.glb` | Marika | 2.01 MB | 24638 | 9 |
| `people/npc_zoli.glb` | Wizard Zoli | 1.61 MB | 23699 | 12 |
| `people/npc_tracksuit.glb` | generic man | 1.53 MB | 22215 | 7 |
