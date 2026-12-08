using System.Collections.Generic;
using System.IO;
using NUnit.Framework;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>
    /// PXA &gt; Create Showcase Scene: builds into a scene under Assets/__PxaTests__ opened additively (the open scenes
    /// are not touched) with the fixture imported next to it. The folder is deleted after each test.
    /// </summary>
    public class PxaShowcaseTests
    {
        const string Root = "Assets/__PxaTests__";
        const string Gen = Root + "/Showcase";
        string m_Png;
        string m_SavedBinding;
        Scene m_Scene;

        [SetUp]
        public void SetUp()
        {
            PxaLog.ResetForTests();
            m_SavedBinding = PxaSettings.instance.clipBindingPath;
            PxaSettings.instance.clipBindingPath = "";
            if (AssetDatabase.IsValidFolder(Root)) AssetDatabase.DeleteAsset(Root);
            AssetDatabase.CreateFolder("Assets", "__PxaTests__");
            AssetDatabase.CreateFolder(Root, "Sheet");
            m_Png = Root + "/Sheet/hero.png";
            var manifest = Root + "/Sheet/hero.pxa.json";
            File.Copy(PxaTestUtil.FixturePath("hero.png"), m_Png);
            File.Copy(PxaTestUtil.FixturePath("hero.pxa.json"), manifest);
            AssetDatabase.StartAssetEditing();
            try
            {
                AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
                AssetDatabase.ImportAsset(manifest, ImportAssetOptions.ForceUpdate);
            }
            finally { AssetDatabase.StopAssetEditing(); }
            // The test runner's scene is untitled, so NewScene(Additive) is refused: save an empty copy and open that.
            AssetDatabase.CreateFolder(Root, "Showcase");
            Assert.IsTrue(EditorSceneManager.SaveScene(SceneManager.GetActiveScene(), ScenePath, true));
            m_Scene = EditorSceneManager.OpenScene(ScenePath, OpenSceneMode.Additive);
            foreach (var go in m_Scene.GetRootGameObjects()) Object.DestroyImmediate(go);   // whatever the runner had
        }

        const string ScenePath = Gen + "/Showcase.unity";

        [TearDown]
        public void TearDown()
        {
            if (m_Scene.IsValid()) EditorSceneManager.CloseScene(m_Scene, true);
            PxaSettings.instance.clipBindingPath = m_SavedBinding;
            AssetDatabase.DeleteAsset(Root);
            PxaLog.ResetForTests();
        }

        List<string> Sheets => new List<string> { m_Png };

        static int ObjectCount(Scene s)
        {
            int n = 0;
            foreach (var go in s.GetRootGameObjects()) n += go.GetComponentsInChildren<Transform>(true).Length;
            return n;
        }

        static string[] ControllerFiles()
        {
            var dir = Gen + "/" + PxaShowcase.ControllersFolder;
            return Directory.Exists(dir) ? Directory.GetFiles(dir, "*.controller") : new string[0];
        }

        static readonly Dictionary<string, Dictionary<string, RectInt>> s_Opaque = new Dictionary<string, Dictionary<string, RectInt>>();

        /// <summary>World box of the drawn px of a sprite placed at <paramref name="pos"/> (the layout packs drawn px).</summary>
        static Bounds DrawnBounds(Sprite sp, Vector3 pos)
        {
            string png = AssetDatabase.GetAssetPath(sp);
            if (!s_Opaque.TryGetValue(png, out var boxes))
                s_Opaque[png] = boxes = PxaShowcase.OpaqueBoxes(png, PxaManifest.Load(PxaManifest.ManifestPathFor(png)));
            var o = boxes[sp.name];
            float ppu = sp.pixelsPerUnit, h = sp.rect.height;
            var min = new Vector3((o.x - sp.pivot.x) / ppu, (h - o.yMax - sp.pivot.y) / ppu, 0);
            var size = new Vector3(o.width / ppu, o.height / ppu, 0);
            return new Bounds(pos + min + size / 2, size);
        }

        static Bounds CellBox(Animator a)
        {
            var clip = ((AnimatorController)a.runtimeAnimatorController).layers[0].stateMachine.defaultState.motion as AnimationClip;
            var sr = a.GetComponentInChildren<SpriteRenderer>();
            Bounds? b = null;
            foreach (var k in AnimationUtility.GetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve("", typeof(SpriteRenderer), "m_Sprite")))
            {
                var w = DrawnBounds((Sprite)k.value, sr.transform.position);
                if (b == null) b = w;
                else { var v = b.Value; v.Encapsulate(w); b = v; }
            }
            return b.Value;
        }

        static bool Overlap(Bounds a, Bounds b, float eps = 1e-4f) =>
            a.min.x < b.max.x - eps && b.min.x < a.max.x - eps && a.min.y < b.max.y - eps && b.min.y < a.max.y - eps;

        [Test]
        public void Build_FixtureGrid_OneRowPerSheetOneCellPerClipInBothBlocks()
        {
            var r = PxaShowcase.Build(m_Scene, Sheets, Gen);
            var m = PxaManifest.Load(PxaManifest.ManifestPathFor(m_Png));
            var clips = PxaClipBuilder.FindClips(m_Png, "hero");

            Assert.AreEqual(1, r.Sheets);
            Assert.AreEqual(m.Animations.Length, r.Clips);
            Assert.AreEqual(2 * m.Animations.Length, r.Cells, "grey block + dark block");
            Assert.AreEqual(m.Animations.Length, r.Controllers.Count);
            Assert.AreEqual(m.Animations.Length, ControllerFiles().Length);
            Assert.AreEqual(32f, r.ReferencePpu);

            var boxes = new List<(string what, Bounds b)>();
            foreach (var blockName in new[] { PxaShowcase.GreyBlockName, PxaShowcase.DarkBlockName })
            {
                var row = r.Root.transform.Find(blockName + "/hero");
                Assert.IsNotNull(row, blockName);
                var animators = row.GetComponentsInChildren<Animator>(true);
                Assert.AreEqual(m.Animations.Length, animators.Length, blockName);
                for (int i = 0; i < animators.Length; i++)
                {
                    var a = m.Animations[i];
                    var anim = animators[i];
                    var ctrl = (AnimatorController)anim.runtimeAnimatorController;
                    Assert.IsNotNull(ctrl, a.Clip);
                    var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(clips[a.Clip]);
                    Assert.AreSame(clip, ctrl.layers[0].stateMachine.defaultState.motion, a.Clip);
                    var st = ctrl.layers[0].stateMachine.defaultState;
                    Assert.AreEqual(a.Loop ? 0 : 1, st.transitions.Length, a.Clip + ": non-looping clips restart");
                    var sr = anim.GetComponent<SpriteRenderer>();
                    Assert.IsNotNull(sr.sprite, a.Clip);
                    Assert.AreEqual(a.Frames[0].Sprite, sr.sprite.name);

                    var label = anim.transform.Find("Label").GetComponent<TextMesh>();
                    string expect = a.Name + (a.View != null ? " / " + a.View : "");   // the sheet title names the asset
                    Assert.AreEqual(expect, label.text);
                    var lb = label.GetComponent<MeshRenderer>().bounds;
                    Assert.Greater(lb.size.x, 0, "label mesh has a size");
                    boxes.Add((blockName + " " + a.Clip, CellBox(anim)));
                    boxes.Add((blockName + " label " + a.Clip, lb));
                }
                var title = row.Find("Title").GetComponent<TextMesh>();
                StringAssert.StartsWith("hero", title.text);
                boxes.Add((blockName + " title", title.GetComponent<MeshRenderer>().bounds));
            }
            for (int i = 0; i < boxes.Count; i++)
                for (int j = i + 1; j < boxes.Count; j++)
                    Assert.IsFalse(Overlap(boxes[i].b, boxes[j].b), $"{boxes[i].what} overlaps {boxes[j].what}");

            var backdrop = r.Root.transform.Find(PxaShowcase.DarkBlockName + "/Backdrop").GetComponent<SpriteRenderer>();
            foreach (var anim in r.Root.transform.Find(PxaShowcase.DarkBlockName).GetComponentsInChildren<Animator>())
            {
                var c = CellBox(anim);
                Assert.IsTrue(backdrop.bounds.Contains(c.min) && backdrop.bounds.Contains(c.max), anim.name + " is on the dark backdrop");
            }

            Assert.IsNotNull(r.Camera);
            Assert.IsTrue(r.Camera.orthographic);
            Assert.AreEqual(PxaShowcase.GreyBackground, r.Camera.backgroundColor);
            Assert.AreEqual(PxaShowcase.PixelPerfectType() != null, r.PixelPerfect);
            if (r.PixelPerfect) Assert.IsNotNull(r.Camera.GetComponent(PxaShowcase.PixelPerfectType()));
        }

        /// <summary>World rect the camera shows in a view of that size (pixel perfect: its integer zoom).</summary>
        static Rect Visible(Camera cam, Vector2 view, float ppu, out int zoom)
        {
            float halfH;
            zoom = 0;
            var ppc = PxaShowcase.PixelPerfect(cam);
            if (ppc != null && ppc.enabled)
            {
                int rx = PxaShowcase.GetProp(ppc, "refResolutionX", 0), ry = PxaShowcase.GetProp(ppc, "refResolutionY", 0);
                zoom = Mathf.Max(1, Mathf.FloorToInt(Mathf.Min(view.x / rx, view.y / ry)));
                halfH = view.y / (2f * zoom * ppu);
            }
            else halfH = cam.orthographicSize;
            float halfW = halfH * view.x / view.y;
            var p = cam.transform.position;
            return new Rect(p.x - halfW, p.y - halfH, 2 * halfW, 2 * halfH);
        }

        [Test]
        public void Build_LeavesTheDarkBlockOut_WhenOnlyTheGreyGridFitsAt1x()
        {
            var sheets = new List<string> { m_Png };
            // the grey grid alone, planned for a very wide view: one line of cells; a view exactly that size at 1x
            // has no room for a second (dark) copy below or beside it
            var grey = PxaShowcase.Build(m_Scene, sheets, Gen, false, new Vector2(1e6f, 1e4f));
            var px = grey.Layout.Size * grey.ReferencePpu * 1.04f + Vector2.one * 3;
            var view = new Vector2(Mathf.Ceil(px.x), Mathf.Ceil(px.y));
            var r = PxaShowcase.Build(m_Scene, sheets, Gen, true, view);
            Assert.IsTrue(r.DarkOmitted, $"{r.Layout} in {view}");
            Assert.GreaterOrEqual(r.Layout.Zoom, 1, r.Layout.ToString());
            Assert.IsNull(r.Root.transform.Find(PxaShowcase.DarkBlockName), "no dark block");
            Assert.IsNotNull(r.Root.transform.Find(PxaShowcase.GreyBlockName));
            // with room for both, the dark block stays
            var both = PxaShowcase.Build(m_Scene, sheets, Gen, true, view * 3);
            Assert.IsFalse(both.DarkOmitted);
            Assert.IsNotNull(both.Root.transform.Find(PxaShowcase.DarkBlockName));
        }

        [TestCase(1920, 1080, 1)]
        [TestCase(1920, 1200, 1)]
        [TestCase(1080, 1920, 1)]
        [TestCase(1920, 1080, 8)]
        [TestCase(1280, 720, 8)]
        public void Build_EverythingIsInsideTheView_NoOverlap(int w, int h, int copies)
        {
            var sheets = new List<string>();
            for (int i = 0; i < copies; i++) sheets.Add(m_Png);   // the same sheet n times = n rows
            var view = new Vector2(w, h);
            var r = PxaShowcase.Build(m_Scene, sheets, Gen, true, view);
            Assert.AreEqual(copies, r.Sheets);
            Assert.AreEqual(view, r.View);
            TestContext.Out.WriteLine($"{copies} sheet(s) at {w}x{h}: {r.Layout}");
            var vis = Visible(r.Camera, view, r.ReferencePpu, out int zoom);
            if (r.PixelPerfect)
            {
                Assert.AreEqual(r.Layout.Zoom >= 1, PxaShowcase.PixelPerfect(r.Camera).enabled, r.Layout.ToString());
                if (r.Layout.Zoom >= 1) Assert.AreEqual(r.Layout.Zoom, zoom, "the pixel perfect camera picks the planned zoom");
            }
            if (copies == 1) Assert.GreaterOrEqual(r.Layout.Zoom, 1, "one sheet fits at an integer zoom: " + r.Layout);

            var boxes = new List<(string what, Bounds b)>();
            foreach (var rend in r.Root.GetComponentsInChildren<Renderer>())
            {
                // cells: every frame's drawn px (the transparent margins of a cell may leave the view)
                var b = rend is SpriteRenderer && rend.name != "Backdrop" ? CellBox(rend.GetComponentInParent<Animator>()) : rend.bounds;
                Assert.IsTrue(vis.Contains(b.min) && vis.Contains(b.max),
                    $"{rend.name} {b} is outside the view {vis} ({r.Layout}, {w}x{h})");
                if (rend.name != "Backdrop" && !(rend is SpriteRenderer)) boxes.Add((rend.transform.parent.name + "/" + rend.name, b));
            }
            foreach (var anim in r.Root.GetComponentsInChildren<Animator>()) boxes.Add((anim.transform.parent.name + "/" + anim.name, CellBox(anim)));
            for (int i = 0; i < boxes.Count; i++)
                for (int j = i + 1; j < boxes.Count; j++)
                    Assert.IsFalse(Overlap(boxes[i].b, boxes[j].b), $"{boxes[i].what} overlaps {boxes[j].what} ({r.Layout})");
        }

        [Test]
        public void Rebuild_IsIdempotent_SameObjectsAndControllerGuids()
        {
            var first = PxaShowcase.Build(m_Scene, Sheets, Gen);
            int objects = ObjectCount(m_Scene);
            var guids = new List<string>();
            var bytes = new Dictionary<string, byte[]>();
            foreach (var p in first.Controllers)
            {
                guids.Add(AssetDatabase.AssetPathToGUID(p));
                bytes[p] = File.ReadAllBytes(p);
            }
            string backdropGuid = AssetDatabase.AssetPathToGUID(Gen + "/" + PxaShowcase.BackdropFile);
            Assert.IsNotEmpty(backdropGuid);

            var second = PxaShowcase.Build(m_Scene, Sheets, Gen);
            Assert.AreEqual(objects, ObjectCount(m_Scene));
            Assert.AreEqual(1, m_Scene.GetRootGameObjects().Length, "the old root was replaced");
            Assert.AreEqual(first.Controllers.Count, ControllerFiles().Length, "no duplicate controllers");
            var guids2 = new List<string>();
            foreach (var p in second.Controllers) guids2.Add(AssetDatabase.AssetPathToGUID(p));
            CollectionAssert.AreEqual(guids, guids2);
            foreach (var kv in bytes) CollectionAssert.AreEqual(kv.Value, File.ReadAllBytes(kv.Key), kv.Key + " was not rewritten");
            Assert.AreEqual(backdropGuid, AssetDatabase.AssetPathToGUID(Gen + "/" + PxaShowcase.BackdropFile));
        }

        [Test]
        public void Build_ZeroSheets_EmptyGridWithCamera()
        {
            var r = PxaShowcase.Build(m_Scene, new List<string>(), Gen);
            Assert.AreEqual(0, r.Sheets);
            Assert.AreEqual(0, r.Cells);
            Assert.IsNotNull(r.Camera);
            Assert.AreEqual(0, r.Root.GetComponentsInChildren<Animator>(true).Length);
            Assert.AreEqual(0, ControllerFiles().Length);
            LogAssert.NoUnexpectedReceived();
        }

        [Test]
        public void CreateOrRebuild_LoadedScene_SavesInPlaceAndKeepsSceneGuid()
        {
            string path = ScenePath;
            Assert.IsTrue(EditorSceneManager.SaveScene(m_Scene, path));
            string guid = AssetDatabase.AssetPathToGUID(path);
            Assert.IsTrue(PxaShowcase.CreateOrRebuild(path, Sheets));
            Assert.IsTrue(PxaShowcase.CreateOrRebuild(path, Sheets));
            Assert.AreEqual(guid, AssetDatabase.AssetPathToGUID(path));
            Assert.IsFalse(m_Scene.isDirty, "saved");
            Assert.AreEqual(1, m_Scene.GetRootGameObjects().Length);
            Assert.AreSame(m_Scene.GetRootGameObjects()[0].transform.Find(PxaShowcase.CameraName).GetComponent<Camera>(),
                PxaShowcase.FindShowcaseCamera());
        }
    }
}
