using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
#if PXA_URP
using UnityEngine.Rendering.Universal;
#endif

namespace PixelcoreUnity.Pxa.Samples.Editor
{
    /// <summary>
    /// Builds the Village scene: several PXA scene prefabs as maps in one Unity scene (all at the origin, one active),
    /// joined by edge exits (<see cref="PxaMapSwitcher"/>: fade, swap, spawn), the hero from the Playground and standing
    /// characters (<see cref="PxaNpc"/>) on each map. Generated assets are only referenced, never changed. A map or a
    /// character that has not been built and imported yet is skipped with a Console warning (its exits too), so the scene
    /// can be built while the village is still being made. Menu: PXA &gt; Playground &gt; Create Village Scene.
    /// </summary>
    public static class PxaVillageBuilder
    {
        [Serializable]
        public sealed class NpcDef
        {
            public string id;
            [Tooltip("Across the walk area, 0 = its left end, 1 = its right end.")]
            [Range(0, 1)] public float u;
            [Tooltip("Into the walk area, 0 = its far (top) edge, 1 = its near (bottom) edge.")]
            [Range(0, 1)] public float v = 0.4f;
            public PxaView view = PxaView.Front;
            public bool facesLeft;
            public NpcDef(string id, float u, float v, PxaView view = PxaView.Front, bool facesLeft = false)
            { this.id = id; this.u = u; this.v = v; this.view = view; this.facesLeft = facesLeft; }
        }

        [Serializable]
        public sealed class MapDef
        {
            public string sceneId;
            [Tooltip("The walk band in scene pixels, y down from the top of the scene: far (top) and near (bottom) edge of the feet.")]
            public Vector2 walkBandPx = new Vector2(300, 352);
            [Tooltip("Pixels kept free at each end of the walkable plane.")]
            public float endInsetPx = 16;
            [Tooltip("The map to the left / right (scene id; empty = a closed end).")]
            public string left, right;
            [Tooltip("Where the game starts on this map, across the walk area (negative = no start spawn).")]
            public float startU = -1;
            public bool startFacesLeft;
            [Tooltip("Order of the actors group on this map; negative = just above the scene's playfield layers (parallax ≤ 1).")]
            public int actorsOrder = -1;
            public Color ambient = Color.white;
            public float ambientIntensity = 1;
            [Tooltip("The scene lights' glow (HDR, made into a halo by Bloom); negative = the PxaSceneLights default.")]
            public float glowIntensity = -1;
            public NpcDef[] npcs = Array.Empty<NpcDef>();
            [Tooltip("Props to strike (PxaHitTarget): sprite <id>__idle__0.")]
            public NpcDef[] targets = Array.Empty<NpcDef>();
            [Tooltip("Torches the game burns (effect fx_fire/torch): map px of the base of the flame, y down.")]
            public Vector2[] fires = Array.Empty<Vector2>();
        }

        [Serializable]
        public sealed class Config
        {
            public string scenePath = "Assets/__PxaDemo__/Village.unity";
            [Tooltip("The hero's asset id; hero64 is used when it has not been built.")]
            public string heroId = "adventurer";
            [Tooltip("The hero's height in pixels: the drawn walk covers 1.25 u/s and the run 4 u/s at 64 px, more for a taller hero.")]
            public float heroHeightPx = 70;
            public Vector2Int viewPixels = new Vector2Int(480, 270);
            [Tooltip("Exit zones: this many pixels at each open end of a walk area.")]
            public float exitDepthPx = 10;
            [Tooltip("A spawn at an open end stands this far inside the walk area.")]
            public float spawnInsetPx = 40;
            public float light2DScale = 0.6f;
            public MapDef[] maps =
            {
                new MapDef
                {
                    sceneId = "village_square", right = "village_market", startU = 0.093f, walkBandPx = new Vector2(308, 340),   // the road; start at the cottage door (map x 165)
                    ambient = new Color32(0xc4, 0xd2, 0xe6, 0xff), ambientIntensity = 1f,
                    npcs = new[] { new NpcDef("elder", 0.48f, 0.3f), new NpcDef("child", 0.56f, 0.7f, PxaView.Side, true), new NpcDef("villager", 0.8f, 0.35f) },
                    targets = new[] { new NpcDef("barrel", 0.24f, 0.08f), new NpcDef("barrel", 0.255f, 0.3f) },
                },
                new MapDef
                {
                    sceneId = "village_market", left = "village_square", right = "village_gate", walkBandPx = new Vector2(308, 340),
                    ambient = new Color32(0xf0, 0xcf, 0xa8, 0xff), ambientIntensity = 1f, glowIntensity = 1.6f,   // daylight: a soft forge glow, not a white bloom
                    npcs = new[] { new NpcDef("blacksmith", 0.2f, 0.3f, PxaView.Side), new NpcDef("merchant", 0.5f, 0.3f), new NpcDef("innkeeper", 0.78f, 0.35f) },
                },
                new MapDef
                {
                    sceneId = "village_gate", left = "village_market", walkBandPx = new Vector2(308, 340),
                    ambient = new Color32(0xb4, 0xb8, 0xb8, 0xff), ambientIntensity = 0.95f, glowIntensity = 1.6f,   // torches: orange flames, not a white bloom
                    fires = new[] { new Vector2(817, 214), new Vector2(964, 214) },
                    npcs = new[] { new NpcDef("knight", 0.62f, 0.3f, PxaView.Side, true), new NpcDef("mage", 0.85f, 0.5f, PxaView.Side, true) },
                },
            };
        }

