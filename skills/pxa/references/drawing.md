# Drawing a character of game quality

For tier `hd` bipeds. You write a spec; the rig moves it. The px that carry the character (head, hat, hair, cape, armour
plates, apron, beard) you place by hand as rows of characters (`body.patches`, format in `spec.md`). Model to copy from:
`examples/sd-hero/assets/adventurer` with style `adventure_hd`.

## What decides the quality, in order

1. **Silhouette.** Fill the figure with black: is it still clear who this is? One big readable shape per character (a hat,
   a cape, a hammer, a round belly), different from every other character of the cast.
2. **Attitude.** Nobody stands like a post. `idle` has `motion.pose`: feet apart (`feet`), weight on one leg, hands doing
   something that belongs to the person, a slight `bow` or `nod`. Width / height of a standing person is about 0.5 to 0.7.
3. **Layers.** At least three materials that overlap (shirt, vest, apron; tunic, belt, cloak), with a dark px line where one
   lies on the other. Asymmetry: a pouch on one side, a rolled sleeve, a strap across.
4. **Head.** About 20 x 20 px for an adult of 70 px. Hair or hat in 3 or 4 clumps with one light band, not noise. Side face:
   forehead, nose px one step out, chin. The eye is 2 px wide and 3 high: dark, with one light px.
5. **Shading.** Light from the upper left, clusters of px instead of single ones, each material in 3 or 4 steps. Folds run
   along the pull of the cloth. No pillow shading (a dark rim all round), no banding (parallel stripes one px wide).
6. Frames come last. Eight good run frames look smoother than twenty stiff ones.

## Steps

```sh
P="node <skills>/pxa/scripts/pxa.mjs"
$P rig <id> --view side --anchor head     # the bare figure as text, ruler counted from the joint
$P look <id> --frames idle.side.0,idle.front.0,idle.back.0 --scale 6      # judge the px
$P look <id> adventurer --frames idle.side.0,idle.front.0                 # size and style next to the model
$P look <id> --frames walk.side.*         # a motion, frame by frame
$P build <id>                             # gates and Q1–Q13
```

1. Set `body.options`, `ramps`, `H` (adult 66 to 74, child about 48, stooped elder about 60) and look at the bare figure.
2. `rig` for each view and joint you draw at. `at` is the top left px of the drawing from that joint.
3. Draw the head first (side, front, back), then the big shape, then small layers. Look after each one at scale 6.
4. Pose the idle, then check walk and run: does cloth follow, does a drawing leave the body, does a hand vanish?
5. Key motions (attack, talk, …): `tween` and `ease` do the in-betweens. A blow = slow wind-up, 2-unit strike, hold, recovery.

## Mistakes seen before

- A drawing that covers the hands or the weapon: leave `armNear` and `handNear` out of `over`.
- Rows of unequal length, or a letter missing in `keys`: the build says which row.
- Front and back views forgotten: a game turns the character round. Draw all three.
- The same head on two people. Change skull, hair line, brow, nose and jaw, not only the colour.
- Eyes far apart or on the edge of the face in the front view: 5 to 6 px between the inner edges, one row below the middle.
- A skirt or robe as one flat triangle: break it with 2 to 4 long folds of different length and a hem that is not straight.
- Pure noise as texture. If you cannot say what a px shows, take it out.
