using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.AssetImporters;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
#if PXA_URP
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
#endif
using Object = UnityEngine.Object;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// Imports a PXA scene (M3, 07 §11): <c>&lt;id&gt;.pxa.json</c> (format "pxa-scene") and its textures
    /// <c>&lt;id&gt;__&lt;element&gt;.png</c>. Every texture gets the sheet import settings and its sprites with stable IDs
    /// (PxaTextureImport); once all of them are applied, the scene prefab <c>&lt;id&gt;.prefab</c>, the loop clip
    /// <c>&lt;id&gt;__loop.anim</c> and its controller <c>&lt;id&gt;.controller</c> are created or updated in place.
    /// Prefab: root (Animator, PxaSceneParallax) → one child per element (parallax target) → child "sprite"
    /// (SpriteRenderer, pivot top-left, sortingOrder = draw order × 10).
    /// Kept on regeneration: the GUIDs of the prefab, clip and controller, the fileIDs of every element object that
    /// still exists, objects and components you add, the root transform, sorting layers, materials, the parallax
    /// component's camera / origin settings, clip curves PXA did not write, the controller (created once; the clip it plays
    /// is updated in place). Rewritten: sprites, sortingOrder, the element positions, the PXA curves, the parallax table. Elements that disappear are deactivated, never deleted.
    /// </summary>
    public static class PxaSceneImport
    {
        public const string Label = "pxa";
        public const string ScenePrefix = "pxa.scene.";
        public const string PartPrefab = "pxa.part.prefab", PartClip = "pxa.part.loop", PartController = "pxa.part.controller";
        public const string SpriteChild = "sprite";
        /// <summary>Scene lights (D-28): the child of the root that holds one object per light (not an element id: ids are lower case).</summary>
        public const string LightsChild = "Lights";
        /// <summary>Glow child of an element: "glow" (emitters of no light) or "glow__&lt;light&gt;".</summary>
        public const string GlowChild = "glow";
        internal const string GlowMaterialPath = "Packages/com.pixelcoreunity.pxa/Runtime/Materials/PxaSpriteGlow.mat";
        /// <summary>Additive material (PXA/Sprite Glow at intensity 1) of "add-linear" elements: added light, exact in a Linear project (D-30).</summary>
        internal const string AddMaterialPath = "Packages/com.pixelcoreunity.pxa/Runtime/Materials/PxaSpriteAdd.mat";
        const string ClipUserDataPrefix = "pxa;scene;paths=";

        // ---- texture preprocess (may run in an import worker: quiet) ---------------------------------------------

        /// <summary>Called from PxaPostprocessor.OnPreprocessTexture when the PNG has no sheet manifest.</summary>
        internal static void Preprocess(string pngPath, TextureImporter ti, AssetImportContext ctx)
        {
            string man = PxaSceneManifest.ManifestPathForTexture(pngPath);
            if (man == null || !File.Exists(man)) return;
            var m = PxaSceneManifest.LoadCached(man);
            if (!m.IsScene) return;
            ctx.DependsOnSourceAsset(man);
            if (!m.Ok) return;
            if (Array.Exists(m.Textures, x => x.NormalFile == Path.GetFileName(pngPath)))
            {
                PxaNormalMap.Preprocess(ti);
                return;
            }
            var t = m.TextureFor(Path.GetFileName(pngPath));
            if (t == null) return;
            if (!string.Equals(t.Sha256, PxaManifest.FileSha256Cached(pngPath), StringComparison.OrdinalIgnoreCase)) return;   // stale: keep
            PxaTextureImport.Apply(ti, m.SheetFor(t), PxaSettings.instance);
        }

        // ---- postprocess routing -----------------------------------------------------------------------------------

        static readonly HashSet<string> s_Queue = new HashSet<string>();
        static readonly Dictionary<string, int> s_Forced = new Dictionary<string, int>();   // manifest|key → forced reimports

        /// <summary>Scene manifests touched by an import batch (their own path or one of their textures).</summary>
        internal static void Collect(string[] imported, string[] moved)
        {
            foreach (var list in new[] { imported, moved })
                foreach (var p in list)
                {
                    try
                    {
                        string man = PxaManifest.IsManifestPath(p) ? p : PxaSceneManifest.ManifestPathForTexture(p);
                        if (man != null && PxaSceneManifest.IsSceneManifest(man)) s_Queue.Add(man);
                    }
                    catch (Exception e) { PxaLog.WarnOnce("scene-collect|" + p + "|" + e.Message, $"{p}: scene check failed: {e.GetType().Name}: {e.Message}", p); }
                }
            if (s_Queue.Count == 0) return;
            // Right away, like the sheet clips (PxaClipBuilder): a delayCall can wait long in an unfocused editor.
            // Sync reimports textures that are not applied yet; their import comes back here.
            Flush();
        }

        internal static void Flush()
        {
            var work = new List<string>(s_Queue);
            s_Queue.Clear();
            foreach (var man in work)
            {
                try { Sync(man); }
                catch (Exception e)
                {
                    PxaLog.WarnOnce("scene-exception|" + man + "|" + e.Message,
                        $"{man}: scene import step failed, the previous prefab is kept: {e.GetType().Name}: {e.Message}", man);
                }
            }
        }

        internal static void ResetForTests()
        {
            s_Queue.Clear();
            s_Forced.Clear();
            PxaSceneManifest.ClearCache();
        }

        /// <summary>Result of one Sync (tests and logs).</summary>
        public sealed class Report
        {
            public string State;   // "built" | "waiting" | "reimporting" | "invalid" | "stale" | "gave up"
            public string Prefab, Clip, Controller;
            public bool PrefabCreated, ClipCreated;
            public List<string> Deactivated = new List<string>();
            public List<string> Lights = new List<string>(), Glow = new List<string>();
            public bool Light2D;   // Light2D components are used (URP 2D Renderer)
        }

        /// <summary>Applies one scene manifest: textures first, then clip, controller and prefab.</summary>
        public static Report Sync(string manifestPath)
        {
            var r = new Report();
            PxaSceneManifest.ClearCache();
            var m = PxaSceneManifest.Load(manifestPath);
            if (!m.Ok)
            {
                r.State = "invalid";
                PxaLog.WarnOnce("scene-invalid|" + manifestPath + "|" + string.Join("|", m.Errors),
                    $"{manifestPath}: cannot apply the scene manifest, keeping the previous prefab: {m.Errors[0]}" +
                    (m.Errors.Count > 1 ? $" (+{m.Errors.Count - 1} more)" : "") + ". Rebuild it with `pxa build`.", manifestPath);
                return r;
            }
            if (!m.IntegrityOk)
                PxaLog.WarnOnce("scene-integrity|" + manifestPath + "|" + m.ContentKey,
                    $"{manifestPath}: edited by hand (integrity does not match). Imported anyway; the next `pxa build` will refuse to overwrite it.", manifestPath);
            for (int i = 0; i < m.Notes.Count; i++) PxaLog.WarnOnce("scene-note|" + manifestPath + "|" + m.ContentKey + "|" + i, $"{manifestPath}: {m.Notes[i]}", manifestPath);

            string dir = manifestPath.Substring(0, manifestPath.LastIndexOf('/'));
            var reimport = new List<string>();
            foreach (var t in m.Textures)
            {
                string png = dir + "/" + t.File;
                if (!File.Exists(png)) { r.State = "waiting"; return r; }          // the CLI writes textures first: wait for the rest
                if (!string.Equals(PxaManifest.FileSha256Cached(png), t.Sha256, StringComparison.OrdinalIgnoreCase))
                {
                    r.State = "stale";
                    PxaLog.WarnOnce("scene-stale|" + png + "|" + m.ContentKey,
                        $"{png}: the PNG does not match its sha256 in {Path.GetFileName(manifestPath)}; the scene prefab is not updated. " +
                        "Was it edited by hand? Run `pxa build` again (or `--force`).", manifestPath);
                    return r;
                }
                var ti = AssetImporter.GetAtPath(png) as TextureImporter;
                if (ti == null) { r.State = "waiting"; return r; }
                if (t.NormalFile != null)
                {
                    string path = dir + "/" + t.NormalFile;
                    if (!File.Exists(path)) { r.State = "waiting"; return r; }
                    if (!string.Equals(PxaManifest.FileSha256Cached(path), t.NormalSha256, StringComparison.OrdinalIgnoreCase))
                    { r.State = "stale"; return r; }
                    var map = AssetDatabase.LoadAssetAtPath<Texture2D>(path);
                    if (map == null) { r.State = "waiting"; return r; }
                    if ((AssetImporter.GetAtPath(path) as TextureImporter)?.textureType != TextureImporterType.NormalMap)
                        reimport.Add(path);
                    else if (map.width != t.Width || map.height != t.Height) { r.State = "invalid"; return r; }
                }
                if (ti.userData != PxaTextureImport.UserDataFor(t.Key)) reimport.Add(png);
            }
            if (reimport.Count > 0)
            {
                string k = manifestPath + "|" + m.ContentKey;
                s_Forced.TryGetValue(k, out int n);
                if (n >= 2)
                {
                    r.State = "gave up";
                    PxaLog.WarnOnce("scene-notapplied|" + k, $"{manifestPath}: {reimport.Count} texture(s) were not applied by a forced reimport " +
                        $"(first: {reimport[0]}); not retrying this session. Check the Console for import errors.", manifestPath);
                    return r;
                }
                s_Forced[k] = n + 1;
                r.State = "reimporting";
                AssetDatabase.StartAssetEditing();
                try { foreach (var p in reimport) AssetDatabase.ImportAsset(p, ImportAssetOptions.ForceUpdate); }
                finally { AssetDatabase.StopAssetEditing(); }
                return r;
            }

            var sprites = new Dictionary<string, Sprite>(StringComparer.Ordinal);
            foreach (var t in m.Textures)
            {
                var png = dir + "/" + t.File;
                if (PxaNormalMap.Link((TextureImporter)AssetImporter.GetAtPath(png), png, t.NormalFile != null))
                { r.State = "reimporting"; return r; }
            }
            foreach (var t in m.Textures)
                foreach (var o in AssetDatabase.LoadAllAssetsAtPath(dir + "/" + t.File))
                    if (o is Sprite sp) sprites[sp.name] = sp;
            foreach (var L in m.Layers)
            {
                string need = L.Animated ? L.Cells[0] : L.Sprite;
                if (!sprites.ContainsKey(need)) { r.State = "waiting"; return r; }
            }
            foreach (var g in m.Glow) if (!sprites.ContainsKey(g.Sprite)) { r.State = "waiting"; return r; }

            // a static background (nothing animated): no clip, no controller, no Animator. Lights that change over the
            // loop (D-28) are animated by the loop clip too.
            bool animated = Array.Exists(m.Layers, L => L.Animated) || (m.Lights != null && Array.Exists(m.Lights, l => l.Animated));
            r.Clip = animated ? BuildClip(m, dir, sprites, r) : null;
            var clip = r.Clip != null ? AssetDatabase.LoadAssetAtPath<AnimationClip>(r.Clip) : null;
            r.Controller = clip != null ? BuildController(m, dir, clip) : null;
            r.Prefab = BuildPrefab(m, dir, sprites, r.Controller != null ? AssetDatabase.LoadAssetAtPath<RuntimeAnimatorController>(r.Controller) : null, r);
            r.State = "built";
            Debug.Log($"[PXA] {manifestPath}: scene {m.AssetId} applied ({m.Layers.Length} elements, {m.Textures.Length} textures" +
                      (r.Lights.Count > 0 || r.Glow.Count > 0 ? $", {r.Lights.Count} lights, {r.Glow.Count} glow" + (r.Light2D ? " (Light2D)" : "") : "") +
                      (r.PrefabCreated ? ", prefab created" : "") + (r.Deactivated.Count > 0 ? $", {r.Deactivated.Count} deactivated" : "") + ").");
            LightingHint(manifestPath, m);
            return r;
        }

        /// <summary>Every scene manifest under Assets/ (format "pxa-scene").</summary>
        public static List<string> FindScenes()
        {
            var list = new List<string>();
            foreach (var guid in AssetDatabase.FindAssets("t:TextAsset", new[] { "Assets" }))
            {
                var p = AssetDatabase.GUIDToAssetPath(guid);
                if (PxaManifest.IsManifestPath(p) && PxaSceneManifest.IsSceneManifest(p)) list.Add(p);
            }
            return list;
        }

        [MenuItem("Assets/PXA/Reimport PXA Scenes")]
        static void ReimportScenes()
        {
            var scenes = FindScenes();
            foreach (var man in scenes)
            {
                var r = Sync(man);
                if (r.State != "built") Debug.Log($"[PXA] {man}: {r.State}");
            }
            if (scenes.Count == 0) Debug.Log("[PXA] no PXA scene manifests under Assets/.");
        }

        // ---- asset identity ----------------------------------------------------------------------------------------

        /// <summary>The asset of one part of the scene: by labels in the folder, else the canonical path (null = occupied).</summary>
        static string Find(string dir, string id, string part, string canonical, out bool occupied)
        {
            occupied = false;
            string found = null;
            foreach (var g in AssetDatabase.FindAssets("l:" + ScenePrefix + id, new[] { dir }))
            {
                var p = AssetDatabase.GUIDToAssetPath(g);
                if (p.Substring(0, p.LastIndexOf('/')) != dir) continue;
                var labels = AssetDatabase.GetLabels(new GUID(g));
                if (Array.IndexOf(labels, ScenePrefix + id) < 0 || Array.IndexOf(labels, part) < 0) continue;
                if (found == null || p == canonical) found = p;
            }
            if (found != null) return found;
            if (File.Exists(canonical)) { occupied = true; return null; }
            return canonical;
        }

        static void ApplyLabels(Object o, string id, string part)
        {
            string[] want = { Label, ScenePrefix + id, part };
            var cur = AssetDatabase.GetLabels(o);
            bool same = cur.Length == want.Length;
            if (same) foreach (var l in want) if (Array.IndexOf(cur, l) < 0) { same = false; break; }
            if (!same) AssetDatabase.SetLabels(o, want);
        }

        static void Occupied(string path, string what) =>
            PxaLog.WarnOnce("scene-occupied|" + path, $"{path} already exists and is not the PXA {what} of this scene; not written. Move or rename it, then reimport the scene manifest.", path);

        // ---- clip -------------------------------------------------------------------------------------------------

        public static string BindingPath(string elementId) => elementId + "/" + SpriteChild;

        /// <summary>Transform path of a scene light from the prefab root.</summary>
        public static string LightPath(string lightId) => LightsChild + "/" + lightId;

        static bool IsLightPath(string path) => path.StartsWith(LightsChild + "/", StringComparison.Ordinal);

        /// <summary>The sprite material Unity gives a new SpriteRenderer (built-in or URP default), not one of the user's.</summary>
        static bool IsDefaultSprite(Material m) => m != null && (m.name == "Sprites-Default" || m.name == "Sprite-Lit-Default" || m.name == "Sprite-Unlit-Default");

        /// <summary>Scene px (top-left of a sprite, or a light's sub-px place) → local position (pivot top-left, scene centred).</summary>
        public static Vector3 LocalPosition(PxaSceneManifest m, float x, float y) =>
            new Vector3((x - m.Width * 0.5f) / m.Ppu, (m.Height * 0.5f - y) / m.Ppu, 0);

        static string BuildClip(PxaSceneManifest m, string dir, Dictionary<string, Sprite> sprites, Report r)
        {
            string path = Find(dir, m.AssetId, PartClip, $"{dir}/{m.AssetId}__loop.anim", out bool occupied);
            if (occupied) { Occupied($"{dir}/{m.AssetId}__loop.anim", "loop clip"); return null; }
            var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
            bool create = clip == null;
            if (create) clip = new AnimationClip();
            var imp = create ? null : AssetImporter.GetAtPath(path);
            var written = new List<string>();
            // remove the curves PXA wrote last time (any element, also removed ones); user curves stay
            var old = new HashSet<string>(StringComparer.Ordinal);
            if (imp != null && imp.userData != null && imp.userData.StartsWith(ClipUserDataPrefix, StringComparison.Ordinal))
                foreach (var s in imp.userData.Substring(ClipUserDataPrefix.Length).Split(','))
                    if (s.Length > 0) old.Add(Uri.UnescapeDataString(s));
            foreach (var L in m.Layers) old.Add(BindingPath(L.Id));
            if (m.Lights != null) foreach (var l in m.Lights) old.Add(LightPath(l.Id));
            // element paths: PXA's sprite and position curves; light paths (Lights/…): only PXA's m_Clip* curves
            foreach (var b in AnimationUtility.GetObjectReferenceCurveBindings(clip))
                if (old.Contains(b.path) && !IsLightPath(b.path) && b.type == typeof(SpriteRenderer) && b.propertyName == "m_Sprite") AnimationUtility.SetObjectReferenceCurve(clip, b, null);
            foreach (var b in AnimationUtility.GetCurveBindings(clip))
                if (old.Contains(b.path) && (IsLightPath(b.path)
                        ? b.type == typeof(PxaSceneLight) && b.propertyName.StartsWith("m_Clip", StringComparison.Ordinal)
                        : b.type == typeof(Transform) && b.propertyName.StartsWith("m_LocalPosition", StringComparison.Ordinal)))
                    AnimationUtility.SetEditorCurve(clip, b, null);

            float fps = m.Fps, last = (m.Frames - 1) / fps;
            clip.frameRate = fps;
            foreach (var L in m.Layers)
            {
                if (!L.Animated) continue;
                string bp = BindingPath(L.Id);
                var keys = new List<ObjectReferenceKeyframe>();
                var xs = new List<Keyframe>();
                var ys = new List<Keyframe>();
                bool moves = false;
                int t = 0, px = int.MinValue, py = int.MinValue;
                foreach (var run in L.Frames)
                {
                    Sprite sp = run.Cell >= 0 ? sprites.TryGetValue(L.Cells[run.Cell], out var s) ? s : null : null;
                    keys.Add(new ObjectReferenceKeyframe { time = t / fps, value = sp });
                    if (run.Cell >= 0)
                    {
                        if (px != int.MinValue && (run.X != px || run.Y != py)) moves = true;
                        if (px == int.MinValue || run.X != px || run.Y != py)
                        {
                            var p = LocalPosition(m, run.X, run.Y);
                            xs.Add(new Keyframe(t / fps, p.x));
                            ys.Add(new Keyframe(t / fps, p.y));
                        }
                        px = run.X; py = run.Y;
                    }
                    t += run.Dur;
                }
                // the clip lasts exactly the loop: a closing key at the last frame (Unity adds one frame after it)
                if (keys[keys.Count - 1].time < last - 1e-6f) keys.Add(new ObjectReferenceKeyframe { time = last, value = keys[keys.Count - 1].value });
                AnimationUtility.SetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve(bp, typeof(SpriteRenderer), "m_Sprite"), keys.ToArray());
                written.Add(bp);
                if (!moves) continue;
                if (xs[0].time > 0) { xs.Insert(0, new Keyframe(0, xs[0].value)); ys.Insert(0, new Keyframe(0, ys[0].value)); }
                if (xs[xs.Count - 1].time < last - 1e-6f) { xs.Add(new Keyframe(last, xs[xs.Count - 1].value)); ys.Add(new Keyframe(last, ys[ys.Count - 1].value)); }
                SetStepped(clip, EditorCurveBinding.FloatCurve(bp, typeof(Transform), "m_LocalPosition.x"), xs);
                SetStepped(clip, EditorCurveBinding.FloatCurve(bp, typeof(Transform), "m_LocalPosition.y"), ys);
            }
            // lights that change over the loop (D-28): their intensity and on / off, stepped like the sprite keys
            if (m.Lights != null)
                foreach (var l in m.Lights)
                {
                    if (!l.Animated) continue;
                    string bp = LightPath(l.Id);
                    var on = new List<Keyframe>();
                    var it = new List<Keyframe>();
                    int t = 0;
                    bool moves = false;
                    foreach (var run in l.Runs)
                    {
                        on.Add(new Keyframe(t / fps, run.On ? 1 : 0));
                        it.Add(new Keyframe(t / fps, run.On ? run.Intensity : 0));
                        if (run.On && (Math.Abs(run.X - l.X) > 0.01f || Math.Abs(run.Y - l.Y) > 0.01f)) moves = true;
                        t += run.Dur;
                    }
                    if (on[on.Count - 1].time < last - 1e-6f) { on.Add(new Keyframe(last, on[on.Count - 1].value)); it.Add(new Keyframe(last, it[it.Count - 1].value)); }
                    SetStepped(clip, EditorCurveBinding.FloatCurve(bp, typeof(PxaSceneLight), "m_ClipOn"), on);
                    SetStepped(clip, EditorCurveBinding.FloatCurve(bp, typeof(PxaSceneLight), "m_ClipIntensity"), it);
                    written.Add(bp);
                    if (moves)
                        PxaLog.WarnOnce("scene-light-moves|" + m.AssetId + "|" + l.Id, $"scene {m.AssetId}: light {l.Id} moves over the loop; its place is not animated (it stays where frame 0 has it).", null);
                }
            var st = AnimationUtility.GetAnimationClipSettings(clip);
            st.loopTime = true;
            st.stopTime = m.Frames / fps;
            AnimationUtility.SetAnimationClipSettings(clip, st);
            if (create) { AssetDatabase.CreateAsset(clip, path); r.ClipCreated = true; }
            else { EditorUtility.SetDirty(clip); AssetDatabase.SaveAssetIfDirty(clip); }
            ApplyLabels(clip, m.AssetId, PartClip);
            imp = AssetImporter.GetAtPath(path);
            var parts = new List<string>();
            foreach (var w in written) parts.Add(Uri.EscapeDataString(w));
            string ud = ClipUserDataPrefix + string.Join(",", parts);
            if (imp != null && imp.userData != ud) { imp.userData = ud; imp.SaveAndReimport(); }
            return path;
        }

        static void SetStepped(AnimationClip clip, EditorCurveBinding b, List<Keyframe> keys)
        {
            var c = new AnimationCurve(keys.ToArray());
            for (int i = 0; i < c.length; i++)
            {
                AnimationUtility.SetKeyLeftTangentMode(c, i, AnimationUtility.TangentMode.Constant);
                AnimationUtility.SetKeyRightTangentMode(c, i, AnimationUtility.TangentMode.Constant);
            }
            AnimationUtility.SetEditorCurve(clip, b, c);
        }

        // ---- controller -------------------------------------------------------------------------------------------

        static string BuildController(PxaSceneManifest m, string dir, AnimationClip clip)
        {
            string path = Find(dir, m.AssetId, PartController, $"{dir}/{m.AssetId}.controller", out bool occupied);
            if (occupied) { Occupied($"{dir}/{m.AssetId}.controller", "animator controller"); return null; }
            var ctrl = AssetDatabase.LoadAssetAtPath<AnimatorController>(path);
            if (ctrl == null) ctrl = AnimatorController.CreateAnimatorControllerAtPathWithClip(path, clip);
            ApplyLabels(ctrl, m.AssetId, PartController);
            return path;
        }

        // ---- prefab -----------------------------------------------------------------------------------------------

        static string BuildPrefab(PxaSceneManifest m, string dir, Dictionary<string, Sprite> sprites, RuntimeAnimatorController ctrl, Report r)
        {
            string path = Find(dir, m.AssetId, PartPrefab, $"{dir}/{m.AssetId}.prefab", out bool occupied);
            if (occupied) { Occupied($"{dir}/{m.AssetId}.prefab", "scene prefab"); return null; }
            bool create = !File.Exists(path);
            // a new root is built in a preview scene, so the scene open in the editor is not touched
            var preview = create ? EditorSceneManager.NewPreviewScene() : default;
            GameObject root;
            if (create)
            {
                root = new GameObject(m.AssetId);
                SceneManager.MoveGameObjectToScene(root, preview);
            }
            else root = PrefabUtility.LoadPrefabContents(path);
            try
            {
                Reconcile(root, m, sprites, ctrl, create, r);
                var saved = PrefabUtility.SaveAsPrefabAsset(root, path, out bool ok);
                if (!ok || saved == null) throw new InvalidOperationException("SaveAsPrefabAsset failed for " + path);
                ApplyLabels(saved, m.AssetId, PartPrefab);
                r.PrefabCreated = create;
            }
            finally
            {
                if (create) { Object.DestroyImmediate(root); EditorSceneManager.ClosePreviewScene(preview); }
                else PrefabUtility.UnloadPrefabContents(root);
            }
            return path;
        }

        static void Reconcile(GameObject root, PxaSceneManifest m, Dictionary<string, Sprite> sprites, RuntimeAnimatorController ctrl, bool create, Report r)
        {
            var anim = root.GetComponent<Animator>();   // no ?? on UnityEngine.Object (fake null)
            if (anim == null && ctrl != null) anim = root.AddComponent<Animator>();   // a static background gets none
            if (anim != null && create) anim.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            if (anim != null && ctrl != null && (anim.runtimeAnimatorController == null || create)) anim.runtimeAnimatorController = ctrl;
            if (anim != null && ctrl == null && anim.runtimeAnimatorController != null &&
                Array.IndexOf(AssetDatabase.GetLabels(anim.runtimeAnimatorController), ScenePrefix + m.AssetId) >= 0)
            {
                // the scene became static: drop the Animator PXA added (a user's own controller stays); keep the old assets
                var old = AssetDatabase.GetAssetPath(anim.runtimeAnimatorController);
                Object.DestroyImmediate(anim, true);
                PxaLog.WarnOnce("scene-static|" + m.AssetId + "|" + old, $"scene {m.AssetId} has no animated element now: its Animator was removed; " +
                    $"{old} and its loop clip are no longer used (delete them when nothing needs them).", old);
            }
            var par = root.GetComponent<PxaSceneParallax>();
            if (par == null) par = root.AddComponent<PxaSceneParallax>();
            var unlit = AssetDatabase.LoadAssetAtPath<Material>(PxaMenu.UnlitMaterialPath);   // URP; null = keep the default material
            var addMat = AssetDatabase.LoadAssetAtPath<Material>(AddMaterialPath);

            var keep = new HashSet<string>(StringComparer.Ordinal);
            var table = new List<PxaSceneParallax.Layer>();
            foreach (var L in m.Layers)
            {
                keep.Add(L.Id);
                var el = root.transform.Find(L.Id);
                if (el == null)
                {
                    el = new GameObject(L.Id).transform;
                    el.SetParent(root.transform, false);
                }
                el.gameObject.SetActive(true);
                el.localPosition = Vector3.zero;   // parallax offset 0 at rest (PxaSceneParallax moves it at run time)
                var spT = el.Find(SpriteChild);
                bool newRenderer = false;
                if (spT == null)
                {
                    spT = new GameObject(SpriteChild).transform;
                    spT.SetParent(el, false);
                }
                var sr = spT.GetComponent<SpriteRenderer>();
                if (sr == null) { sr = spT.gameObject.AddComponent<SpriteRenderer>(); newRenderer = true; }
                if (newRenderer && unlit != null) sr.sharedMaterial = unlit;   // shading is baked (lighting: baked)
                int x = L.X, y = L.Y;
                Sprite s;
                if (L.Animated)
                {
                    var first = L.Frames[0];
                    s = first.Cell >= 0 ? sprites[L.Cells[first.Cell]] : null;
                    foreach (var run in L.Frames) if (run.Cell >= 0) { x = run.X; y = run.Y; break; }
                }
                else s = sprites[L.Sprite];
                sr.sprite = s;
                sr.sortingOrder = L.Order * 10;
                spT.localPosition = LocalPosition(m, x, y);
                spT.localRotation = Quaternion.identity;
                spT.localScale = Vector3.one;
                table.Add(new PxaSceneParallax.Layer { id = L.Id, target = el, parallax = new Vector2(L.ParallaxX, L.ParallaxY) });
                // added light in linear (an fx that follows a light, D-30): the PXA additive material; back to the sprite
                // material when it is drawn over again. A material of the user's own is left alone
                if (L.Blend == "add-linear" && addMat != null && (newRenderer || sr.sharedMaterial == null || sr.sharedMaterial == unlit || IsDefaultSprite(sr.sharedMaterial)))
                    sr.sharedMaterial = addMat;
                else if (L.Blend != "add-linear" && addMat != null && sr.sharedMaterial == addMat)
                    sr.sharedMaterial = unlit != null ? unlit : AssetDatabase.GetBuiltinExtraResource<Material>("Sprites-Default.mat");
                if (L.Blend == "add-linear" && (sr.sharedMaterial == null || sr.sharedMaterial.shader == null || sr.sharedMaterial.shader.name != "PXA/Sprite Glow"))
                    PxaLog.WarnOnce("scene-addlinear-mat|" + m.AssetId + "|" + L.Id, addMat == null
                        ? $"scene {m.AssetId}: element {L.Id} is added light (\"add-linear\") but {AddMaterialPath} is missing: it draws over."
                        : $"scene {m.AssetId}: element {L.Id} is added light (\"add-linear\") and keeps your material {sr.sharedMaterial?.name}: give it an additive (Blend One One) material, else it draws over.", null);
                if (L.Blend == "add-linear" && QualitySettings.activeColorSpace != ColorSpace.Linear)
                    PxaLog.WarnOnce("scene-addlinear|" + m.AssetId + "|" + L.Id, $"scene {m.AssetId}: element {L.Id} is added light in linear (\"add-linear\"); this project is in Gamma colour space, where it draws too bright.", null);
                if (L.Blend == "add")
                    PxaLog.WarnOnce("scene-add|" + m.AssetId + "|" + L.Id, $"scene {m.AssetId}: element {L.Id} is \"add\" (added light): give its renderer an additive material, the default sprite material draws it over.", null);
            }
            // children PXA made before that are no longer part of the scene: deactivated, never deleted
            foreach (var old in par.Layers)
            {
                if (old.target == null || keep.Contains(old.id) || old.target.parent != root.transform) continue;
                if (old.target.gameObject.activeSelf) { old.target.gameObject.SetActive(false); r.Deactivated.Add(old.id); }
                table.Add(new PxaSceneParallax.Layer { id = old.id, target = old.target, parallax = old.parallax });
            }
            ReconcileLights(root, m, sprites, create, table, r);
            par.Configure(m.Ppu, table);
            if (r.Deactivated.Count > 0)
                PxaLog.WarnOnce("scene-removed|" + m.AssetId + "|" + string.Join(",", r.Deactivated),
                    $"scene {m.AssetId}: element(s) or light(s) {string.Join(", ", r.Deactivated)} are no longer in the manifest; their objects are deactivated in the prefab (delete them when nothing needs them).", null);
        }

        // ---- scene lights (M5, D-28; 07 §13) -------------------------------------------------------------------

        /// <summary>
        /// Glow children of the elements and the Lights child: created when missing, updated in place, found by name.
        /// A glow or light no longer in the manifest is deactivated (never deleted); a manifest without lights
        /// deactivates them all (the scene as baked). Kept: your fields of PxaSceneLight / PxaSceneLights, components
        /// and children you add, renderer materials, Light2D settings PXA does not own (PXA owns its colour,
        /// intensity, outer radius and enabled state, off in the prefab; a Light2D you removed is not added again).
        /// Glow renderers and Light2Ds are off in the prefab, so the prefab looks exactly as baked in edit mode.
        /// </summary>
        static void ReconcileLights(GameObject root, PxaSceneManifest m, Dictionary<string, Sprite> sprites, bool create, List<PxaSceneParallax.Layer> table, Report r)
        {
            // PXA's own objects only: the Lights child is PXA's when it holds PxaSceneLights; a glow renderer is PXA's when
            // PxaSceneLights / a PxaSceneLight lists it or it uses the PXA glow material. Same-named objects of yours are
            // never touched.
            var lightsT = root.transform.Find(LightsChild);
            var host = lightsT != null ? lightsT.GetComponent<PxaSceneLights>() : null;
            if (lightsT != null && host == null)
            {
                if (m.Lights != null)
                    PxaLog.WarnOnce("scene-lights-name|" + m.AssetId, $"scene {m.AssetId}: the prefab has a child \"{LightsChild}\" that PXA did not make; its lights and glow are not imported. Rename that child to get them.", null);
                return;
            }
            var mat = AssetDatabase.LoadAssetAtPath<Material>(GlowMaterialPath);
            var owned = new HashSet<SpriteRenderer>();
            if (host != null)
            {
                foreach (var g in host.SceneGlow) if (g != null) owned.Add(g);
                foreach (var l in lightsT.GetComponentsInChildren<PxaSceneLight>(true)) foreach (var g in l.Glow) if (g != null) owned.Add(g);
            }
            bool Owned(SpriteRenderer sr) => sr != null && (owned.Contains(sr) || (mat != null && sr.sharedMaterial == mat));

            var keepGlow = new HashSet<Transform>();
            var glowById = new Dictionary<string, SpriteRenderer>(StringComparer.Ordinal);
            if (m.Lights != null)
            {
                foreach (var g in m.Glow)
                {
                    var el = root.transform.Find(g.Of);
                    if (el == null) continue;
                    string name = g.Light != null ? GlowChild + "__" + g.Light : GlowChild;
                    var t = el.Find(name);
                    SpriteRenderer sr;
                    if (t == null)
                    {
                        t = new GameObject(name).transform;
                        t.SetParent(el, false);
                        sr = t.gameObject.AddComponent<SpriteRenderer>();
                        if (mat != null) sr.sharedMaterial = mat;
                    }
                    else if (!Owned(sr = t.GetComponent<SpriteRenderer>()))
                    {
                        PxaLog.WarnOnce("scene-glow-name|" + m.AssetId + "|" + g.Id, $"scene {m.AssetId}: {g.Of}/{name} is an object PXA did not make; glow {g.Id} is not imported. Rename that object to get it.", null);
                        continue;
                    }
                    t.gameObject.SetActive(true);
                    sr.enabled = false;   // PxaSceneLights shows it at run time; the prefab = the scene as baked
                    sr.sprite = sprites[g.Sprite];
                    var elSr = el.Find(SpriteChild)?.GetComponent<SpriteRenderer>();
                    if (elSr != null) sr.sortingLayerID = elSr.sortingLayerID;   // follows a sorting layer you gave the element
                    sr.sortingOrder = g.Order * 10 + 1;
                    t.localPosition = LocalPosition(m, g.X, g.Y);
                    t.localRotation = Quaternion.identity;
                    t.localScale = Vector3.one;
                    keepGlow.Add(t);
                    glowById[g.Id] = sr;
                    r.Glow.Add(g.Id);
                }
            }
            // PXA glow that is no longer in the manifest: deactivated, never deleted
            foreach (Transform el in root.transform)
            {
                if (el == lightsT) continue;
                foreach (Transform c in el)
                    if (!keepGlow.Contains(c) && c.gameObject.activeSelf && Owned(c.GetComponent<SpriteRenderer>()))
                        c.gameObject.SetActive(false);
            }
            if (m.Lights == null)
            {
                if (lightsT != null && lightsT.gameObject.activeSelf)
                {
                    lightsT.gameObject.SetActive(false);
                    PxaLog.WarnOnce("scene-lights-off|" + m.AssetId, $"scene {m.AssetId}: the manifest has no lights now; its {LightsChild} object and glow are deactivated in the prefab.", null);
                }
                return;
            }
            if (lightsT == null)
            {
                lightsT = new GameObject(LightsChild).transform;
                lightsT.SetParent(root.transform, false);
                lightsT.SetAsLastSibling();
            }
            lightsT.gameObject.SetActive(true);
            lightsT.localPosition = Vector3.zero;
            if (host == null) host = lightsT.gameObject.AddComponent<PxaSceneLights>();
            bool use2D = Renderer2DActive();
            r.Light2D = use2D;
            var list = new List<PxaSceneLight>();
            var keep = new HashSet<string>(StringComparer.Ordinal);
            foreach (var l in m.Lights)
            {
                keep.Add(l.Id);
                var t = lightsT.Find(l.Id);
                if (t == null) { t = new GameObject(l.Id).transform; t.SetParent(lightsT, false); }
                t.gameObject.SetActive(true);
                var pos = LocalPosition(m, l.X, l.Y);
                t.localPosition = pos;
                t.localRotation = Quaternion.identity;
                t.localScale = Vector3.one;
                var c = t.GetComponent<PxaSceneLight>();
                if (c == null) c = t.gameObject.AddComponent<PxaSceneLight>();
                var glow = new List<SpriteRenderer>();
                foreach (var gid in l.Glow) if (glowById.TryGetValue(gid, out var gr)) glow.Add(gr);
                var srgb = SrgbColor(l);
                c.Configure(l.Id, l.Kind, l.Layer, srgb, l.Intensity, l.Radius / m.Ppu, l.Soft, l.Important, glow);
                ConfigureLight2D(c, use2D, srgb, l.Intensity, l.Radius / m.Ppu, l.Aspect);
                list.Add(c);
                table.Add(new PxaSceneParallax.Layer { id = LightPath(l.Id), target = t, parallax = new Vector2(l.ParallaxX, l.ParallaxY), rest = pos });
                r.Lights.Add(l.Id);
            }
            foreach (Transform t in lightsT)
                if (!keep.Contains(t.name) && t.GetComponent<PxaSceneLight>() != null && t.gameObject.activeSelf) { t.gameObject.SetActive(false); r.Deactivated.Add(LightPath(t.name)); }
            var sceneGlow = new List<SpriteRenderer>();
            foreach (var g in m.Glow) if (g.Light == null && glowById.TryGetValue(g.Id, out var gr)) sceneGlow.Add(gr);
            host.Configure(list, sceneGlow);
            if (!use2D && m.Lights.Length > 0) Hint2D(m);
        }

        /// <summary>sRGB colour of a light: the manifest's "#rrggbb", else its linear colour encoded.</summary>
        static Color SrgbColor(PxaSceneLightInfo l)
        {
            if (l.Srgb != null && ColorUtility.TryParseHtmlString(l.Srgb, out var c)) return c;
            return new Color(Mathf.LinearToGammaSpace(Mathf.Clamp01(l.Linear[0])), Mathf.LinearToGammaSpace(Mathf.Clamp01(l.Linear[1])), Mathf.LinearToGammaSpace(Mathf.Clamp01(l.Linear[2])), 1);
        }

        /// <summary>True when the active URP pipeline draws with the 2D Renderer (Light2D lights sprites only there).</summary>
        internal static bool Renderer2DActive()
        {
#if PXA_URP
            var urp = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
            if (urp == null) return false;
            var so = new SerializedObject(urp);
            var idx = so.FindProperty("m_DefaultRendererIndex");
            var list = urp.rendererDataList;
            int i = idx != null ? idx.intValue : 0;
            return i >= 0 && i < list.Length && list[i] is Renderer2DData;
#else
            return false;
#endif
        }

        /// <summary>Tests can force the Light2D path off / on (null = the project's renderer).</summary>
        internal static bool? ForceRenderer2D;

        static void ConfigureLight2D(PxaSceneLight c, bool use2D, Color srgb, float intensity, float radius, float aspect = 1)
        {
#if PXA_URP
            if (ForceRenderer2D.HasValue) use2D = ForceRenderer2D.Value;
            var l2 = c.GetComponent<Light2D>();
            bool added = false;
            if (l2 == null && use2D && !c.Light2DAdded)
            {
                l2 = c.gameObject.AddComponent<Light2D>();
                l2.lightType = Light2D.LightType.Point;
                l2.pointLightInnerRadius = 0;
                added = true;
            }
            if (l2 != null)
            {
                l2.color = srgb;
                l2.intensity = intensity;
                l2.pointLightOuterRadius = Mathf.Max(0.01f, radius);
                // a stretched pool (aspect != 1): a URP point light ignores the transform's scale, so the light PXA added
                // becomes a freeform capsule (a thin core along the long axis, falloff = the short half axis); a Light2D
                // of your own keeps its type
                if (added || c.Light2DAdded) ShapeLight2D(l2, Mathf.Max(0.01f, radius), aspect);
                // off in the prefab: a Light2D changes every lit sprite of the scene (URP 2D: without a Global Light 2D,
                // lit sprites outside the lights go dark). PxaSceneLights.light2D switches them on at run time.
                l2.enabled = false;
            }
            c.SetLight2D(l2, added);
#endif
        }