        [MenuItem("PXA/Playground/Create Village Scene", false, 110)]
        static void CreateMenu() => Build(new Config(), false);

        [MenuItem("PXA/Playground/Rebuild Village Scene (replace)", false, 111)]
        static void RebuildMenu() => Build(new Config(), true);

        [MenuItem("PXA/Playground/Create Village Scene", true)]
        [MenuItem("PXA/Playground/Rebuild Village Scene (replace)", true)]
        static bool MenuValidate() => !EditorApplication.isPlayingOrWillChangePlaymode;

        sealed class Built
        {
            public MapDef def;
            public PxaMap map;
            public float ppu, planeW, H;
            public Vector2 ToWorld(float x, float y) => PxaMapRules.ToWorld(new Vector2(x, y), planeW, H, ppu);
        }

        /// <summary>Builds (or with <paramref name="replace"/> rebuilds) the scene; false with a Console warning when nothing can be built.</summary>
        public static bool Build(Config cfg, bool replace)
        {
            if (File.Exists(cfg.scenePath) && !replace)
            {
                Debug.LogWarning($"[PXA] Village: {cfg.scenePath} exists; use PXA > Playground > Rebuild Village Scene (replace).");
                return false;
            }
            var present = cfg.maps.Where(m => PxaPlaygroundBuilder.FindScenePrefab(m.sceneId) != null && PxaPlaygroundBuilder.FindManifest(m.sceneId) != null).ToList();
            foreach (var m in cfg.maps.Except(present))
                Debug.LogWarning($"[PXA] Village: map '{m.sceneId}' skipped (no scene prefab / {m.sceneId}.pxa.json yet: build it with pxa and let Unity import it).");
            if (present.Count == 0) return PxaPlaygroundBuilder.Missing("every map's scene (" + string.Join(", ", cfg.maps.Select(m => m.sceneId)) + ")");

            string heroId = cfg.heroId;
            float heroH = cfg.heroHeightPx;
            if (heroId != "hero64" && PxaPlaygroundBuilder.SpriteNamed(heroId, $"{heroId}__idle__side__0") == null)
            {
                Debug.LogWarning($"[PXA] Village: hero '{heroId}' is not built yet; hero64 is used (no actions).");
                heroId = "hero64";
                heroH = 64;
            }
            var heroClips = Clips(heroId);
            AnimationClip HeroClip(string gait, string view) => heroClips.TryGetValue($"{heroId}__{gait}__{view}", out var c) ? c : null;
            foreach (var gait in "idle walk run".Split(' '))
                if (HeroClip(gait, "side") == null) return PxaPlaygroundBuilder.Missing($"clip {heroId}__{gait}__side");
            var heroSprite = PxaPlaygroundBuilder.SpriteNamed(heroId, $"{heroId}__idle__side__0");
            if (heroSprite == null) return PxaPlaygroundBuilder.Missing($"sprite {heroId}__idle__side__0");
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return false;

            var unlit = AssetDatabase.LoadAssetAtPath<Material>(PxaPlaygroundBuilder.UnlitPath);
            var lit = AssetDatabase.LoadAssetAtPath<Material>(PxaPlaygroundBuilder.LitPath);

            PxaPlaygroundBuilder.EnsureFolder(Path.GetDirectoryName(cfg.scenePath)?.Replace('\\', '/'));
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var firstInfo = Info(present[0].sceneId);
            var view = cfg.viewPixels;
            var cam = PxaPlaygroundBuilder.MakeCamera(view, firstInfo.ppu);
            PxaPlaygroundBuilder.MakeVolume();
            var follow = cam.gameObject.AddComponent<PxaFollowCamera>();
            follow.pixelsPerUnit = firstInfo.ppu;
            follow.viewPixels = view;

            var actors = new GameObject("Actors");
            var group = actors.AddComponent<SortingGroup>();
            var mapsRoot = new GameObject("Maps");

            // ---- maps --------------------------------------------------------------------------------------------
            var built = new List<Built>();
            foreach (var def in present)
            {
                var si = Info(def.sceneId);
                float ppu = si.ppu, H = si.size[1];
                float planeW = PxaMapRules.PlaneWidth(si.size[0], si.view != null && si.view.Length > 0 ? si.view[0] : 0, si.scroll != null ? si.scroll.x : 0);
                var b = new Built { def = def, ppu = ppu, planeW = planeW, H = H };

                var root = new GameObject("Map " + def.sceneId);
                root.transform.SetParent(mapsRoot.transform, false);
                // one Global Light 2D on at a time: the maps built so far go off before this one gets its light (URP warns of
                // two, and setting a light up inside an inactive object throws); the start map is switched on below
                foreach (var prev in built) prev.map.gameObject.SetActive(false);
                var map = root.AddComponent<PxaMap>();
                map.id = def.sceneId;
                b.map = map;

                var prefab = (GameObject)PrefabUtility.InstantiatePrefab(PxaPlaygroundBuilder.FindScenePrefab(def.sceneId), scene);
                prefab.transform.SetParent(root.transform, false);
                prefab.transform.localPosition = Vector3.zero;

                var w0 = b.ToWorld(def.endInsetPx, def.walkBandPx.y);
                var w1 = b.ToWorld(planeW - def.endInsetPx, def.walkBandPx.x);
                map.walkArea = Rect.MinMaxRect(w0.x, w0.y, w1.x, w1.y);
                map.cameraBounds = new Rect(-planeW / 2 / ppu, -H / 2 / ppu, planeW / ppu, H / ppu);

                var parallax = prefab.GetComponent<PxaSceneParallax>();
                map.actorsOrder = def.actorsOrder >= 0 ? def.actorsOrder : AutoActorsOrder(parallax);
                if (parallax != null)
                {
                    parallax.useStartAsOrigin = false;
                    parallax.cameraTransform = cam.transform;
                    // the camera rests at the bottom limit of the view over the walk band (as in the Playground): the bands sit as baked in height there
                    var restY = PxaCharacterMotion.Snap(PxaCharacterMotion.ClampCamera(map.walkArea.center + follow.offset, follow.HalfView, map.cameraBounds), ppu).y;
                    parallax.origin = new Vector2(0, restY);
                    PrefabUtility.RecordPrefabInstancePropertyModifications(parallax);
                    var edges = root.AddComponent<PxaForegroundEdges>();
                    edges.parallax = parallax;
                    edges.follow = follow;
                }
                var lights = prefab.GetComponentInChildren<PxaSceneLights>(true);
                if (lights != null)
                {
                    lights.light2D = true;
                    lights.light2DScale = cfg.light2DScale;
                    lights.targetCamera = cam;
                    if (def.glowIntensity >= 0) lights.glowIntensity = def.glowIntensity;
                    PrefabUtility.RecordPrefabInstancePropertyModifications(lights);
                }
#if PXA_URP
                var gl = new GameObject("Global Light 2D (ambience)");
                gl.transform.SetParent(root.transform, false);
                var l2 = gl.AddComponent<Light2D>();
                l2.lightType = Light2D.LightType.Global;
                l2.color = def.ambient;
                l2.intensity = def.ambientIntensity;
#endif
                var npcRoot = new GameObject("NPCs " + def.sceneId);
                npcRoot.transform.SetParent(actors.transform, false);
                map.actors = npcRoot;
                built.Add(b);
            }

            // ---- spawns and exits --------------------------------------------------------------------------------
            bool Has(string id) => !string.IsNullOrEmpty(id) && built.Any(x => x.def.sceneId == id);
            foreach (var b in built)
            {
                var a = b.map.walkArea;
                float inset = cfg.spawnInsetPx / b.ppu, depth = cfg.exitDepthPx / b.ppu, midY = a.center.y;
                b.map.spawns.Add(new PxaMap.Spawn { id = "left", position = new Vector2(a.xMin + inset, midY), facesLeft = false });
                b.map.spawns.Add(new PxaMap.Spawn { id = "right", position = new Vector2(a.xMax - inset, midY), facesLeft = true });
                if (b.def.startU >= 0)
                    b.map.spawns.Insert(0, new PxaMap.Spawn { id = "start", position = new Vector2(Mathf.Lerp(a.xMin, a.xMax, b.def.startU), midY), facesLeft = b.def.startFacesLeft });
                // walking off the left end arrives at the right end of the map to the left, and the other way round
                if (Has(b.def.left)) b.map.exits.Add(new PxaMap.Exit { zone = PxaMapRules.EdgeZone(a, false, depth), toMap = b.def.left, toSpawn = "right" });
                if (Has(b.def.right)) b.map.exits.Add(new PxaMap.Exit { zone = PxaMapRules.EdgeZone(a, true, depth), toMap = b.def.right, toSpawn = "left" });
            }

            // ---- hero --------------------------------------------------------------------------------------------
            var first = built.FirstOrDefault(b => b.def.startU >= 0) ?? built[0];
            var hero = new GameObject("Hero");
            hero.transform.SetParent(actors.transform, false);
            hero.transform.position = first.map.SpawnFor("start").position;
            var body = hero.AddComponent<Rigidbody2D>();
            body.gravityScale = 0;
            body.freezeRotation = true;
            body.interpolation = RigidbodyInterpolation2D.Interpolate;
            body.collisionDetectionMode = CollisionDetectionMode2D.Continuous;
            var feet = hero.AddComponent<BoxCollider2D>();
            feet.size = new Vector2(16, 6) / first.ppu;
            feet.offset = new Vector2(0, 2) / first.ppu;
            hero.AddComponent<SortingGroup>().sortingOrder = PxaCharacterMotion.SortingOrderFor(hero.transform.position.y, first.ppu);
            hero.AddComponent<PxaYSort>().pixelsPerUnit = first.ppu;
            var heroAnim = Visual(hero.transform, heroSprite, lit != null ? lit : unlit, unlit, first.ppu, out var heroVisual);
            heroAnim.idle = PxaPlaygroundBuilder.Set(HeroClip, "idle");
            heroAnim.walk = PxaPlaygroundBuilder.Set(HeroClip, "walk");
            heroAnim.run = PxaPlaygroundBuilder.Set(HeroClip, "run");
            var pc = hero.AddComponent<PxaPlayerController>();
            pc.character = heroAnim;
            pc.visual = heroVisual;
            pc.pixelsPerUnit = first.ppu;
            pc.walkArea = first.map.walkArea;
            pc.walkClipSpeed *= heroH / 64;
            pc.runClipSpeed *= heroH / 64;
            var dust = hero.AddComponent<PxaFootDust>();
            dust.character = heroAnim;
            dust.controller = pc;
            dust.pixelsPerUnit = first.ppu;
            PxaPlaygroundBuilder.MakeEffects(actors.transform, first.ppu);
            follow.target = hero.transform;
            PxaActionSetup.Attach(pc, follow, actors.transform, HeroClip, unlit);

            // ---- standing characters -----------------------------------------------------------------------------
            int npcCount = 0;
            foreach (var b in built)
            {
                foreach (var n in b.def.npcs ?? Array.Empty<NpcDef>())
                {
                    var clips = Clips(n.id);
                    AnimationClip Clip(string gait, string v) => clips.TryGetValue($"{n.id}__{gait}__{v}", out var c) ? c : null;
                    var spr = PxaPlaygroundBuilder.SpriteNamed(n.id, $"{n.id}__idle__{(n.view == PxaView.Front ? "front" : n.view == PxaView.Back ? "back" : "side")}__0")
                              ?? PxaPlaygroundBuilder.SpriteNamed(n.id, $"{n.id}__idle__side__0");
                    if (spr == null || (Clip("idle", "side") == null && Clip("idle", "front") == null))
                    {
                        Debug.LogWarning($"[PXA] Village: character '{n.id}' on {b.def.sceneId} skipped (needs its idle clips and sprites; build it with pxa and let Unity import it).");
                        continue;
                    }
                    var a = b.map.walkArea;
                    var go = new GameObject(n.id);
                    go.transform.SetParent(b.map.actors.transform, false);
                    go.transform.position = PxaCharacterMotion.Snap(new Vector2(Mathf.Lerp(a.xMin, a.xMax, n.u), Mathf.Lerp(a.yMax, a.yMin, n.v)), b.ppu);
                    go.AddComponent<SortingGroup>().sortingOrder = PxaCharacterMotion.SortingOrderFor(go.transform.position.y, b.ppu);
                    var box = go.AddComponent<BoxCollider2D>();
                    box.size = new Vector2(16, 6) / b.ppu;
                    box.offset = new Vector2(0, 2) / b.ppu;
                    var anim = Visual(go.transform, spr, lit != null ? lit : unlit, unlit, b.ppu, out _);
                    anim.idle = PxaPlaygroundBuilder.Set(Clip, "idle");
                    anim.walk = PxaPlaygroundBuilder.Set(Clip, "walk");
                    var npc = go.AddComponent<PxaNpc>();
                    npc.character = anim;
                    npc.player = hero.transform;
                    npc.restView = n.view;
                    npc.restFacesLeft = n.facesLeft;
                    npcCount++;
                }
            }

            // ---- fires -------------------------------------------------------------------------------------------
            foreach (var b in built)
                for (int i = 0; i < (b.def.fires?.Length ?? 0); i++)
                {
                    var go = new GameObject("Torch " + i);
                    go.transform.SetParent(b.map.actors.transform, false);
                    go.transform.position = PxaCharacterMotion.Snap(b.ToWorld(b.def.fires[i].x, b.def.fires[i].y), b.ppu);
                    var r = go.AddComponent<SpriteRenderer>();
                    if (unlit != null) r.sharedMaterial = unlit;
                    r.sortingOrder = -30000;                       // on the wall behind everybody
                    var loop = go.AddComponent<PxaVfxLoop>();
                    loop.library = PixelcoreUnity.Pxa.Editor.PxaVfxLibraryBuilder.Existing();
                    loop.offset = i * 0.3f;
                }

            // ---- things to strike ---------------------------------------------------------------------------------
            foreach (var b in built)
            foreach (var n in b.def.targets ?? Array.Empty<NpcDef>())
            {
                var spr = PxaPlaygroundBuilder.SpriteNamed(n.id, $"{n.id}__idle__0");
                if (spr == null) { Debug.LogWarning($"[PXA] Village: prop '{n.id}' on {b.def.sceneId} skipped (not built yet)."); continue; }
                var a = b.map.walkArea;
                var go = new GameObject(n.id);
                go.transform.SetParent(b.map.actors.transform, false);
                go.transform.position = PxaCharacterMotion.Snap(new Vector2(Mathf.Lerp(a.xMin, a.xMax, n.u), Mathf.Lerp(a.yMax, a.yMin, n.v)), b.ppu);
                go.AddComponent<SortingGroup>().sortingOrder = PxaCharacterMotion.SortingOrderFor(go.transform.position.y, b.ppu);
                var foot = go.AddComponent<BoxCollider2D>();
                foot.size = new Vector2(20, 6) / b.ppu;
                foot.offset = new Vector2(0, 2) / b.ppu;
                var sh = PxaPlaygroundBuilder.SpriteNamed(n.id, $"{n.id}__shadow__0") ?? PxaPlaygroundBuilder.SpriteNamed(n.id, $"{n.id}__shadow");
                if (sh != null) PxaPlaygroundBuilder.Child(go.transform, "Shadow", sh, 0, unlit);
                PxaPlaygroundBuilder.Child(go.transform, "Sprite", spr, 1, unlit);
                go.AddComponent<PxaHitTarget>().visual = go.transform.Find("Sprite");
            }

            // ---- switcher ----------------------------------------------------------------------------------------
            var sw = new GameObject("Map Switcher").AddComponent<PxaMapSwitcher>();
            sw.maps = built.Select(b => b.map).ToList();
            sw.startMap = first.def.sceneId;
            sw.startSpawn = "start";
            sw.player = pc;
            sw.follow = follow;
            sw.actors = group;
            // the edit-mode view shows where play starts: the first map on, the others off
            foreach (var b in built)
            {
                if (b == first) continue;
                b.map.gameObject.SetActive(false);   // off first: one Global Light 2D on at a time
                b.map.actors.SetActive(false);
            }
            first.map.gameObject.SetActive(true);
            first.map.actors.SetActive(true);
            group.sortingOrder = first.map.actorsOrder;
            follow.bounds = first.map.cameraBounds;
            var start = PxaCharacterMotion.Snap(PxaCharacterMotion.ClampCamera((Vector2)hero.transform.position + follow.offset, follow.HalfView, follow.bounds), first.ppu);
            cam.transform.position = new Vector3(start.x, start.y, cam.transform.position.z);

            EditorSceneManager.MarkSceneDirty(scene);
            bool ok = EditorSceneManager.SaveScene(scene, cfg.scenePath);
            Debug.Log($"[PXA] Village: {(ok ? "saved" : "could not save")} {cfg.scenePath} ({built.Count} maps: {string.Join(", ", built.Select(b => $"{b.def.sceneId} {b.planeW}px, {b.map.exits.Count} exits"))}; {npcCount} NPCs; hero {heroId})");
            return ok;
        }

