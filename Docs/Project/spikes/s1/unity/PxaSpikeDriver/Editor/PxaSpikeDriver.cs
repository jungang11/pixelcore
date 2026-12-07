// S1 batchmode driver. Independent of the Pxa.Spike.Editor assembly so it survives "package removal" (S1-h).
// Args: -pxaOut <dir> -pxaLabel <label> [-pxaFixture <dir>] [-pxaOnly png|json]
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEditor.U2D.Sprites;
using UnityEngine;
using UnityEngine.UI;

public static class PxaSpikeDriver
{
    const string Root = "Assets/S1";
    const string StateFile = "pxa_s1_state.txt"; // project root, outside Assets: current png path
    static readonly string[] RefFiles = { Root + "/HeroPrefab.prefab", Root + "/HeroUI.prefab", Root + "/S1Scene.unity", Root + "/hero.controller" };

    static string Arg(string k) { var a = Environment.GetCommandLineArgs(); int i = Array.IndexOf(a, k); return i >= 0 && i + 1 < a.Length ? a[i + 1] : null; }
    static string PngPath => File.Exists(StateFile) ? File.ReadAllText(StateFile).Trim() : Root + "/Art/hero.png";
    static readonly List<string> Logs = new List<string>();
    static void Hook() { Application.logMessageReceived += (c, st, t) => { if (t != LogType.Log || c.StartsWith("[PXA]")) Logs.Add($"{t}: {c.Split('\n')[0]}"); }; }

    static void CopyFixture(string only)
    {
        var fx = Arg("-pxaFixture");
        var png = PngPath; var json = Path.ChangeExtension(png, null) + ".pxa.json";
        if (only != "json") File.Copy(Path.Combine(fx, "hero.png"), png, true);
        if (only != "png") File.Copy(Path.Combine(fx, "hero.pxa.json"), json, true);
    }

    // --- entry points ---
    public static void Setup()
    {
        Hook();
        Directory.CreateDirectory(Root + "/Art");
        File.WriteAllText(StateFile, Root + "/Art/hero.png");
        CopyFixture(null);
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        var png = PngPath;
        var sp = AssetDatabase.LoadAllAssetsAtPath(png).OfType<Sprite>().ToDictionary(s => s.name);
        var idle = AssetDatabase.LoadAssetAtPath<AnimationClip>(Root + "/Art/hero__idle.anim");
        var walk = AssetDatabase.LoadAssetAtPath<AnimationClip>(Root + "/Art/hero__walk.anim");
        if (sp.Count == 0 || idle == null || walk == null) { Logs.Add($"Error: SETUP sprites={sp.Count} idle={idle} walk={walk}"); Snapshot("setup-failed"); return; }

        var ctrl = AnimatorController.CreateAnimatorControllerAtPathWithClip(Root + "/hero.controller", idle);
        ctrl.layers[0].stateMachine.AddState("walk").motion = walk;

        var go = new GameObject("Hero");
        go.AddComponent<SpriteRenderer>().sprite = sp["hero__idle__1"];
        go.AddComponent<Animator>().runtimeAnimatorController = ctrl;
        var prefab = PrefabUtility.SaveAsPrefabAsset(go, Root + "/HeroPrefab.prefab");
        UnityEngine.Object.DestroyImmediate(go);

        var ui = new GameObject("HeroUI", typeof(RectTransform), typeof(CanvasRenderer), typeof(Image));
        ui.GetComponent<Image>().sprite = sp["hero__walk__2"];
        PrefabUtility.SaveAsPrefabAsset(ui, Root + "/HeroUI.prefab");
        UnityEngine.Object.DestroyImmediate(ui);

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        new GameObject("SR_idle0").AddComponent<SpriteRenderer>().sprite = sp["hero__idle__0"];
        new GameObject("SR_walk3").AddComponent<SpriteRenderer>().sprite = sp["hero__walk__3"]; // deleted in S1-d
        var canvas = new GameObject("Canvas", typeof(Canvas));
        var img = new GameObject("Img_idle3", typeof(RectTransform), typeof(CanvasRenderer), typeof(Image));
        img.transform.SetParent(canvas.transform, false);
        img.GetComponent<Image>().sprite = sp["hero__idle__3"];
        PrefabUtility.InstantiatePrefab(prefab);
        EditorSceneManager.SaveScene(scene, Root + "/S1Scene.unity");
        AssetDatabase.SaveAssets();
        Snapshot(Arg("-pxaLabel") ?? "v1");
    }

    public static void ApplyFixture()
    {
        Hook();
        CopyFixture(Arg("-pxaOnly"));
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        Snapshot(Arg("-pxaLabel"));
    }

    // j: png only -> snapshot, then manifest -> snapshot (one editor session, auto refresh in between)
    public static void StaleThenManifest()
    {
        Hook();
        CopyFixture("png");
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        Snapshot(Arg("-pxaLabel") + "-1-pngonly");
        Logs.Clear();
        CopyFixture("json");
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        Snapshot(Arg("-pxaLabel") + "-2-manifest");
    }

