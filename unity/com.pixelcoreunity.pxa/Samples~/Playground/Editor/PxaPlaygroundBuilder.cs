using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;
#if PXA_URP
using UnityEngine.Rendering.Universal;
#endif

namespace PixelcoreUnity.Pxa.Samples.Editor
{
    /// <summary>
    /// Builds the Playground scene from PXA outputs already imported into the project: a scene prefab (default
    /// <c>harbour</c>), a character with idle / walk / run clips in front / side / back views (default <c>hero64</c>) and
    /// the props built in that scene's light (<c>light.from</c>, placed at their <c>light.at</c>). Generated assets are
    /// only referenced, never changed. Menu: PXA &gt; Playground. Change <see cref="Config"/> for other assets.
    /// </summary>
    public static class PxaPlaygroundBuilder
    {
        [Serializable]
        public sealed class Config
        {
            public string scenePath = "Assets/__PxaDemo__/Playground.unity";
            public string sceneId = "harbour";
            public string heroId = "hero64";
            public string[] props = { "barrel", "crate", "bollard" };
            [Tooltip("Where the feet may go, in scene pixels (x0, y0, x1, y1; y down from the top of the scene). Harbour: the quay " +
                     "in front of the lamp's base; x from 96 so the foreground pier block hides the hero's back at most.")]
            public Vector4 walkAreaPx = new Vector4(96, 286, 612, 352);
            public Vector2 heroStartPx = new Vector2(232, 300);
            [Tooltip("Order of the actors' SortingGroup among the scene's layers (scene element order × 10): above the quay (160) and " +
                     "the wheel's light layer (170), below the foreground (180).")]
            public int actorsOrder = 175;
            [Tooltip("Hero on Sprite-Lit-Default, the scene's Light2Ds switched on and a Global Light 2D for the ambience. " +
                     "Off = the hero unlit (flat, as drawn).")]
            public bool litHero = true;
            public Color ambientColor = new Color32(0x9c, 0x8f, 0xb5, 0xff);
            public float ambientIntensity = 0.9f;
            public float light2DScale = 0.6f;
            [Tooltip("Pixel Perfect Camera reference resolution: 480 × 270 (×4 at 1920 × 1080) follows the hero over the 640 × 360 " +
                     "scene. 0 = the scene's size (the camera stays put). A following camera needs the scene's lights with halo " +
                     "\"runtime\" and its light fx following their lights (D-30), else halos and haze drift off their lamps.")]
            public Vector2Int viewPixels = new Vector2Int(480, 270);
            [Tooltip("The hero's sprite keeps its place while an animation frame is held (no foot creep), see PxaPlayerController.frameLocked.")]
            public bool frameLocked;
        }

        [MenuItem("PXA/Playground/Create Playground Scene", false, 100)]
        static void CreateMenu() => Build(new Config(), false);

        [MenuItem("PXA/Playground/Rebuild Playground Scene (replace)", false, 101)]
        static void RebuildMenu() => Build(new Config(), true);

        [MenuItem("PXA/Playground/Create Playground Scene", true)]
        [MenuItem("PXA/Playground/Rebuild Playground Scene (replace)", true)]
        static bool MenuValidate() => !EditorApplication.isPlayingOrWillChangePlaymode;

/// <summary>The scene's effect player with the project's effect library (made when missing); effects sort with the actors.</summary>
        internal static PxaVfx MakeEffects(Transform container, float ppu)
        {
            var fx = new GameObject("Effects").AddComponent<PxaVfx>();
            fx.library = PixelcoreUnity.Pxa.Editor.PxaVfxLibraryBuilder.Update(true);
            fx.container = container;
            fx.pixelsPerUnit = ppu;
            if (fx.library.effects.Count == 0) Debug.LogWarning("[PXA] no effect sheets yet: copy examples/vfx/assets into the pxa workspace and build them (pxa build --all) for slashes, hits and dust.");
            return fx;
        }