        static PxaPlaygroundBuilder.SceneInfo Info(string sceneId) =>
            JsonUtility.FromJson<PxaPlaygroundBuilder.SceneInfo>(File.ReadAllText(PxaPlaygroundBuilder.FindManifest(sceneId)));

        static Dictionary<string, AnimationClip> Clips(string id) =>
            AssetDatabase.FindAssets("l:pxa.asset." + id + " t:AnimationClip")
                .Select(g => AssetDatabase.LoadAssetAtPath<AnimationClip>(AssetDatabase.GUIDToAssetPath(g)))
                .Where(c => c != null).GroupBy(c => c.name).ToDictionary(g => g.Key, g => g.First());

        /// <summary>A character's sprite child with its clip player and ground shadow.</summary>
        static PxaCharacterAnimation Visual(Transform parent, Sprite s, Material bodyMat, Material shadowMat, float ppu, out Transform visual)
        {
            var sprite = new GameObject("Sprite");
            sprite.transform.SetParent(parent, false);
            var sr = sprite.AddComponent<SpriteRenderer>();
            sr.sprite = s;
            sr.sortingOrder = 1;
            if (bodyMat != null) sr.sharedMaterial = bodyMat;
            sprite.AddComponent<Animator>();
            var anim = sprite.AddComponent<PxaCharacterAnimation>();
            var shadow = new GameObject("Shadow");
            shadow.transform.SetParent(sprite.transform, false);
            var shr = shadow.AddComponent<SpriteRenderer>();
            shr.sortingOrder = 0;
            if (shadowMat != null) shr.sharedMaterial = shadowMat;
            shadow.AddComponent<PxaBlobShadow>().pixelsPerUnit = ppu;
            visual = sprite.transform;
            return anim;
        }

        /// <summary>Just above the highest sorting order among the scene's layers at parallax ≤ 1 (the playfield and behind).</summary>
        static int AutoActorsOrder(PxaSceneParallax parallax)
        {
            if (parallax == null) return 175;
            int max = int.MinValue;
            foreach (var l in parallax.Layers)
            {
                if (l.target == null || l.parallax.x > 1 || l.parallax.y > 1) continue;
                foreach (var r in l.target.GetComponentsInChildren<SpriteRenderer>(true)) max = Mathf.Max(max, r.sortingOrder);
            }
            return max == int.MinValue ? 175 : max + 5;
        }
    }
}