    public static void MoveAssets()
    {
        Hook();
        var png = PngPath; var json = Path.ChangeExtension(png, null) + ".pxa.json";
        var folder = Arg("-pxaMoveTo") ?? "Moved"; var name = Arg("-pxaMoveName") ?? "hero_moved";
        AssetDatabase.CreateFolder(Root, folder);
        var npng = $"{Root}/{folder}/{name}.png"; var njson = $"{Root}/{folder}/{name}.pxa.json";
        var e1 = AssetDatabase.MoveAsset(png, npng); var e2 = AssetDatabase.MoveAsset(json, njson);
        Logs.Add($"Info: MoveAsset png='{e1}' json='{e2}'");
        File.WriteAllText(StateFile, npng);
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        Snapshot(Arg("-pxaLabel"));
    }

    public static void ReimportAndSnapshot()
    {
        Hook();
        AssetDatabase.ImportAsset(PngPath, ImportAssetOptions.ForceUpdate | ImportAssetOptions.ForceSynchronousImport);
        Snapshot(Arg("-pxaLabel"));
    }

    public static void SnapshotOnly() { Hook(); Snapshot(Arg("-pxaLabel")); }

    // Fresh-.meta determinism: copy png+json to a new folder (new GUID, no meta) and compare localFileIDs.
    public static void FreshCopy()
    {
        Hook();
        var png = PngPath; var json = Path.ChangeExtension(png, null) + ".pxa.json";
        Directory.CreateDirectory(Root + "/Fresh");
        File.Copy(png, Root + "/Fresh/hero.png", true); File.Copy(json, Root + "/Fresh/hero.pxa.json", true);
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        var sb = new StringBuilder();
        var a = SpriteIds(png); var b = SpriteIds(Root + "/Fresh/hero.png");
        foreach (var kv in a) sb.AppendLine($"{kv.Key}\torig={kv.Value}\tfresh={(b.TryGetValue(kv.Key, out var v) ? v.ToString() : "-")}\t{(b.TryGetValue(kv.Key, out var v2) && v2 == kv.Value ? "SAME" : "DIFF")}");
        Write(Arg("-pxaLabel") + ".txt", sb.ToString() + "\n# logs\n" + string.Join("\n", Logs));
    }

    // --- snapshot ---
    static Dictionary<string, long> SpriteIds(string png)
    {
        var d = new Dictionary<string, long>();
        foreach (var s in AssetDatabase.LoadAllAssetsAtPath(png).OfType<Sprite>())
            if (AssetDatabase.TryGetGUIDAndLocalFileIdentifier(s, out string _, out long id)) d[s.name] = id;
        return d;
    }

    static void Write(string name, string text)
    {
        var dir = Arg("-pxaOut"); Directory.CreateDirectory(dir);
        File.WriteAllText(Path.Combine(dir, name), text);
    }