                internal const string UnlitPath = "Packages/com.unity.render-pipelines.universal/Runtime/Materials/Sprite-Unlit-Default.mat";
        internal const string LitPath = "Packages/com.unity.render-pipelines.universal/Runtime/Materials/Sprite-Lit-Default.mat";
        const string Gaits = "idle walk run", Views = "front side back";

        [Serializable] internal sealed class SceneInfo { public int[] size; public int[] view; public ScrollInfo scroll; public float ppu; public string format; }
        [Serializable] internal sealed class ScrollInfo { public float x; }
        [Serializable] sealed class PropLight { public float[] at; public string from; }
        [Serializable] sealed class PropInfo { public PropLight light; public string format; }

        /// <summary>Builds (or with <paramref name="replace"/> rebuilds) the scene; returns false with a Console warning when an input is missing.</summary>
        public static bool Build(Config cfg, bool replace)
        {
            if (File.Exists(cfg.scenePath) && !replace)
            {
                Debug.LogWarning($"[PXA] Playground: {cfg.scenePath} exists; use PXA > Playground > Rebuild Playground Scene (replace).");
                return false;
            }
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return false;

            // ---- inputs ------------------------------------------------------------------------------------------
            var scenePrefab = FindScenePrefab(cfg.sceneId);
            var sceneJson = FindManifest(cfg.sceneId);
            if (scenePrefab == null || sceneJson == null) return Missing($"scene '{cfg.sceneId}' (prefab and {cfg.sceneId}.pxa.json; build it with pxa and let Unity import it)");
            var si = JsonUtility.FromJson<SceneInfo>(File.ReadAllText(sceneJson));
            if (si.size == null || si.size.Length < 2 || si.ppu <= 0) return Missing($"size / ppu in {sceneJson}");
            float ppu = si.ppu, W = si.size[0], H = si.size[1];
            Vector2 ToWorld(float x, float y) => new Vector2((x - W / 2) / ppu, (H / 2 - y) / ppu);

            var clips = AssetDatabase.FindAssets("l:pxa.asset." + cfg.heroId + " t:AnimationClip")
                .Select(g => AssetDatabase.LoadAssetAtPath<AnimationClip>(AssetDatabase.GUIDToAssetPath(g)))
                .Where(c => c != null).GroupBy(c => c.name)
                .ToDictionary(g => g.Key, g =>
                {
                    // a copied output folder keeps the labels: use the first, say which
                    if (g.Count() > 1) Debug.LogWarning($"[PXA] Playground: {g.Count()} clips named {g.Key}; using {AssetDatabase.GetAssetPath(g.First())}");
                    return g.First();
                });
            AnimationClip Clip(string gait, string view) => clips.TryGetValue($"{cfg.heroId}__{gait}__{view}", out var c) ? c : null;
            foreach (var gait in Gaits.Split(' '))
                if (Clip(gait, "side") == null) return Missing($"clip {cfg.heroId}__{gait}__side (character '{cfg.heroId}' with views and idle / walk / run)");
            var heroSprite = SpriteNamed(cfg.heroId, $"{cfg.heroId}__idle__side__0");
            if (heroSprite == null) return Missing($"sprite {cfg.heroId}__idle__side__0");

            var unlit = AssetDatabase.LoadAssetAtPath<Material>(UnlitPath);
            var lit = AssetDatabase.LoadAssetAtPath<Material>(LitPath);

            // ---- scene -------------------------------------------------------------------------------------------
            EnsureFolder(Path.GetDirectoryName(cfg.scenePath)?.Replace('\\', '/'));
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var view = cfg.viewPixels.x > 0 && cfg.viewPixels.y > 0 ? cfg.viewPixels : new Vector2Int((int)W, (int)H);
            var cam = MakeCamera(view, ppu);

            var backdrop = (GameObject)PrefabUtility.InstantiatePrefab(scenePrefab, scene);
            backdrop.transform.position = Vector3.zero;
            var parallax = backdrop.GetComponent<PxaSceneParallax>();
            if (parallax != null)
            {
                // the scene is baked for a camera at its centre: rest there across (the height is set below, from the
                // camera's start), whatever the camera's first position
                parallax.useStartAsOrigin = false;
                parallax.origin = Vector2.zero;
                parallax.cameraTransform = cam.transform;
                PrefabUtility.RecordPrefabInstancePropertyModifications(parallax);
            }
            var lights = backdrop.GetComponentInChildren<PxaSceneLights>(true);
            if (lights != null)
            {
                lights.light2D = cfg.litHero;
                lights.light2DScale = cfg.light2DScale;
                lights.targetCamera = cam;
                PrefabUtility.RecordPrefabInstancePropertyModifications(lights);
            }
            MakeVolume();
            if (cfg.litHero) MakeGlobalLight(cfg);

            var actors = new GameObject("Actors");
            var ag = actors.AddComponent<SortingGroup>();
            ag.sortingOrder = cfg.actorsOrder;

            // ---- hero --------------------------------------------------------------------------------------------
            var hero = new GameObject("Hero");
            hero.transform.SetParent(actors.transform, false);
            hero.transform.position = ToWorld(cfg.heroStartPx.x, cfg.heroStartPx.y);
            var body = hero.AddComponent<Rigidbody2D>();
            body.gravityScale = 0;
            body.freezeRotation = true;
            body.interpolation = RigidbodyInterpolation2D.Interpolate;
            body.collisionDetectionMode = CollisionDetectionMode2D.Continuous;
            // a box, not a capsule: a capsule's round ends slide the hero around a 6 px deep prop footprint
            var feet = hero.AddComponent<BoxCollider2D>();
            feet.size = new Vector2(16, 6) / ppu;
            feet.offset = new Vector2(0, 2) / ppu;
            hero.AddComponent<SortingGroup>().sortingOrder = PxaCharacterMotion.SortingOrderFor(hero.transform.position.y, ppu);
            hero.AddComponent<PxaYSort>().pixelsPerUnit = ppu;   // play mode; the order above is the edit-mode one

            var sprite = new GameObject("Sprite");
            sprite.transform.SetParent(hero.transform, false);
            var sr = sprite.AddComponent<SpriteRenderer>();
            sr.sprite = heroSprite;
            sr.sortingOrder = 1;
            var heroMat = cfg.litHero && lit != null ? lit : unlit;
            if (heroMat != null) sr.sharedMaterial = heroMat;
            sprite.AddComponent<Animator>();
            var anim = sprite.AddComponent<PxaCharacterAnimation>();
            anim.idle = Set(Clip, "idle");
            anim.walk = Set(Clip, "walk");
            anim.run = Set(Clip, "run");

            var shadow = new GameObject("Shadow");
            shadow.transform.SetParent(sprite.transform, false);
            var shr = shadow.AddComponent<SpriteRenderer>();
            shr.sortingOrder = 0;
            if (unlit != null) shr.sharedMaterial = unlit;
            var blob = shadow.AddComponent<PxaBlobShadow>();
            blob.pixelsPerUnit = ppu;

            var pc = hero.AddComponent<PxaPlayerController>();
            pc.character = anim;
            pc.visual = sprite.transform;
            pc.pixelsPerUnit = ppu;
            pc.frameLocked = cfg.frameLocked;
            var a0 = ToWorld(cfg.walkAreaPx.x, cfg.walkAreaPx.w);
            var a1 = ToWorld(cfg.walkAreaPx.z, cfg.walkAreaPx.y);
            pc.walkArea = Rect.MinMaxRect(a0.x, a0.y, a1.x, a1.y);

            var dust = hero.AddComponent<PxaFootDust>();
            dust.character = anim;
            dust.controller = pc;
            dust.pixelsPerUnit = ppu;
            PxaPlaygroundBuilder.MakeEffects(actors.transform, ppu);

            // ---- props -------------------------------------------------------------------------------------------
            foreach (var id in cfg.props ?? Array.Empty<string>())
            {
                var json = FindManifest(id);
                var info = json != null ? JsonUtility.FromJson<PropInfo>(File.ReadAllText(json)) : null;
                var spr = SpriteNamed(id, $"{id}__idle__0");
                if (info?.light?.at == null || info.light.at.Length < 2 || spr == null || info.light.from != cfg.sceneId)
                {
                    Debug.LogWarning($"[PXA] Playground: prop '{id}' skipped (needs {id}__idle__0 and light.from \"{cfg.sceneId}\" with light.at).");
                    continue;
                }
                var p = new GameObject(id);
                p.transform.SetParent(actors.transform, false);
                p.transform.position = ToWorld(info.light.at[0], info.light.at[1]);   // the pivot's place in the scene it was lit for
                p.AddComponent<SortingGroup>().sortingOrder = PxaCharacterMotion.SortingOrderFor(p.transform.position.y, ppu);
                p.AddComponent<PxaYSort>().pixelsPerUnit = ppu;
                var box = p.AddComponent<BoxCollider2D>();
                float w = Mathf.Max(4, Mathf.Round(spr.rect.width * 0.6f));
                box.size = new Vector2(w, 6) / ppu;
                box.offset = new Vector2(0, 2) / ppu;
                Child(p.transform, "sprite", spr, 1, unlit);   // baked in the scene's light: unlit, like the scene
                var sh = SpriteNamed(id, $"{id}__shadow");
                if (sh != null) Child(p.transform, "shadow", sh, 0, unlit);
            }

            var follow = cam.gameObject.AddComponent<PxaFollowCamera>();
            follow.target = hero.transform;
            follow.pixelsPerUnit = ppu;
            follow.viewPixels = view;
            follow.bounds = new Rect(-W / 2 / ppu, -H / 2 / ppu, W / ppu, H / ppu);
            // the edit-mode view shows where play starts
            var start = PxaCharacterMotion.Snap(PxaCharacterMotion.ClampCamera((Vector2)hero.transform.position + follow.offset,
                new Vector2(view.x, view.y) * (0.5f / ppu), follow.bounds), ppu);
            cam.transform.position = new Vector3(start.x, start.y, cam.transform.position.z);
            if (parallax != null)
            {
                // the scene is baked for a camera at its centre, but a view shorter than the scene keeps the camera at
                // the height of the walk area (the bottom limit): rest the parallax at that height, so the bands sit as
                // baked in height (else the houses sink into the quay and the horizon drops) and only slide sideways
                parallax.origin = new Vector2(0, start.y);
                PrefabUtility.RecordPrefabInstancePropertyModifications(parallax);
                // foreground layers that touch a scene edge sit as baked at the camera limit on that side
                var edges = cam.gameObject.AddComponent<PxaForegroundEdges>();
                edges.parallax = parallax;
                edges.follow = follow;
            }

            EditorSceneManager.MarkSceneDirty(scene);
            bool ok = EditorSceneManager.SaveScene(scene, cfg.scenePath);
            Debug.Log($"[PXA] Playground: {(ok ? "saved" : "could not save")} {cfg.scenePath} (scene {cfg.sceneId}, hero {cfg.heroId}, " +
                      $"{actors.transform.childCount - 1} props, view {view.x}×{view.y}, hero {(cfg.litHero ? "lit" : "unlit")})");
            return ok;
        }

