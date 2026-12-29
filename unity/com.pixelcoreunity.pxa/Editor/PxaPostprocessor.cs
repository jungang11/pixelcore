using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

[assembly: System.Runtime.CompilerServices.InternalsVisibleTo("PixelcoreUnity.Pxa.Editor.Tests")]

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// Imports <c>&lt;id&gt;.png</c> + <c>&lt;id&gt;.pxa.json</c> pairs written by the pxa CLI (U1: standard TextureImporter +
    /// AssetPostprocessor + .anim, S1). Manifest changes are detected twice (S1 §5-1): a source-asset dependency and a
    /// content-key check against TextureImporter.userData after every import or move.
    /// OnPreprocessTexture stays quiet (it may run in an import worker); Console warnings come from
    /// OnPostprocessAllAssets on the main process.
    /// </summary>
    public sealed class PxaPostprocessor : AssetPostprocessor
    {
        public override uint GetVersion() => 1;

        // Test hooks (internal): count PXA preprocess runs, switch off the content-key fallback, or skip the apply.
        internal static int TestPreprocessCount;
        internal static bool TestDisableFallback, TestSkipApply;

        static readonly HashSet<string> s_SliceLogged = new HashSet<string>();

        void OnPreprocessTexture()
        {
            if (!PxaManifest.IsPngPath(assetPath)) return;
            if (PxaNormalMap.SheetOf(assetPath) != null) { PxaNormalMap.Preprocess((TextureImporter)assetImporter); return; }
            string manifestPath = PxaManifest.ManifestPathFor(assetPath);
            if (!File.Exists(manifestPath))
            {
                PxaSceneImport.Preprocess(assetPath, (TextureImporter)assetImporter, context);   // <scene>__<element>.png (M3)
                return;
            }
            context.DependsOnSourceAsset(manifestPath);
            TestPreprocessCount++;

            var m = PxaManifest.LoadCached(manifestPath);
            if (!m.Ok) return;                                                        // reported by Check()
            if (m.Texture.Ppu <= 0) context.DependsOnCustomDependency(PxaSettings.PpuDependency);
            if (!m.PngMatches(PxaManifest.FileSha256Cached(assetPath))) return;       // stale: keep previous rects (S1-j)
            if (TestSkipApply) return;
            if (PxaTextureImport.Apply((TextureImporter)assetImporter, m, PxaSettings.instance) && s_SliceLogged.Add(assetPath))
                Debug.Log($"[PXA] {assetPath}: turned off the Sprite Editor \"Slice on Import\" option; the manifest defines the sprites.");
        }

        [Flags]
        enum Touch { None = 0, Png = 1, Manifest = 2, Moved = 4, Normal = 8 }

        // Loop guard (07 §10 M-11): a forced reimport that still leaves the sheet unapplied is not repeated.
        static readonly Dictionary<string, string> s_Pending = new Dictionary<string, string>();   // png → key forced
        static readonly HashSet<string> s_GaveUp = new HashSet<string>();                         // png|key
        static readonly Dictionary<string, int> s_Retries = new Dictionary<string, int>();

        internal static void ResetForTests()
        {
            s_Pending.Clear();
            s_GaveUp.Clear();
            s_Retries.Clear();
            s_SliceLogged.Clear();
            TestPreprocessCount = 0;
            TestDisableFallback = TestSkipApply = false;
        }

        static void OnPostprocessAllAssets(string[] imported, string[] deleted, string[] moved, string[] movedFrom)
        {
            PxaSceneImport.Collect(imported, moved);   // scene manifests and their textures (M3)
            Dictionary<string, Touch> work = null;
            for (int i = 0; i < imported.Length; i++) Collect(ref work, imported[i], false);
            for (int i = 0; i < moved.Length; i++) Collect(ref work, moved[i], true);
            if (work == null) return;
            foreach (var kv in work) Check(kv.Key, kv.Value);
        }

        static void Collect(ref Dictionary<string, Touch> work, string path, bool moved)
        {
            string png;
            Touch t;
            if (PxaManifest.IsManifestPath(path)) { png = PxaManifest.PngPathFor(path); t = Touch.Manifest; }
            else if (PxaNormalMap.SheetOf(path) is { } sheet) { png = sheet; t = Touch.Normal; }
            else if (PxaManifest.IsPngPath(path))
            {
                png = path;
                t = Touch.Png;
                if (!File.Exists(PxaManifest.ManifestPathFor(png))) return;
            }
            else return;
            if (!File.Exists(png)) return;
            if (moved) t |= Touch.Moved;
            if (work == null) work = new Dictionary<string, Touch>();
            work.TryGetValue(png, out var cur);
            work[png] = cur | t;
        }

        static void Check(string png, Touch touch)
        {
            try { CheckUnsafe(png, touch); }
            catch (Exception e)
            {
                PxaLog.WarnOnce("exception|" + png + "|" + e.GetType().Name + "|" + e.Message,
                    $"{png}: import step failed, previous sprites and clips are kept: {e.GetType().Name}: {e.Message}",
                    PxaManifest.ManifestPathFor(png));
            }
        }

        static void CheckUnsafe(string png, Touch touch)
        {
            string manifestPath = PxaManifest.ManifestPathFor(png);
            var m = PxaManifest.LoadCached(manifestPath);
            if (!m.Ok)
            {
                PxaLog.WarnOnce("invalid|" + png + "|" + string.Join("|", m.Errors),
                    $"{manifestPath}: cannot apply the manifest, keeping the previous sprites: {m.Errors[0]}" +
                    (m.Errors.Count > 1 ? $" (+{m.Errors.Count - 1} more)" : "") + ". Rebuild it with `pxa build`.", manifestPath);
                return;
            }
            if (!m.PngMatches(PxaManifest.FileSha256Cached(png)))
            {
                // PNG newer than the manifest: normal for a moment while the CLI writes (PNG first, manifest second).
                // The manifest arriving with a different PNG is not transient: the PNG was edited or replaced.
                if ((touch & (Touch.Manifest | Touch.Moved)) != 0)
                    PxaLog.WarnOnce("stale|" + png + "|" + m.ContentKey,
                        $"{png}: the PNG does not match texture.sha256 in {Path.GetFileName(manifestPath)}, keeping the previous " +
                        "sprites. Was the PNG edited by hand? Run `pxa build` again (or `--force`) to regenerate both files.", manifestPath);
                return;
            }
            if (!m.IntegrityOk)
                PxaLog.WarnOnce("integrity|" + png + "|" + m.ContentKey,
                    $"{manifestPath}: edited by hand (integrity does not match). Imported anyway, but the next `pxa build` " +
                    "will refuse to overwrite it (exit 4). Change the asset spec instead and rebuild with --force.", manifestPath);
            for (int i = 0; i < m.Notes.Count; i++)
                PxaLog.WarnOnce("note|" + png + "|" + m.ContentKey + "|" + i, $"{manifestPath}: {m.Notes[i]}", manifestPath);

            var ti = AssetImporter.GetAtPath(png) as TextureImporter;
            if (ti == null) return;
            if (!PxaTextureImport.IsApplied(ti, m))
            {
                // Manifest changed without the dependency firing (after a move or rename, S1-i) or the PNG was
                // imported before its manifest existed: force one reimport. If that import still does not apply the
                // manifest (e.g. an import worker without this package state), warn once and stop.
                if (TestDisableFallback) return;
                string id = png + "|" + m.ContentKey;
                if (s_GaveUp.Contains(id)) return;
                if ((touch & Touch.Png) != 0 && s_Pending.TryGetValue(png, out var pk) && pk == m.ContentKey)
                {
                    s_Pending.Remove(png);
                    s_GaveUp.Add(id);
                    PxaLog.WarnOnce("notapplied|" + png,
                        $"{png}: the manifest was not applied by a forced reimport; not retrying this session. " +
                        "Check the Console for import errors, then use Assets > PXA > Reimport PXA Sheets.", manifestPath);
                    return;
                }
                s_Pending[png] = m.ContentKey;
                AssetDatabase.ImportAsset(png, ImportAssetOptions.ForceUpdate);
                return;
            }
            s_Pending.Remove(png);
            if (m.Texture.Ppu <= 0)
                PxaLog.WarnOnce("ppu|" + png + "|" + m.ContentKey,
                    $"{manifestPath}: no texture.ppu; using {PxaSettings.instance.defaultPixelsPerUnit} from the PXA project settings.", manifestPath);

            if ((touch & (Touch.Png | Touch.Normal)) != 0 && PxaNormalMap.Link(ti, png)) return;      // comes back when that import is done
            if ((touch & Touch.Png) != 0) BuildClips(png, m);
            LightingHint(png, m);
        }

        static void BuildClips(string png, PxaManifest m)
        {
            var r = PxaClipBuilder.Build(png, m, PxaSettings.instance);
            if (r.Copies.Count > 0)
                PxaLog.WarnOnce("copies|" + png + "|" + string.Join(",", r.Copies),
                    $"{png}: {r.Copies.Count} copied clip(s) carry this sheet's PXA labels and are left unchanged: " +
                    string.Join(", ", r.Copies) + ". The original clips are updated. Remove the pxa labels from the copies " +
                    "to stop this message.", null);
            if (r.Deferred == 0) { s_Retries.Remove(png); return; }
            // Labelled clip or sprites not loadable yet (e.g. Library rebuild order): retry after this import cycle.
            s_Retries.TryGetValue(png, out int n);
            if (n >= 3)
            {
                s_Retries.Remove(png);
                PxaLog.WarnOnce("deferred|" + png + "|" + m.ContentKey,
                    $"{png}: {r.Deferred} clip(s) could not be updated (clip or sprites not loadable). Reimport the PNG.", null);
                return;
            }
            s_Retries[png] = n + 1;
            EditorApplication.delayCall += () =>
            {
                if (!File.Exists(png)) return;
                var again = PxaManifest.LoadCached(PxaManifest.ManifestPathFor(png));
                if (again.Ok && PxaTextureImport.IsApplied(AssetImporter.GetAtPath(png) as TextureImporter, again)) BuildClips(png, again);
            };
        }

        static void LightingHint(string png, PxaManifest m)
        {
            if (m.Lighting != "baked" || !PxaSettings.instance.lightingHint) return;
            if (GraphicsSettings.currentRenderPipeline == null) return;   // built-in renderer: Sprites-Default is unlit
            const string key = "PixelcoreUnity.Pxa.LightingHint";
            if (SessionState.GetBool(key, false)) return;
            SessionState.SetBool(key, true);
            Debug.Log($"[PXA] {png}: shading is baked into the pixels (lighting: baked). With 2D lights, use the material " +
                      "Sprite-Unlit-Default (GameObject > PXA > Use Unlit Sprite Material) or keep the Global Light 2D at " +
                      "intensity 1, or the shading is applied twice. Existing renderers are not changed. " +
                      "(Hint shown once per session; turn it off in Project Settings > Pixelcore for Unity (PXA).)");
        }
    }

    /// <summary>Editor start: PPU custom dependency, and a one-time reimport of sheets from another ImportVersion.</summary>
    [InitializeOnLoad]
    static class PxaStartup
    {
        static PxaStartup()
        {
            PxaSettings.RegisterPpuDependency();
            const string key = "PixelcoreUnity.Pxa.VersionChecked";
            if (SessionState.GetInt(key, 0) == PxaTextureImport.ImportVersion) return;
            SessionState.SetInt(key, PxaTextureImport.ImportVersion);
            EditorApplication.delayCall += () => ReimportOutdated();
        }

        /// <summary>Force-reimports the sheets whose userData was written by another ImportVersion. Returns their paths.</summary>
        internal static List<string> ReimportOutdated()
        {
            var outdated = new List<string>();
            foreach (var p in PxaMenu.FindSheets())
                if (AssetImporter.GetAtPath(p) is TextureImporter ti && PxaTextureImport.IsOutdated(ti.userData)) outdated.Add(p);
            if (outdated.Count == 0) return outdated;
            AssetDatabase.StartAssetEditing();
            try { foreach (var p in outdated) AssetDatabase.ImportAsset(p, ImportAssetOptions.ForceUpdate); }
            finally { AssetDatabase.StopAssetEditing(); }
            Debug.Log($"[PXA] reimported {outdated.Count} sheet(s) from an older importer version");
            return outdated;
        }
    }

    static class PxaLog
    {
        static readonly HashSet<string> s_Warned = new HashSet<string>();

        /// <param name="contextPath">Asset to ping from the Console; loaded only when the warning is emitted.</param>
        public static void WarnOnce(string key, string message, string contextPath)
        {
            if (!s_Warned.Add(key)) return;
            Object ctx = contextPath != null ? AssetDatabase.LoadMainAssetAtPath(contextPath) : null;
            Debug.LogWarning("[PXA] " + message, ctx);
        }

        internal static void ResetForTests()
        {
            s_Warned.Clear();
            PxaPostprocessor.ResetForTests();
            PxaSceneImport.ResetForTests();
            PxaManifest.ClearCache();
        }
    }
}
