using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.AssetImporters;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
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
                foreach (var o in AssetDatabase.LoadAllAssetsAtPath(dir + "/" + t.File))
                    if (o is Sprite sp) sprites[sp.name] = sp;
            foreach (var L in m.Layers)
            {
                string need = L.Animated ? L.Cells[0] : L.Sprite;
                if (!sprites.ContainsKey(need)) { r.State = "waiting"; return r; }
            }

            // a static background (nothing animated): no clip, no controller, no Animator
            bool animated = Array.Exists(m.Layers, L => L.Animated);
            r.Clip = animated ? BuildClip(m, dir, sprites, r) : null;
            var clip = r.Clip != null ? AssetDatabase.LoadAssetAtPath<AnimationClip>(r.Clip) : null;
            r.Controller = clip != null ? BuildController(m, dir, clip) : null;
            r.Prefab = BuildPrefab(m, dir, sprites, r.Controller != null ? AssetDatabase.LoadAssetAtPath<RuntimeAnimatorController>(r.Controller) : null, r);
            r.State = "built";
            Debug.Log($"[PXA] {manifestPath}: scene {m.AssetId} applied ({m.Layers.Length} elements, {m.Textures.Length} textures" +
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

        /// <summary>Scene px (top-left of a sprite) → local position of the sprite child (pivot top-left, scene centred).</summary>
        public static Vector3 LocalPosition(PxaSceneManifest m, int x, int y) =>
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
            foreach (var b in AnimationUtility.GetObjectReferenceCurveBindings(clip))
                if (old.Contains(b.path) && b.type == typeof(SpriteRenderer) && b.propertyName == "m_Sprite") AnimationUtility.SetObjectReferenceCurve(clip, b, null);
            foreach (var b in AnimationUtility.GetCurveBindings(clip))
                if (old.Contains(b.path) && b.type == typeof(Transform) && b.propertyName.StartsWith("m_LocalPosition", StringComparison.Ordinal)) AnimationUtility.SetEditorCurve(clip, b, null);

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
            par.Configure(m.Ppu, table);
            if (r.Deactivated.Count > 0)
                PxaLog.WarnOnce("scene-removed|" + m.AssetId + "|" + string.Join(",", r.Deactivated),
                    $"scene {m.AssetId}: element(s) {string.Join(", ", r.Deactivated)} are no longer in the manifest; their objects are deactivated in the prefab (delete them when nothing needs them).", null);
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
