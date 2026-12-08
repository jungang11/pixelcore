using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// What the layout editor works on (F20, D-32): a PXA scene prefab instance in the open scene, its manifest, the pxa
    /// workspace that builds it (found from the manifest's place: the workspace whose <c>unity.assetsRoot</c> +
    /// <c>outDir</c> holds it; no path is stored in the project), the scene's plan.json and which of its items may move.
    /// </summary>
    public sealed class PxaLayoutTarget
    {
        public const string PrefWorkspace = "PXA.Layout.Workspace";

        public Transform Root;
        public string ManifestPath, AssetId, WorkspaceDir, AssetDir, PlanPath;
        public PxaSceneManifest Manifest;
        public PxaPlanDocument Plan;
        /// <summary>Ids the editor may move, and where that list comes from (asset.json or the page's source).</summary>
        public readonly HashSet<string> Editable = new HashSet<string>(StringComparer.Ordinal);
        public string EditableSource;
        public readonly List<string[]> Groups = new List<string[]>();
        public readonly List<string> Notes = new List<string>();

        // ---- finding it ----------------------------------------------------------------------------------------------

        /// <summary>The PXA scene instance <paramref name="go"/> belongs to, or null (with <paramref name="why"/>).</summary>
        public static Transform FindRoot(GameObject go, out string manifestPath, out string why)
        {
            manifestPath = null;
            why = "Select a PXA scene (prefab instance) in the open scene.";
            for (var t = go != null ? go.transform : null; t != null; t = t.parent)
            {
                var inst = PrefabUtility.GetNearestPrefabInstanceRoot(t.gameObject);
                if (inst == null) continue;
                var prefab = PrefabUtility.GetPrefabAssetPathOfNearestInstanceRoot(inst);
                if (string.IsNullOrEmpty(prefab) || !prefab.EndsWith(".prefab", StringComparison.OrdinalIgnoreCase)) continue;
                var mp = prefab.Substring(0, prefab.Length - ".prefab".Length) + ".pxa.json";
                if (PxaSceneManifest.IsSceneManifest(mp)) { manifestPath = mp; return inst.transform; }
                t = inst.transform;   // a prefab of something else: look further up
            }
            return null;
        }

        /// <summary>Every PXA scene instance in the loaded scenes.</summary>
        public static List<Transform> FindAll()
        {
            var list = new List<Transform>();
            foreach (var p in UnityEngine.Object.FindObjectsByType<PxaSceneParallax>(FindObjectsInactive.Exclude, FindObjectsSortMode.None))
            {
                var r = FindRoot(p.gameObject, out _, out _);
                if (r != null && !list.Contains(r)) list.Add(r);
            }
            return list;
        }

        public static PxaLayoutTarget Load(Transform root, string manifestPath, out string error)
        {
            error = null;
            var m = PxaSceneManifest.Load(manifestPath);
            if (m == null || !m.IsScene || m.Errors.Count > 0) { error = $"{manifestPath}: not a valid PXA scene manifest."; return null; }
            var t = new PxaLayoutTarget { Root = root, ManifestPath = manifestPath, Manifest = m, AssetId = m.AssetId };
            t.WorkspaceDir = FindWorkspace(manifestPath, out error);
            if (t.WorkspaceDir == null) return null;
            t.AssetDir = Path.Combine(t.WorkspaceDir, "assets", m.AssetId);
            t.PlanPath = Path.Combine(t.AssetDir, "plan.json");
            if (!File.Exists(t.PlanPath)) { error = $"The scene '{m.AssetId}' has no plan.json in its workspace folder: its layout is all in the scene script (edit via the scene script, AI-assisted)."; return null; }
            try { t.Plan = PxaPlanDocument.Parse(File.ReadAllText(t.PlanPath)); }
            catch (Exception e) { error = $"plan.json of '{m.AssetId}' could not be read: {e.Message}"; return null; }
            if (t.Plan.Width != m.Width || t.Plan.Height != m.Height)
            {
                // the page multiplies the plan's fractions by its own size: px are scene px
                t.Notes.Add($"plan.json says size {t.Plan.Width}×{t.Plan.Height}, the scene is {m.Width}×{m.Height}: px are the scene's.");
                t.Plan.UseSize(m.Width, m.Height);
            }
            t.ReadSpec();
            return t;
        }

        /// <summary>
        /// The pxa workspace folder that writes <paramref name="manifestPath"/>: the preference if set, else the
        /// <c>pxa.project.json</c> under the Unity project whose Unity output folder contains the manifest's folder.
        /// </summary>
        public static string FindWorkspace(string manifestPath, out string error)
        {
            error = null;
            string projectRoot = Path.GetDirectoryName(Application.dataPath);
            string outFolder = Norm(Path.GetDirectoryName(Path.GetDirectoryName(Path.GetFullPath(Path.Combine(projectRoot, manifestPath)))));
            var pref = EditorPrefs.GetString(PrefWorkspace, "");
            var candidates = new List<string>();
            if (!string.IsNullOrEmpty(pref)) candidates.Add(pref);
            Scan(projectRoot, 0, candidates);
            foreach (var ws in candidates)
            {
                var pj = Path.Combine(ws, "pxa.project.json");
                if (!File.Exists(pj)) continue;
                try
                {
                    if (!(PxaJson.Parse(File.ReadAllText(pj)) is Dictionary<string, object> o) || !(o.TryGetValue("unity", out var u) && u is Dictionary<string, object> unity)) continue;
                    var root = unity.TryGetValue("assetsRoot", out var ar) ? ar as string : null;
                    var outDir = unity.TryGetValue("outDir", out var od) ? od as string ?? "" : "";
                    if (root == null) continue;
                    if (Norm(Path.GetFullPath(Path.Combine(ws, root, outDir))) == outFolder) return Path.GetFullPath(ws);
                }
                catch (Exception) { }
            }
            error = $"No pxa workspace writes {Path.GetDirectoryName(Path.GetDirectoryName(manifestPath))}: looked for a pxa.project.json under the project " +
                    "whose unity.assetsRoot + outDir is that folder. Set the workspace folder in the editor's settings.";
            return null;
        }

        static readonly HashSet<string> SkipDirs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            { "Library", "Temp", "Logs", "obj", "Build", "Builds", "node_modules", ".git", "UserSettings", "Packages", "Assets", "ProjectSettings", ".pxa", "build" };

        static void Scan(string dir, int depth, List<string> found)
        {
            if (depth > 4) return;
            try
            {
                if (File.Exists(Path.Combine(dir, "pxa.project.json"))) found.Add(dir);
                foreach (var d in Directory.GetDirectories(dir))
                    if (!SkipDirs.Contains(Path.GetFileName(d))) Scan(d, depth + 1, found);
            }
            catch (Exception) { }
        }

        static string Norm(string p) => p.Replace('\\', '/').TrimEnd('/').ToLowerInvariant();

        /// <summary>asset.json <c>layout</c> (editable, groups), else the ids the page reads from the plan.</summary>
        void ReadSpec()
        {
            Dictionary<string, object> spec = null;
            try { spec = PxaJson.Parse(File.ReadAllText(Path.Combine(AssetDir, "asset.json"))) as Dictionary<string, object>; }
            catch (Exception e) { Notes.Add("asset.json could not be read: " + e.Message); }
            var layout = spec != null && spec.TryGetValue("layout", out var l) ? l as Dictionary<string, object> : null;
            if (layout != null && layout.TryGetValue("editable", out var ed) && ed is List<object> edl)
            {
                foreach (var x in edl) if (x is string s) Editable.Add(s);
                EditableSource = "asset.json layout.editable";
                foreach (var id in new List<string>(Editable))
                    if (Plan.Find(id) == null) { Notes.Add($"layout.editable: '{id}' is not in plan.json."); Editable.Remove(id); }
            }
            else
            {
                // the script also compares ids of movers, fx, …: keep only what plan.json has
                foreach (var id in ReadByScript(AssetDir)) if (Plan.Find(id) != null) Editable.Add(id);
                EditableSource = "read by the scene script";
            }
            if (layout != null && layout.TryGetValue("groups", out var gr) && gr is List<object> grl)
                foreach (var g in grl)
                    if (g is List<object> gl)
                    {
                        var ids = new List<string>();
                        foreach (var x in gl) if (x is string s && Plan.Find(s) != null) ids.Add(s);
                        if (ids.Count > 1) Groups.Add(ids.ToArray());
                    }
        }

        static readonly Regex BoxCall = new Regex(@"\bbox\(\s*['""]([^'""]+)['""]\s*\)");
        static readonly Regex IdCompare = new Regex(@"\.id\s*===?\s*['""]([^'""]+)['""]");
        static readonly Regex LampRead = new Regex(@"\blight\.lamps\[\s*(\d+)\s*\]");

        /// <summary>
        /// Plan ids the scene's page uses: <c>box('&lt;id&gt;')</c>, <c>….id === '&lt;id&gt;'</c> (a shape found by id) and
        /// <c>light.lamps[&lt;n&gt;]</c>, in every .js / .mjs file of the asset folder.
        /// </summary>
        public static List<string> ReadByScript(string assetDir)
        {
            var ids = new List<string>();
            if (!Directory.Exists(assetDir)) return ids;
            foreach (var f in Directory.GetFiles(assetDir))
            {
                if (!f.EndsWith(".js", StringComparison.OrdinalIgnoreCase) && !f.EndsWith(".mjs", StringComparison.OrdinalIgnoreCase)) continue;
                ReadByScriptText(File.ReadAllText(f), ids);
            }
            return ids;
        }

        public static void ReadByScriptText(string source, List<string> ids)
        {
            source = StripComments(source);
            foreach (Match m in BoxCall.Matches(source)) Add(ids, m.Groups[1].Value);
            foreach (Match m in IdCompare.Matches(source)) Add(ids, m.Groups[1].Value);
            foreach (Match m in LampRead.Matches(source)) Add(ids, PxaPlanDocument.LampId(int.Parse(m.Groups[1].Value)));
        }

        static void Add(List<string> ids, string id) { if (!ids.Contains(id)) ids.Add(id); }

        /// <summary>The source without // and /* */ comments (strings and template literals kept, so "a//b" stays).</summary>
        static string StripComments(string s)
        {
            var sb = new System.Text.StringBuilder(s.Length);
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c == '"' || c == '\'' || c == '`')
                {
                    int j = i + 1;
                    while (j < s.Length && s[j] != c) j += s[j] == '\\' ? 2 : 1;
                    j = Math.Min(j, s.Length - 1);
                    sb.Append(s, i, j - i + 1);
                    i = j;
                }
                else if (c == '/' && i + 1 < s.Length && s[i + 1] == '/') { while (i < s.Length && s[i] != '\n') i++; if (i < s.Length) sb.Append('\n'); }
                else if (c == '/' && i + 1 < s.Length && s[i + 1] == '*') { int e = s.IndexOf("*/", i + 2, StringComparison.Ordinal); i = e < 0 ? s.Length : e + 1; sb.Append(' '); }
                else sb.Append(c);
            }
            return sb.ToString();
        }

        // ---- using it ------------------------------------------------------------------------------------------------

        /// <summary>The ids that move with <paramref name="id"/> (itself first).</summary>
        public List<string> GroupOf(string id)
        {
            var r = new List<string> { id };
            foreach (var g in Groups)
                if (Array.IndexOf(g, id) >= 0)
                    foreach (var x in g) if (!r.Contains(x) && Editable.Contains(x)) r.Add(x);
            return r;
        }

        /// <summary>
        /// Where the art of <paramref name="plane"/> is now, relative to where it was baked (world units): the band's
        /// current parallax offset (zero at rest, e.g. in Edit mode), so handles sit on the art.
        /// </summary>
        public Vector3 PlaneOffset(string plane)
        {
            var par = Root != null ? Root.GetComponent<PxaSceneParallax>() : null;
            if (par == null || string.IsNullOrEmpty(plane)) return Vector3.zero;
            foreach (var l in par.Layers)
                if (l.id == plane && l.target != null)
                    return Root.TransformVector((Vector2)l.target.localPosition - l.rest);
            return Vector3.zero;
        }

        /// <summary>Scene px of a plan item's plane → world.</summary>
        public Vector3 ToWorld(float x, float y, string plane) =>
            Root.TransformPoint(new Vector3((x - Plan.Width * 0.5f) / Manifest.Ppu, (Plan.Height * 0.5f - y) / Manifest.Ppu, 0)) + PlaneOffset(plane);

        /// <summary>World → scene px (not rounded) on the plane of an item.</summary>
        public Vector2 ToPx(Vector3 world, string plane)
        {
            var l = Root.InverseTransformPoint(world - PlaneOffset(plane));
            return new Vector2(l.x * Manifest.Ppu + Plan.Width * 0.5f, Plan.Height * 0.5f - l.y * Manifest.Ppu);
        }

        /// <summary>The file on disk is not the text the editor loaded (someone else wrote it).</summary>
        public bool PlanChangedOnDisk()
        {
            try { return !File.Exists(PlanPath) || File.ReadAllText(PlanPath) != Plan.Text; }
            catch (IOException) { return true; }
        }

        /// <summary>A path for messages: relative to the Unity project when inside it.</summary>
        public static string Display(string path)
        {
            if (string.IsNullOrEmpty(path)) return "";
            var root = Norm(Path.GetDirectoryName(Application.dataPath)) + "/";
            var p = path.Replace('\\', '/');
            return p.ToLowerInvariant().StartsWith(root) ? p.Substring(root.Length) : p;
        }
    }
}
