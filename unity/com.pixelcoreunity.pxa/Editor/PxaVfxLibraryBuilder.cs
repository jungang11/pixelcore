using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// Collects every effect sheet (manifest <c>asset.type</c> "vfx") into a <see cref="PxaVfxLibrary"/>. Runs from the
    /// menu, and by itself after an import when the project already has a library.
    /// </summary>
    public sealed class PxaVfxLibraryBuilder : AssetPostprocessor
    {
        public const string DefaultPath = "Assets/Art/PXA/PxaVfxLibrary.asset";
        const string LitPath = "Packages/com.unity.render-pipelines.universal/Runtime/Materials/Sprite-Lit-Default.mat";

        [MenuItem("PXA/Effects/Update Effect Library", false, 60)]
        static void Menu()
        {
            var lib = Update(true);
            if (lib == null) return;
            Selection.activeObject = lib;
            Debug.Log($"[PXA] {AssetDatabase.GetAssetPath(lib)}: {lib.effects.Count} effect(s)");
        }

        static bool s_Queued;
        static void OnPostprocessAllAssets(string[] imported, string[] deleted, string[] moved, string[] movedFrom)
        {
            if (s_Queued || !imported.Concat(moved).Concat(deleted).Any(IsEffect)) return;
            s_Queued = true;
            EditorApplication.delayCall += () => { s_Queued = false; Update(false); };
        }

        /// <summary>Effects, and the hand-drawn objects that a game shows the same way (a chest, a lever).</summary>
        static bool Ours(string type) => type == "vfx" || type == "object";

        static bool IsEffect(string path) =>
            PxaManifest.IsManifestPath(path) && (!System.IO.File.Exists(path) || Ours(PxaManifest.LoadCached(path).AssetType));

        /// <summary>The project's library (the first one found), or null.</summary>
        public static PxaVfxLibrary Existing() => AssetDatabase.FindAssets("t:" + nameof(PxaVfxLibrary))
            .Select(g => AssetDatabase.LoadAssetAtPath<PxaVfxLibrary>(AssetDatabase.GUIDToAssetPath(g))).FirstOrDefault(x => x != null && x.name == nameof(PxaVfxLibrary));

        /// <summary>Writes the library from the effect sheets in Assets/; without one, makes it only when asked to.</summary>
        public static PxaVfxLibrary Update(bool create)
        {
            var lib = Existing();
            if (lib == null && !create) return null;
            if (lib == null)
            {
                lib = ScriptableObject.CreateInstance<PxaVfxLibrary>();
                Folder(System.IO.Path.GetDirectoryName(DefaultPath)?.Replace('\\', '/'));
                AssetDatabase.CreateAsset(lib, DefaultPath);
            }
            return Fill(lib, Ours);
        }

        /// <summary>Fills a library with every sheet of the types asked for (characters: key "<id>/<animation>__<view>") and saves it.</summary>
        public static PxaVfxLibrary Fill(PxaVfxLibrary lib, Func<string, bool> types)
        {
            var found = new List<PxaVfxLibrary.Effect>();
            foreach (var png in PxaMenu.FindSheets())
            {
                var m = PxaManifest.LoadCached(PxaManifest.ManifestPathFor(png));
                if (!m.Ok || !types(m.AssetType)) continue;
                var sprites = AssetDatabase.LoadAllAssetsAtPath(png).OfType<Sprite>().GroupBy(s => s.name).ToDictionary(g => g.Key, g => g.First());
                found.AddRange(Read(m, n => sprites.TryGetValue(n, out var s) ? s : null));
            }
            lib.effects = found.OrderBy(e => e.key, StringComparer.Ordinal).ToList();
            if (lib.unlit == null) lib.unlit = AssetDatabase.LoadAssetAtPath<Material>(PxaMenu.UnlitMaterialPath);
            if (lib.litMaterial == null) lib.litMaterial = AssetDatabase.LoadAssetAtPath<Material>(LitPath);
            lib.Changed();
            EditorUtility.SetDirty(lib);
            AssetDatabase.SaveAssetIfDirty(lib);
            return lib;
        }

        /// <summary>The effects of one manifest (its frames, timing and the <c>effects</c> block: lit, light).</summary>
        public static IEnumerable<PxaVfxLibrary.Effect> Read(PxaManifest m, Func<string, Sprite> sprite)
        {
            var root = m.Root as Dictionary<string, object>;
            var info = root != null && root.TryGetValue("effects", out var fx) ? fx as Dictionary<string, object> : null;
            float ppu = m.Texture.Ppu > 0 ? m.Texture.Ppu : 32;
            foreach (var a in m.Animations)
            {
                var e = new PxaVfxLibrary.Effect { key = m.AssetId + "/" + a.Clip, loop = a.Loop, frames = new Sprite[a.Frames.Length], starts = new float[a.Frames.Length] };
                double t = 0;
                for (int i = 0; i < a.Frames.Length; i++)
                {
                    e.frames[i] = sprite(a.Frames[i].Sprite);
                    e.starts[i] = (float)t;
                    t += a.Frames[i].Dur / a.Fps;
                }
                e.length = (float)t;
                if (e.frames.Any(f => f == null)) continue;       // not imported yet: the next import comes back here
                if (info != null && info.TryGetValue(a.Name, out var one) && one is Dictionary<string, object> d)
                {
                    e.lit = d.TryGetValue("lit", out var lit) && lit is bool b && b;
                    if (d.TryGetValue("light", out var l) && l is Dictionary<string, object> lamp)
                    {
                        if (lamp.TryGetValue("color", out var c) && ColorUtility.TryParseHtmlString(c as string, out var col)) e.lightColor = col;
                        e.lightRadius = Number(lamp, "radius") / ppu;
                        e.lightIntensity = Number(lamp, "intensity");
                        if (lamp.TryGetValue("at", out var at) && at is List<object> p && p.Count == 2) e.lightAt = new Vector2((float)Convert.ToDouble(p[0]), (float)Convert.ToDouble(p[1])) / ppu;
                    }
                }
                yield return e;
            }
        }

        static float Number(Dictionary<string, object> d, string k) => d.TryGetValue(k, out var v) && v != null ? (float)Convert.ToDouble(v) : 0;

        static void Folder(string path)
        {
            if (string.IsNullOrEmpty(path) || AssetDatabase.IsValidFolder(path)) return;
            var parent = System.IO.Path.GetDirectoryName(path)?.Replace('\\', '/');
            Folder(parent);
            AssetDatabase.CreateFolder(parent, System.IO.Path.GetFileName(path));
        }
    }
}
