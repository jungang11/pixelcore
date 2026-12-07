// S2 spike (editor): import settings for the decomposed layers, build Assets/__PxaS2__/S2.unity, capture frames.
// Everything stays under Assets/__PxaS2__; captures go to Assets/__PxaS2__/Captures~ (not imported).
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using PxaS2;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using Debug = UnityEngine.Debug;

public static class S2Builder
{
    const string Root = "Assets/__PxaS2__", SceneDir = Root + "/SceneOver", ScenePath = Root + "/S2.unity";

    [MenuItem("PXA S2/1 Configure Import")]
    public static void ConfigureImport()
    {
        foreach (var guid in AssetDatabase.FindAssets("t:Texture2D", new[] { SceneDir }))
        {
            var p = AssetDatabase.GUIDToAssetPath(guid);
            var ti = (TextureImporter)AssetImporter.GetAtPath(p);
            ti.textureType = TextureImporterType.Sprite;
            ti.spriteImportMode = SpriteImportMode.Single;
            ti.spritePixelsPerUnit = 1;
            var s = new TextureImporterSettings(); ti.ReadTextureSettings(s);
            s.spriteAlignment = (int)SpriteAlignment.TopLeft; s.spriteMeshType = SpriteMeshType.FullRect; s.spriteGenerateFallbackPhysicsShape = false;
            ti.SetTextureSettings(s);
            ti.filterMode = FilterMode.Point;
            ti.textureCompression = TextureImporterCompression.Uncompressed;
            ti.mipmapEnabled = false;
            ti.sRGBTexture = true;
            ti.alphaIsTransparency = false;
            ti.wrapMode = TextureWrapMode.Clamp;
            ti.npotScale = TextureImporterNPOTScale.None;
            ti.maxTextureSize = 8192;
            ti.SaveAndReimport();
        }
        Debug.Log("S2: import configured");
    }

    static Material Mat(string name, BlendMode src, BlendMode dst)
    {
        var path = $"{Root}/Materials/{name}.mat";
        Directory.CreateDirectory(Root + "/Materials");
        var m = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (!m) { m = new Material(Shader.Find("PxaS2/SpriteBlend")); AssetDatabase.CreateAsset(m, path); }
        m.SetFloat("_Src", (float)src); m.SetFloat("_Dst", (float)dst);
        EditorUtility.SetDirty(m);
        return m;
    }

    [MenuItem("PXA S2/2 Build Scene")]
    public static void BuildScene()
    {
        var alpha = Mat("S2_Alpha", BlendMode.SrcAlpha, BlendMode.OneMinusSrcAlpha);
        var add = Mat("S2_Add", BlendMode.One, BlendMode.One);
        var mul = Mat("S2_Multiply", BlendMode.DstColor, BlendMode.Zero);
        AssetDatabase.SaveAssets();
        var json = AssetDatabase.LoadAssetAtPath<TextAsset>(SceneDir + "/s2_unity.json");
        var man = JsonUtility.FromJson<S2Manifest>(json.text);
        int W = man.size[0], H = man.size[1];

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
        var cam = camGo.AddComponent<Camera>();
        cam.orthographic = true; cam.orthographicSize = H / 2f; cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = Color.black;
        cam.allowHDR = false; cam.allowMSAA = false; cam.nearClipPlane = 0.1f; cam.farClipPlane = 100;
        camGo.transform.position = new Vector3(W / 2f, -H / 2f, -10);
        var ppc = camGo.AddComponent<PixelPerfectCamera>();
        ppc.assetsPPU = 1; ppc.refResolutionX = W; ppc.refResolutionY = H;

        var root = new GameObject("S2");
        var player = root.AddComponent<S2Player>();
        player.manifest = json; player.cam = cam;
        var sheets = new List<Texture2D>();
        int order = 0;
        foreach (var L in man.layers)   // already far -> near
        {
            var go = new GameObject(L.id); go.transform.SetParent(root.transform, false);
            go.transform.localPosition = new Vector3(L.rect[0], -L.rect[1], 0);
            var r = go.AddComponent<SpriteRenderer>();
            r.sortingOrder = order++;
            r.sharedMaterial = L.blend == "add" ? add : L.blend == "multiply" ? mul : alpha;
            var path = $"{SceneDir}/{L.file}";
            if (L.type == "static") r.sprite = AssetDatabase.LoadAssetAtPath<Sprite>(path);
            else sheets.Add(AssetDatabase.LoadAssetAtPath<Texture2D>(path));
        }
        player.sheets = sheets.Distinct().ToArray();
        EditorSceneManager.SaveScene(scene, ScenePath);
        player.Build();
        Debug.Log($"S2: scene built, {man.layers.Length} layers");
    }

    // frames to compare (30 fps); variants: native 640x360 sRGB target, 1920x1080 sRGB target (what the Game view shows
    // at 1080p), 1920x1080 non-sRGB target with sRGB-value blending (PXA_S2_GAMMA)
    static readonly int[] Frames = { 0, 37, 60, 90, 121, 150, 179 };

    [MenuItem("PXA S2/3 Capture")]
    public static void Capture()
    {
        var player = Object.FindFirstObjectByType<S2Player>();
        var cam = player.cam;
        var outDir = Path.GetFullPath(Root + "/Captures~");
        Directory.CreateDirectory(outDir);
        var log = new List<string>();
        foreach (var (name, w, h, gamma) in new[] { ("native", 640, 360, false), ("hd", 1920, 1080, false), ("hdgamma", 1920, 1080, true) })
        {
            if (gamma) Shader.EnableKeyword("PXA_S2_GAMMA"); else Shader.DisableKeyword("PXA_S2_GAMMA");
            var rt = new RenderTexture(w, h, 24, RenderTextureFormat.ARGB32, gamma ? RenderTextureReadWrite.Linear : RenderTextureReadWrite.sRGB);
            rt.filterMode = FilterMode.Point; rt.Create();
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, false, gamma);
            var prev = cam.targetTexture; cam.targetTexture = rt;
            var sw = new Stopwatch(); double renderMs = 0;
            foreach (var f in Frames)
            {
                player.Apply(f / 30f);
                sw.Restart(); cam.Render(); renderMs += sw.Elapsed.TotalMilliseconds;
                RenderTexture.active = rt; tex.ReadPixels(new Rect(0, 0, w, h), 0, 0); tex.Apply(); RenderTexture.active = null;
                File.WriteAllBytes(Path.Combine(outDir, $"{name}_{f:000}.png"), tex.EncodeToPNG());
            }
            cam.targetTexture = prev; rt.Release(); Object.DestroyImmediate(rt); Object.DestroyImmediate(tex);
            log.Add($"{name} {w}x{h} sRGBtarget={!gamma} renderMs/frame={renderMs / Frames.Length:0.00} ortho={cam.orthographicSize}");
        }
        Shader.DisableKeyword("PXA_S2_GAMMA");
        log.Add($"colorSpace={PlayerSettings.colorSpace} pipeline={GraphicsSettings.currentRenderPipeline?.name}");
        File.WriteAllLines(Path.Combine(outDir, "capture.txt"), log);
        Debug.Log("S2: captured\n" + string.Join("\n", log));
    }
}