        internal static PxaCharacterAnimation.ViewClips Set(Func<string, string, AnimationClip> clip, string gait) =>
            new PxaCharacterAnimation.ViewClips { front = clip(gait, "front"), side = clip(gait, "side"), back = clip(gait, "back") };

        internal static void Child(Transform parent, string name, Sprite s, int order, Material m)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var r = go.AddComponent<SpriteRenderer>();
            r.sprite = s;
            r.sortingOrder = order;
            if (m != null) r.sharedMaterial = m;
        }

        internal static Camera MakeCamera(Vector2Int view, float ppu)
        {
            var go = new GameObject("Main Camera") { tag = "MainCamera" };
            go.transform.position = new Vector3(0, 0, -10);
            var cam = go.AddComponent<Camera>();
            cam.orthographic = true;
            cam.orthographicSize = view.y / 2f / ppu;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            cam.allowHDR = true;    // the glow needs HDR + Bloom (D-28); HDR moves some colours by 1 unit (D-27)
            cam.allowMSAA = false;
#if PXA_URP
            var data = go.AddComponent<UniversalAdditionalCameraData>();
            data.renderPostProcessing = true;
            data.antialiasing = AntialiasingMode.None;
            var ppc = go.AddComponent<PixelPerfectCamera>();
            ppc.assetsPPU = Mathf.RoundToInt(ppu);
            ppc.refResolutionX = view.x;
            ppc.refResolutionY = view.y;
            ppc.gridSnapping = PixelPerfectCamera.GridSnapping.None;
            // a window that is not a whole multiple of the view shows bars, never more of the scene than the camera clamp
            // assumes (with None the camera would show past the scene's edges)
            ppc.cropFrame = PixelPerfectCamera.CropFrame.Windowbox;
#endif
            return cam;
        }