    static void Snapshot(string label)
    {
        var sb = new StringBuilder();
        var png = PngPath;
        var pngGuid = AssetDatabase.AssetPathToGUID(png);
        var ti = AssetImporter.GetAtPath(png) as TextureImporter;
        sb.AppendLine($"# {label}\npng={png} guid={pngGuid}");
        if (ti != null)
            sb.AppendLine($"importer: type={ti.textureType} mode={ti.spriteImportMode} ppu={ti.spritePixelsPerUnit} filter={ti.filterMode} comp={ti.textureCompression} mip={ti.mipmapEnabled} aIsT={ti.alphaIsTransparency} max={ti.maxTextureSize} npot={ti.npotScale} userData={ti.userData}");

        // sprites: name, localFileID, rect, pivot(px), and data-provider spriteID
        var byLocal = new Dictionary<long, string>();
        sb.AppendLine("## sprites (name | localFileID | rect | pivotPx | spriteID(dp) | internalID(meta))");
        var dpIds = new Dictionary<string, string>();
        var pairs = new List<string>();
        if (ti != null)
        {
            var f = new SpriteDataProviderFactories(); f.Init();
            var dp = f.GetSpriteEditorDataProviderFromObject(ti); dp.InitSpriteEditorDataProvider();
            foreach (var r in dp.GetSpriteRects()) dpIds[r.name] = r.spriteID.ToString();
            var nf = dp.GetDataProvider<ISpriteNameFileIdDataProvider>();
            if (nf != null) foreach (var p in nf.GetNameFileIdPairs()) pairs.Add(p.name);
        }
        var metaText = File.Exists(png + ".meta") ? File.ReadAllText(png + ".meta") : "";
        var metaInternal = new Dictionary<string, string>();
        foreach (Match m in Regex.Matches(metaText, @"- serializedVersion: \d+\s+name: (\S+)[\s\S]*?internalID: (-?\d+)"))
            metaInternal[m.Groups[1].Value] = m.Groups[2].Value;
        foreach (var s in AssetDatabase.LoadAllAssetsAtPath(png).OfType<Sprite>().OrderBy(s => s.name))
        {
            AssetDatabase.TryGetGUIDAndLocalFileIdentifier(s, out string g, out long id);
            byLocal[id] = s.name;
            sb.AppendLine($"{s.name} | {id} | {s.rect.x},{s.rect.y},{s.rect.width},{s.rect.height} | {s.pivot.x},{s.pivot.y} | {(dpIds.TryGetValue(s.name, out var sid) ? sid : "-")} | {(metaInternal.TryGetValue(s.name, out var mi) ? mi : "-")}");
        }
        sb.AppendLine($"nameFileIdTable names: {string.Join(",", pairs.OrderBy(x => x))}");

        // serialized YAML refs
        sb.AppendLine("## yaml refs (file | fileID | guid -> resolved)");
        var files = RefFiles.Concat(Directory.Exists(Root + "/Art") ? Directory.GetFiles(Root + "/Art", "*.anim") : new string[0])
                            .Concat(Directory.Exists(Root + "/Moved") ? Directory.GetFiles(Root + "/Moved", "*.anim") : new string[0])
                            .Concat(Directory.Exists(Root + "/Moved2") ? Directory.GetFiles(Root + "/Moved2", "*.anim") : new string[0]);
        foreach (var file in files.Select(x => x.Replace('\\', '/')))
        {
            if (!File.Exists(file)) { sb.AppendLine($"{file} | (absent)"); continue; }
            sb.AppendLine($"{file} guid={AssetDatabase.AssetPathToGUID(file)}");
            foreach (Match m in Regex.Matches(File.ReadAllText(file), @"\{fileID: (-?\d+), guid: ([0-9a-f]{32}), type: (\d)\}"))
            {
                var fid = long.Parse(m.Groups[1].Value); var g = m.Groups[2].Value;
                string res = g == pngGuid ? (byLocal.TryGetValue(fid, out var n) ? n : "MISSING-SPRITE")
                    : (AssetDatabase.GUIDToAssetPath(g) is var p && !string.IsNullOrEmpty(p) ? p : "MISSING-ASSET");
                if (g != pngGuid && res.StartsWith("Packages/")) continue; // shaders/materials noise
                sb.AppendLine($"  {fid} | {g} -> {res}");
            }
        }

        // loaded objects
        sb.AppendLine("## loaded");
        var hp = AssetDatabase.LoadAssetAtPath<GameObject>(Root + "/HeroPrefab.prefab");
        if (hp) { sb.AppendLine("HeroPrefab.SpriteRenderer: " + Ref(hp.GetComponent<SpriteRenderer>()));
                  var an = hp.GetComponent<Animator>();
                  sb.AppendLine("HeroPrefab.Animator: " + (an.runtimeAnimatorController ? an.runtimeAnimatorController.name + " clips=" + string.Join(",", an.runtimeAnimatorController.animationClips.Select(c => c ? c.name : "null")) : "null")); }
        var hu = AssetDatabase.LoadAssetAtPath<GameObject>(Root + "/HeroUI.prefab");
        if (hu) sb.AppendLine("HeroUI.Image: " + Ref(hu.GetComponent<Image>()));
        foreach (var clip in files.Where(x => x.EndsWith(".anim")).Select(AssetDatabase.LoadAssetAtPath<AnimationClip>).Where(c => c))
        {
            var b = AnimationUtility.GetObjectReferenceCurveBindings(clip);
            var keys = b.Length > 0 ? AnimationUtility.GetObjectReferenceCurve(clip, b[0]) : new ObjectReferenceKeyframe[0];
            sb.AppendLine($"clip {clip.name}: fps={clip.frameRate} loop={AnimationUtility.GetAnimationClipSettings(clip).loopTime} keys={string.Join(",", keys.Select(k => k.value ? k.value.name : "NULL"))}");
        }
        if (File.Exists(Root + "/S1Scene.unity"))
        {
            var sc = EditorSceneManager.OpenScene(Root + "/S1Scene.unity", OpenSceneMode.Single);
            foreach (var r in sc.GetRootGameObjects())
            {
                foreach (var c in r.GetComponentsInChildren<SpriteRenderer>(true)) sb.AppendLine($"scene {c.name}.SpriteRenderer: {Ref(c)}");
                foreach (var c in r.GetComponentsInChildren<Image>(true)) sb.AppendLine($"scene {c.name}.Image: {Ref(c)}");
            }
        }
        sb.AppendLine("## logs (non-Log + [PXA])");
        foreach (var l in Logs) sb.AppendLine(l);
        Write(label + ".txt", sb.ToString());
        File.WriteAllText(Path.Combine(Arg("-pxaOut"), label + ".png.meta.txt"), metaText);
    }

    // None vs Missing: Missing keeps a non-zero instance ID / fileID while value is null.
    static string Ref(Component c)
    {
        if (!c) return "component-null";
        var so = new SerializedObject(c); var p = so.FindProperty("m_Sprite");
        var v = p.objectReferenceValue;
        if (v) return v.name;
        return p.objectReferenceInstanceIDValue != 0 ? $"MISSING(instanceID={p.objectReferenceInstanceIDValue})" : "NONE";
    }
}
