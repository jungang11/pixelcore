using System.Collections.Generic;
using System.IO;
using NUnit.Framework;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>
    /// Scene import (M3, 07 §11). Fixture: Tests/Editor/Fixtures~/scene = a 24x12 synthetic scene (static layers back,
    /// mid_back / mid_front split around the mover cart, front; the mover cart moving 4 px per frame, its shadow
    /// cart_light, the fx spark shown every other frame; 4 frames at 2 fps, ppu 16) made with the pxa decomposition
    /// (skills/pxa/test/scene.test.mjs scene), plus yard_expected_&lt;f&gt;.png = the CLI's recomposition of each frame.
    /// </summary>
    public class PxaSceneImportTests
    {
        const string Root = "Assets/__PxaSceneTests__";
        const string Dir = Root + "/Scene";
        const string Manifest = Dir + "/yard.pxa.json";
        static readonly string[] Files =
            { "yard__back.png", "yard__cart.png", "yard__cart_light.png", "yard__front.png", "yard__mid_back.png", "yard__mid_front.png", "yard__spark.png" };
        readonly List<string> m_Warnings = new List<string>();

        [SetUp]
        public void SetUp()
        {
            PxaLog.ResetForTests();
            if (AssetDatabase.IsValidFolder(Root)) AssetDatabase.DeleteAsset(Root);
            AssetDatabase.CreateFolder("Assets", "__PxaSceneTests__");
            AssetDatabase.CreateFolder(Root, "Scene");
            foreach (var f in Files) File.Copy(PxaTestUtil.FixturePath("scene/" + f), Dir + "/" + f);
            File.Copy(PxaTestUtil.FixturePath("scene/yard.pxa.json"), Manifest);
            ImportAll();
            Settle();
            m_Warnings.Clear();
            Application.logMessageReceived += OnLog;
        }

        [TearDown]
        public void TearDown()
        {
            Application.logMessageReceived -= OnLog;
            AssetDatabase.DeleteAsset(Root);
            PxaLog.ResetForTests();
        }

        void OnLog(string message, string stack, LogType type)
        {
            if (type == LogType.Warning && message.StartsWith("[PXA]")) m_Warnings.Add(message);
        }

        static void ImportAll()
        {
            AssetDatabase.StartAssetEditing();
            try
            {
                foreach (var f in Files) if (File.Exists(Dir + "/" + f)) AssetDatabase.ImportAsset(Dir + "/" + f, ImportAssetOptions.ForceUpdate);
                AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            }
            finally { AssetDatabase.StopAssetEditing(); }
        }

        /// <summary>Runs the queued scene work now (normally on the next editor tick) until it settles.</summary>
        static PxaSceneImport.Report Settle()
        {
            PxaSceneImport.Report r = null;
            for (int i = 0; i < 4; i++)
            {
                r = PxaSceneImport.Sync(Manifest);
                if (r.State != "reimporting") break;
            }
            PxaSceneImport.Flush();
            return r;
        }

        static GameObject Prefab => AssetDatabase.LoadAssetAtPath<GameObject>(Dir + "/yard.prefab");
        static AnimationClip Clip => AssetDatabase.LoadAssetAtPath<AnimationClip>(Dir + "/yard__loop.anim");

        static Dictionary<string, object> Tree() => PxaTestUtil.LoadTree(Manifest);

        static Dictionary<string, object> Layer(Dictionary<string, object> tree, string id)
        {
            foreach (var o in (List<object>)tree["layers"]) { var l = (Dictionary<string, object>)o; if ((string)l["id"] == id) return l; }
            throw new KeyNotFoundException(id);
        }

        static void Write(Dictionary<string, object> tree)
        {
            tree.Remove("integrity");
            tree["integrity"] = PxaJson.Hash(tree);
            File.WriteAllText(Manifest, PxaJson.Compact(tree), new System.Text.UTF8Encoding(false));
        }

        static void ImportProbe()
        {
            AssetDatabase.StartAssetEditing();
            try
            {
                foreach (var file in Directory.GetFiles(PxaTestUtil.FixturePath("scene-normal")))
                {
                    string path = Dir + "/" + Path.GetFileName(file);
                    File.Copy(file, path);
                    AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate);
                }
            }
            finally { AssetDatabase.StopAssetEditing(); }
        }

        static Sprite Panel() => AssetDatabase.LoadAssetAtPath<GameObject>(Dir + "/probe.prefab")
            .transform.Find("panel/sprite").GetComponent<SpriteRenderer>().sprite;

        [Test]
        public void SceneNormals_ImportReimportChangeAndDisable()
        {
            const string man = Dir + "/probe.pxa.json", png = Dir + "/probe__panel.png", map = Dir + "/probe__panel__normal.png";
            ImportProbe();
            Texture2D Normal(Sprite sprite)
            {
                var textures = new SecondarySpriteTexture[sprite.GetSecondaryTextureCount()];
                sprite.GetSecondaryTextures(textures);
                return System.Array.Find(textures, t => t.name == "_NormalMap").texture;
            }
            Assert.AreEqual(map, AssetDatabase.GetAssetPath(Normal(Panel())));
            Assert.AreEqual(TextureImporterType.NormalMap, ((TextureImporter)AssetImporter.GetAtPath(map)).textureType);
            Assert.IsNull(Normal(PxaTestUtil.LoadSprites(Dir + "/yard__back.png")["yard__back"]));
            long id = FileId(Panel());
            AssetDatabase.ImportAsset(png, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(map, AssetDatabase.GetAssetPath(Normal(Panel())));
            var tree = PxaTestUtil.LoadTree(man);
            var panel = (Dictionary<string, object>)((List<object>)tree["textures"])[0];
            PxaTestUtil.RecolourPng(map, new RectInt(0, 0, 8, 24), new Color32(204, 128, 230, 255));
            AssetDatabase.ImportAsset(map, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("stale", PxaSceneImport.Sync(man).State);
            ((Dictionary<string, object>)panel["normal"])["sha256"] = PxaManifest.FileSha256(map);
            PxaTestUtil.WriteManifest(man, tree);
            AssetDatabase.ImportAsset(man, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", PxaSceneImport.Sync(man).State);
            Assert.AreEqual(map, AssetDatabase.GetAssetPath(Normal(Panel())));
            panel.Remove("normal");
            PxaTestUtil.WriteManifest(man, tree);
            AssetDatabase.ImportAsset(man, ImportAssetOptions.ForceUpdate);
            Assert.IsNull(Normal(Panel()));
            Assert.IsTrue(File.Exists(map));
            Assert.AreEqual(id, FileId(Panel()));
        }

#if PXA_URP
        [Test]
        public void SceneNormals_LightFromBothSides()
        {
            if (!PxaSceneImport.Renderer2DActive()) Assert.Ignore("URP 2D Renderer 필요");
            ImportProbe();
            var scene = UnityEditor.SceneManagement.EditorSceneManager.NewPreviewScene();
            var rt = RenderTexture.GetTemporary(256, 192, 24);
            var old = RenderTexture.active;
            var image = new Texture2D(256, 192, TextureFormat.RGBA32, false);
            GameObject Make(string name)
            {
                var go = new GameObject(name);
                UnityEngine.SceneManagement.SceneManager.MoveGameObjectToScene(go, scene);
                return go;
            }
            try
            {
                var sr = Make("panel").AddComponent<SpriteRenderer>();
                sr.sprite = Panel();
                sr.sharedMaterial = AssetDatabase.LoadAssetAtPath<Material>("Packages/com.unity.render-pipelines.universal/Runtime/Materials/Sprite-Lit-Default.mat");
                var camera = Make("view").AddComponent<Camera>();
                camera.scene = scene;
                camera.overrideSceneCullingMask = UnityEditor.SceneManagement.EditorSceneManager.GetSceneCullingMask(scene);
                camera.clearFlags = CameraClearFlags.SolidColor;
                camera.backgroundColor = Color.magenta;
                camera.transform.position = new Vector3(.5f, -.375f, -10);
                camera.orthographic = true;
                camera.orthographicSize = .375f;
                camera.targetTexture = rt;
                var light = Make("point").AddComponent<UnityEngine.Rendering.Universal.Light2D>();
                light.lightType = UnityEngine.Rendering.Universal.Light2D.LightType.Point;
                light.pointLightOuterRadius = 3;
                PxaForm.Use(light, .25f);
                foreach (int side in new[] { -1, 1 })
                {
                    light.transform.position = new Vector3(.5f + side, -.375f, 0);
                    light.SendMessage("LateUpdate"); // 편집 모드에서 렌더 전에 광원의 경계와 메시를 갱신한다.
                    camera.Render();
                    RenderTexture.active = rt;
                    image.ReadPixels(new Rect(0, 0, 256, 192), 0, 0);
                    image.Apply();
                    float a = image.GetPixel(96, 96).grayscale, b = image.GetPixel(160, 96).grayscale;
                    Assert.Greater((b - a) * side, .02f, $"조명 {side}, 왼쪽 {a}, 오른쪽 {b}");
                }
            }
            finally
            {
                RenderTexture.active = old;
                UnityEditor.SceneManagement.EditorSceneManager.ClosePreviewScene(scene);
                RenderTexture.ReleaseTemporary(rt);
                Object.DestroyImmediate(image);
            }
        }
#endif

        [Test]
        public void Textures_GetSpritesWithStableIds()
        {
            foreach (var f in Files)
            {
                var ti = (TextureImporter)AssetImporter.GetAtPath(Dir + "/" + f);
                Assert.AreEqual(SpriteImportMode.Multiple, ti.spriteImportMode, f);
                Assert.AreEqual(16f, ti.spritePixelsPerUnit, f);
                Assert.AreEqual(FilterMode.Point, ti.filterMode, f);
                StringAssert.StartsWith("pxa;v", ti.userData, f);
            }
            var sprites = PxaTestUtil.LoadSprites(Dir + "/yard__cart.png");
            Assert.IsTrue(sprites.ContainsKey("yard__cart__0"));
            var factory = new UnityEditor.U2D.Sprites.SpriteDataProviderFactories();
            factory.Init();
            var dp = factory.GetSpriteEditorDataProviderFromObject(AssetImporter.GetAtPath(Dir + "/yard__back.png"));
            dp.InitSpriteEditorDataProvider();
            var rects = dp.GetSpriteRects();
            Assert.AreEqual(1, rects.Length);
            Assert.AreEqual(PxaTestUtil.SpriteId("yard", "yard__back"), rects[0].spriteID.ToString());
        }

        [Test]
        public void Prefab_HasElementsInDrawOrder_WithParallaxAndClip()
        {
            var p = Prefab;
            Assert.IsNotNull(p, "yard.prefab was created");
            string[] order = { "back", "cart_light", "mid_back", "cart", "mid_front", "front", "spark" };
            Assert.AreEqual(order.Length, p.transform.childCount);
            for (int i = 0; i < order.Length; i++)
            {
                var el = p.transform.Find(order[i]);
                Assert.IsNotNull(el, order[i]);
                var sr = el.Find("sprite").GetComponent<SpriteRenderer>();
                Assert.AreEqual(i * 10, sr.sortingOrder, order[i]);
            }
            // back: the whole 24x12 scene, pivot top-left at the scene's top-left corner
            var back = p.transform.Find("back/sprite");
            Assert.AreEqual(new Vector3(-12 / 16f, 6 / 16f, 0), back.localPosition);
            Assert.AreEqual("yard__back", back.GetComponent<SpriteRenderer>().sprite.name);
            var par = p.GetComponent<PxaSceneParallax>();
            Assert.AreEqual(16f, par.PixelsPerUnit);
            Assert.AreEqual(order.Length, par.Layers.Count);
            Assert.AreEqual(new Vector2(0.5f, 0.5f), par.Layers[0].parallax);
            Assert.AreEqual(p.transform.Find("back"), par.Layers[0].target);
            var anim = p.GetComponent<Animator>();
            var ctrl = anim.runtimeAnimatorController as AnimatorController;
            Assert.IsNotNull(ctrl, "the Animator uses yard.controller");
            Assert.AreEqual(Clip, ctrl.layers[0].stateMachine.defaultState.motion);
            Assert.AreEqual(2f, Clip.length, 1e-5f, "4 frames at 2 fps");
            Assert.IsTrue(Clip.isLooping);
        }

        /// <summary>Composite of the prefab at frame f from the clip data: every renderer in sortingOrder, binary alpha.</summary>
        static Color32[] Composite(GameObject prefab, AnimationClip clip, int f, int w, int h, float ppu)
        {
            var outPx = new Color32[w * h];
            float t = f / clip.frameRate;
            var renderers = new List<SpriteRenderer>(prefab.GetComponentsInChildren<SpriteRenderer>(true));
            renderers.Sort((a, b) => a.sortingOrder.CompareTo(b.sortingOrder));
            var pngCache = new Dictionary<string, Texture2D>();
            try
            {
                foreach (var sr in renderers)
                {
                    bool on = true;
                    for (var tr = sr.transform; tr != null; tr = tr.parent) on &= tr.gameObject.activeSelf;   // prefab assets: no activeInHierarchy
                    if (!on) continue;
                    string path = AnimationUtility.CalculateTransformPath(sr.transform, prefab.transform);
                    var sprite = sr.sprite;
                    var pos = sr.transform.localPosition;
                    var keys = AnimationUtility.GetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve(path, typeof(SpriteRenderer), "m_Sprite"));
                    if (keys != null)
                        foreach (var k in keys) if (k.time <= t + 1e-4f) sprite = k.value as Sprite;
                    var cx = AnimationUtility.GetEditorCurve(clip, EditorCurveBinding.FloatCurve(path, typeof(Transform), "m_LocalPosition.x"));
                    var cy = AnimationUtility.GetEditorCurve(clip, EditorCurveBinding.FloatCurve(path, typeof(Transform), "m_LocalPosition.y"));
                    if (cx != null) pos.x = cx.Evaluate(t);
                    if (cy != null) pos.y = cy.Evaluate(t);
                    if (sprite == null) continue;
                    string png = AssetDatabase.GetAssetPath(sprite);
                    if (!pngCache.TryGetValue(png, out var tex)) pngCache[png] = tex = PxaTestUtil.ReadPng(png);
                    var r = sprite.rect;
                    int x0 = Mathf.RoundToInt(pos.x * ppu + w / 2f), y0 = Mathf.RoundToInt(h / 2f - pos.y * ppu);
                    for (int y = 0; y < (int)r.height; y++)
                    for (int x = 0; x < (int)r.width; x++)
                    {
                        var c = (Color32)tex.GetPixel((int)r.x + x, (int)(r.y + r.height) - 1 - y);
                        if (c.a == 0) continue;
                        int X = x0 + x, Y = y0 + y;
                        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
                        outPx[Y * w + X] = c;
                    }
                }
            }
            finally { foreach (var t2 in pngCache.Values) Object.DestroyImmediate(t2); }
            return outPx;
        }

        [Test]
        public void FirstBuild_LeavesTheOpenSceneAlone()
        {
            var scene = UnityEngine.SceneManagement.SceneManager.GetActiveScene();
            int roots = scene.rootCount;
            bool dirty = scene.isDirty;
            AssetDatabase.DeleteAsset(Dir + "/yard.prefab");
            var r = PxaSceneImport.Sync(Manifest);
            Assert.AreEqual("built", r.State);
            Assert.IsTrue(r.PrefabCreated);
            Assert.AreEqual(roots, scene.rootCount, "no object left in the open scene");
            Assert.AreEqual(dirty, scene.isDirty, "the open scene is not marked modified");
        }

        [Test]
        public void MalformedArrays_AreErrorsNotExceptions()
        {
            var tree = Tree();
            Layer(tree, "cart")["parallax"] = new List<object> { 1.0 };
            Write(tree);
            var m = PxaSceneManifest.Load(Manifest);
            Assert.IsFalse(m.Ok);
            StringAssert.Contains("parallax must have 2 numbers", string.Join("|", m.Errors));
            Assert.AreEqual("invalid", PxaSceneImport.Sync(Manifest).State);
        }

        [Test]
        public void Prefab_AndClip_ReproduceTheCliRecomposition()
        {
            for (int f = 0; f < 4; f++)
            {
                var got = Composite(Prefab, Clip, f, 24, 12, 16);
                var want = PxaTestUtil.ReadPng(PxaTestUtil.FixturePath($"scene/yard_expected_{f}.png"));
                try
                {
                    int differ = 0;
                    for (int y = 0; y < 12; y++)
                    for (int x = 0; x < 24; x++)
                    {
                        var a = got[y * 24 + x];
                        var b = (Color32)want.GetPixel(x, 11 - y);
                        if (a.r != b.r || a.g != b.g || a.b != b.b || a.a != b.a) differ++;
                    }
                    Assert.AreEqual(0, differ, $"frame {f}: px that differ from the CLI recomposition");
                }
                finally { Object.DestroyImmediate(want); }
            }
        }

        static long FileId(Object o)
        {
            Assert.IsTrue(AssetDatabase.TryGetGUIDAndLocalFileIdentifier(o, out string _, out long id));
            return id;
        }

        [Test]
        public void Regeneration_KeepsGuidsFileIdsAndUserAdditions()
        {
            string prefabGuid = AssetDatabase.AssetPathToGUID(Dir + "/yard.prefab");
            string clipGuid = AssetDatabase.AssetPathToGUID(Dir + "/yard__loop.anim");
            string ctrlGuid = AssetDatabase.AssetPathToGUID(Dir + "/yard.controller");
            long backId = FileId(Prefab.transform.Find("back").gameObject), cartSrId = FileId(Prefab.transform.Find("cart/sprite").GetComponent<SpriteRenderer>());
            // user edits: an object under an element, a component on the root, a sorting layer, a user curve
            var contents = PrefabUtility.LoadPrefabContents(Dir + "/yard.prefab");
            new GameObject("mine").transform.SetParent(contents.transform.Find("front"), false);
            contents.AddComponent<BoxCollider2D>();
            contents.GetComponent<PxaSceneParallax>().useStartAsOrigin = false;
            PrefabUtility.SaveAsPrefabAsset(contents, Dir + "/yard.prefab");
            PrefabUtility.UnloadPrefabContents(contents);
            var userCurve = EditorCurveBinding.FloatCurve("front/mine", typeof(Transform), "m_LocalPosition.z");
            AnimationUtility.SetEditorCurve(Clip, userCurve, AnimationCurve.Constant(0, 1, 3));
            AssetDatabase.SaveAssets();

            // a spec change: back scrolls slower, the cart's first run moves 1 px
            var tree = Tree();
            ((List<object>)Layer(tree, "back")["parallax"])[0] = 0.3;
            var run0 = (Dictionary<string, object>)((List<object>)Layer(tree, "cart")["frames"])[0];
            ((List<object>)run0["at"])[1] = 4.0;
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            var r = Settle();
            Assert.AreEqual("built", r.State);
            Assert.IsFalse(r.PrefabCreated);
            Assert.IsFalse(r.ClipCreated);

            Assert.AreEqual(prefabGuid, AssetDatabase.AssetPathToGUID(Dir + "/yard.prefab"));
            Assert.AreEqual(clipGuid, AssetDatabase.AssetPathToGUID(Dir + "/yard__loop.anim"));
            Assert.AreEqual(ctrlGuid, AssetDatabase.AssetPathToGUID(Dir + "/yard.controller"));
            Assert.AreEqual(backId, FileId(Prefab.transform.Find("back").gameObject), "element object fileID");
            Assert.AreEqual(cartSrId, FileId(Prefab.transform.Find("cart/sprite").GetComponent<SpriteRenderer>()), "renderer fileID");
            Assert.IsNotNull(Prefab.transform.Find("front/mine"), "user object kept");
            Assert.IsNotNull(Prefab.GetComponent<BoxCollider2D>(), "user component kept");
            var par = Prefab.GetComponent<PxaSceneParallax>();
            Assert.IsFalse(par.useStartAsOrigin, "user setting kept");
            Assert.AreEqual(0.3f, par.Layers[0].parallax.x, 1e-6f, "parallax table rewritten");
            Assert.IsNotNull(AnimationUtility.GetEditorCurve(Clip, userCurve), "user curve kept");
            var cy = AnimationUtility.GetEditorCurve(Clip, EditorCurveBinding.FloatCurve("cart/sprite", typeof(Transform), "m_LocalPosition.y"));
            Assert.AreEqual((6 - 4) / 16f, cy.Evaluate(0), 1e-6f, "PXA curve rewritten");
            Assert.AreEqual(Clip, (Prefab.GetComponent<Animator>().runtimeAnimatorController as AnimatorController).layers[0].stateMachine.defaultState.motion);
        }

        [Test]
        public void AddLinearElement_GetsTheAdditiveMaterial_AndBackWhenOver()
        {
            Assume.That(QualitySettings.activeColorSpace == ColorSpace.Linear, "add-linear is meant for Linear projects (Gamma warns)");
            var tree = Tree();
            Layer(tree, "spark")["blend"] = "add-linear";   // an fx that follows a light (D-30)
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", Settle().State);
            var sr = Prefab.transform.Find("spark/sprite").GetComponent<SpriteRenderer>();
            Assert.AreEqual("PxaSpriteAdd", sr.sharedMaterial.name);
            Assert.AreEqual("PXA/Sprite Glow", sr.sharedMaterial.shader.name);
            Assert.IsFalse(m_Warnings.Exists(w => w.Contains("spark")), string.Join("\n", m_Warnings));

            tree = Tree();
            Layer(tree, "spark")["blend"] = "over";
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", Settle().State);
            sr = Prefab.transform.Find("spark/sprite").GetComponent<SpriteRenderer>();
            Assert.AreNotEqual("PxaSpriteAdd", sr.sharedMaterial.name, "over again: the sprite material");
        }

        [Test]
        public void RemovedElement_IsDeactivatedNotDeleted()
        {
            long sparkId = FileId(Prefab.transform.Find("spark").gameObject);
            var tree = Tree();
            var layers = (List<object>)tree["layers"];
            layers.Remove(Layer(tree, "spark"));
            var tex = (List<object>)tree["textures"];
            tex.RemoveAll(o => (string)((Dictionary<string, object>)o)["file"] == "yard__spark.png");
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            var r = Settle();
            Assert.AreEqual("built", r.State);
            var spark = Prefab.transform.Find("spark");
            Assert.IsNotNull(spark);
            Assert.IsFalse(spark.gameObject.activeSelf);
            Assert.AreEqual(sparkId, FileId(spark.gameObject));
            Assert.IsTrue(m_Warnings.Exists(w => w.Contains("no longer in the manifest")), string.Join("\n", m_Warnings));
            Assert.IsNull(AnimationUtility.GetObjectReferenceCurve(Clip, EditorCurveBinding.PPtrCurve("spark/sprite", typeof(SpriteRenderer), "m_Sprite")), "its PXA curve is removed");
        }

        [Test]
        public void InvalidManifest_KeepsThePrefab()
        {
            var before = File.ReadAllText(Dir + "/yard.prefab");
            var tree = Tree();
            var run0 = (Dictionary<string, object>)((List<object>)Layer(tree, "cart")["frames"])[0];
            run0["dur"] = 2.0;   // durations no longer add up to the loop
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("invalid", Settle().State);
            Assert.AreEqual(before, File.ReadAllText(Dir + "/yard.prefab"));
            Assert.IsTrue(m_Warnings.Exists(w => w.Contains("add up to")), string.Join("\n", m_Warnings));
        }

        [Test]
        public void EditedPng_IsNotApplied()
        {
            string png = Dir + "/yard__front.png";
            PxaTestUtil.RecolourPng(png, new RectInt(0, 0, 2, 2), new Color32(1, 2, 3, 255));
            AssetDatabase.ImportAsset(png, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("stale", Settle().State);
            Assert.IsTrue(m_Warnings.Exists(w => w.Contains("does not match its sha256")), string.Join("\n", m_Warnings));
        }

        [Test]
        public void StaticBackground_HasNoClipNorAnimator()
        {
            // the yard without its mover, shadow and fx, as `pxa build` writes a scene without a loop (M3 part 2)
            AssetDatabase.DeleteAsset(Dir + "/yard.prefab");
            AssetDatabase.DeleteAsset(Dir + "/yard__loop.anim");
            AssetDatabase.DeleteAsset(Dir + "/yard.controller");
            var tree = Tree();
            ((List<object>)tree["layers"]).RemoveAll(o => ((Dictionary<string, object>)o).ContainsKey("cells"));
            tree["loop"] = new Dictionary<string, object> { { "fps", 1.0 }, { "frames", 1.0 }, { "seconds", 0.0 } };
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            var r = Settle();
            Assert.AreEqual("built", r.State, string.Join("\n", m_Warnings));
            Assert.IsNull(r.Clip);
            Assert.IsNull(r.Controller);
            var p = Prefab;
            Assert.IsNotNull(p);
            Assert.IsNull(p.GetComponent<Animator>(), "a static background needs no Animator");
            Assert.IsNotNull(p.GetComponent<PxaSceneParallax>(), "it still scrolls by layer");
            Assert.AreEqual(4, p.transform.childCount);   // back, mid_back, mid_front, front
            Assert.IsNull(Clip, "no loop clip is written");
        }

        [Test]
        public void AnimatedScene_BecomingStatic_LosesItsAnimator()
        {
            Assert.IsNotNull(Prefab.GetComponent<Animator>(), "the animated yard has an Animator");
            var tree = Tree();
            ((List<object>)tree["layers"]).RemoveAll(o => ((Dictionary<string, object>)o).ContainsKey("cells"));
            tree["loop"] = new Dictionary<string, object> { { "fps", 1.0 }, { "frames", 1.0 }, { "seconds", 0.0 } };
            Write(tree);
            AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual("built", Settle().State, string.Join("\n", m_Warnings));
            Assert.IsNull(Prefab.GetComponent<Animator>(), "the PXA Animator is removed");
            Assert.IsNotNull(Prefab.GetComponent<PxaSceneParallax>());
            Assert.IsNotNull(Clip, "the old clip is left in place (not deleted)");
            Assert.IsTrue(m_Warnings.Exists(w => w.Contains("no animated element")), string.Join("\n", m_Warnings));
        }

        [Test]
        public void Parallax_OffsetFollowsTheCamera()
        {
            var go = new GameObject("p");
            try
            {
                var p = go.AddComponent<PxaSceneParallax>();
                p.Configure(16, new List<PxaSceneParallax.Layer>());
                p.origin = Vector2.zero;
                Assert.AreEqual(new Vector2(7.5f, 0), p.OffsetFor(new Vector2(0.25f, 1), new Vector2(10, 4)));
                Assert.AreEqual(Vector2.zero, p.OffsetFor(Vector2.one, new Vector2(10, 4)));
                Assert.AreEqual(new Vector2(-1, -0.375f), p.OffsetFor(new Vector2(1.1f, 1.1f), new Vector2(10, 4)), "in front of the world: against the camera, snapped to 1/16");
            }
            finally { Object.DestroyImmediate(go); }
        }

        [Test]
        public void Parallax_ShiftRest_MovesOneLayerOnly()
        {
            var go = new GameObject("p");
            try
            {
                var p = go.AddComponent<PxaSceneParallax>();
                p.Configure(16, new List<PxaSceneParallax.Layer>
                {
                    new PxaSceneParallax.Layer { id = "a", parallax = new Vector2(1.1f, 1.1f), rest = new Vector2(1, 2) },
                    new PxaSceneParallax.Layer { id = "b", parallax = Vector2.one },
                });
                p.ShiftRest(0, new Vector2(-0.5f, 0));
                p.ShiftRest(5, Vector2.one);    // out of range: ignored
                p.ShiftRest(-1, Vector2.one);
                Assert.AreEqual(new Vector2(0.5f, 2), p.Layers[0].rest);
                Assert.AreEqual(Vector2.zero, p.Layers[1].rest);
                // the limit anchor: shifting by minus the offset at a camera limit puts the layer as baked there
                p.origin = Vector2.zero;
                var limit = new Vector2(-5, 0);
                var baked = p.Layers[0].rest;
                p.ShiftRest(0, -p.OffsetFor(p.Layers[0].parallax, limit));
                Assert.AreEqual(baked, p.Layers[0].rest + p.OffsetFor(p.Layers[0].parallax, limit));
            }
            finally { Object.DestroyImmediate(go); }
        }
    }
}