        internal static void MakeVolume()
        {
#if PXA_URP
            var guid = AssetDatabase.FindAssets("PxaGlowBloom t:VolumeProfile").FirstOrDefault();
            string path = guid != null ? AssetDatabase.GUIDToAssetPath(guid)
                : PixelcoreUnity.Pxa.Editor.PxaGlowBloom.CreateProfile(PixelcoreUnity.Pxa.Editor.PxaGlowBloom.OutputFolder() + "/PxaGlowBloom.asset");
            var go = new GameObject("Global Volume (PXA glow bloom)");
            var v = go.AddComponent<Volume>();
            v.isGlobal = true;
            v.sharedProfile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(path);
#endif
        }

        internal static void MakeGlobalLight(Config cfg)
        {
#if PXA_URP
            var go = new GameObject("Global Light 2D (ambience)");
            var l = go.AddComponent<Light2D>();
            l.lightType = Light2D.LightType.Global;
            l.color = cfg.ambientColor;
            l.intensity = cfg.ambientIntensity;
#endif
        }

        internal static GameObject FindScenePrefab(string id)
        {
            foreach (var g in AssetDatabase.FindAssets("l:pxa.scene." + id))
            {
                var p = AssetDatabase.GUIDToAssetPath(g);
                if (p.EndsWith(".prefab", StringComparison.OrdinalIgnoreCase)) return AssetDatabase.LoadAssetAtPath<GameObject>(p);
            }
            return null;
        }