#if PXA_URP
        /// <summary>Point light for a round pool; for aspect (height / width) away from 1 a freeform light whose shape
        /// path is a thin ellipse along the long axis, its falloff the short half axis: about the engine's
        /// elliptical pool (half width = radius, half height = radius × aspect).</summary>
        internal static void ShapeLight2D(Light2D l2, float radius, float aspect)
        {
            float rx = radius, ry = radius * aspect;
            float shortR = Mathf.Min(rx, ry), core = Mathf.Max(rx, ry) - shortR;
            if (Mathf.Abs(aspect - 1) < 0.05f || core < 0.02f)
            {
                if (l2.lightType != Light2D.LightType.Point) { l2.lightType = Light2D.LightType.Point; l2.pointLightInnerRadius = 0; }
                return;
            }
            const int n = 16;
            bool wide = rx >= ry;
            float thin = Mathf.Max(0.01f, shortR * 0.08f);
            var path = new Vector3[n];
            for (int i = 0; i < n; i++)
            {
                float a = i * Mathf.PI * 2 / n, ca = Mathf.Cos(a) * core, sa = Mathf.Sin(a) * thin;
                path[i] = wide ? new Vector3(ca, sa, 0) : new Vector3(sa, ca, 0);
            }
            l2.lightType = Light2D.LightType.Freeform;
            l2.SetShapePath(path);
            l2.shapeLightFalloffSize = shortR;
        }
#endif

        static void Hint2D(PxaSceneManifest m)
        {
            const string key = "PixelcoreUnity.Pxa.SceneLights2DHint";
            if (SessionState.GetBool(key, false)) return;
            SessionState.SetBool(key, true);
            Debug.Log($"[PXA] scene {m.AssetId}: the active render pipeline is not URP with the 2D Renderer, so its lights get no Light2D " +
                      "(lit sprites would not see them). They keep their place and the glow (PXA/Sprite Glow + Bloom) works on any URP renderer.");
        }

        static void LightingHint(string manifestPath, PxaSceneManifest m)
        {
            if (m.Lighting != "baked" || !PxaSettings.instance.lightingHint) return;
            if (AssetDatabase.LoadAssetAtPath<Material>(PxaMenu.UnlitMaterialPath) != null) return;   // renderers got the unlit material
            const string key = "PixelcoreUnity.Pxa.SceneLightingHint";
            if (SessionState.GetBool(key, false)) return;
            SessionState.SetBool(key, true);
            Debug.Log($"[PXA] {manifestPath}: the scene's light is baked into its pixels; draw it with an unlit sprite material.");
        }
    }
}