        /// <summary>Path of &lt;id&gt;.pxa.json under Assets, or null.</summary>
        internal static string FindManifest(string id)
        {
            foreach (var g in AssetDatabase.FindAssets(id + ".pxa"))
            {
                var p = AssetDatabase.GUIDToAssetPath(g);
                if (p.EndsWith("/" + id + ".pxa.json", StringComparison.Ordinal)) return p;
            }
            return null;
        }

        internal static Sprite SpriteNamed(string id, string name)
        {
            var json = FindManifest(id);
            if (json == null) return null;
            var png = Path.GetDirectoryName(json)?.Replace('\\', '/') + "/" + id + ".png";
            return AssetDatabase.LoadAllAssetsAtPath(png).OfType<Sprite>().FirstOrDefault(s => s.name == name);
        }

        internal static bool Missing(string what)
        {
            Debug.LogWarning("[PXA] Playground: missing " + what + ". Nothing was built.");
            return false;
        }

        internal static void EnsureFolder(string folder)
        {
            if (string.IsNullOrEmpty(folder) || AssetDatabase.IsValidFolder(folder)) return;
            EnsureFolder(Path.GetDirectoryName(folder)?.Replace('\\', '/'));
            AssetDatabase.CreateFolder(Path.GetDirectoryName(folder)?.Replace('\\', '/'), Path.GetFileName(folder));
        }
    }
}
