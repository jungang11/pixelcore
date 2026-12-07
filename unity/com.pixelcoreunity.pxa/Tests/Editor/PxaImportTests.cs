using System.Collections.Generic;
using System.IO;
using NUnit.Framework;
using UnityEditor;
using UnityEditor.U2D.Sprites;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>
    /// Imports the CLI fixture into a temporary folder (Assets/__PxaTests__, deleted after each test) and checks the
    /// U1/U3–U6/U9/U10 rows of 07 §5 plus the S1 must-fixes (move + manifest change, clip lookup by label, stale guard).
    /// </summary>
    public class PxaImportTests
    {
        const string Root = "Assets/__PxaTests__";
        string m_Dir, m_Png, m_Manifest;
        readonly List<string> m_Warnings = new List<string>();
        string m_SavedBinding;
        float m_SavedPpu;

        [SetUp]
        public void SetUp()
        {
            PxaLog.ResetForTests();
            m_SavedBinding = PxaSettings.instance.clipBindingPath;
            m_SavedPpu = PxaSettings.instance.defaultPixelsPerUnit;
            PxaSettings.instance.clipBindingPath = "";
            if (AssetDatabase.IsValidFolder(Root)) AssetDatabase.DeleteAsset(Root);
            AssetDatabase.CreateFolder("Assets", "__PxaTests__");
            AssetDatabase.CreateFolder(Root, "Sheet");
            m_Dir = Root + "/Sheet";
            m_Png = m_Dir + "/hero.png";
            m_Manifest = m_Dir + "/hero.pxa.json";
            File.Copy(PxaTestUtil.FixturePath("hero.png"), m_Png);
            File.Copy(PxaTestUtil.FixturePath("hero.pxa.json"), m_Manifest);
            ImportTogether(m_Png, m_Manifest);
            m_Warnings.Clear();
            Application.logMessageReceived += OnLog;
        }

        [TearDown]
        public void TearDown()
        {
            Application.logMessageReceived -= OnLog;
            PxaSettings.instance.clipBindingPath = m_SavedBinding;
            if (PxaSettings.instance.defaultPixelsPerUnit != m_SavedPpu)
            {
                PxaSettings.instance.defaultPixelsPerUnit = m_SavedPpu;
                PxaSettings.RegisterPpuDependency();
            }
            AssetDatabase.DeleteAsset(Root);
            PxaLog.ResetForTests();
        }

        void OnLog(string message, string stack, LogType type)
        {
            if (type == LogType.Warning && message.StartsWith("[PXA]")) m_Warnings.Add(message);
        }

        static void ImportTogether(params string[] paths)
        {
            AssetDatabase.StartAssetEditing();
            try { foreach (var p in paths) AssetDatabase.ImportAsset(p, ImportAssetOptions.ForceUpdate); }
            finally { AssetDatabase.StopAssetEditing(); }
        }

        TextureImporter Importer => (TextureImporter)AssetImporter.GetAtPath(m_Png);
        PxaManifest Manifest => PxaManifest.Load(m_Manifest);

        Dictionary<string, string> ClipGuids()
        {
            var d = new Dictionary<string, string>();
            foreach (var kv in PxaClipBuilder.FindClips(m_Png, "hero"))
                d[kv.Key] = AssetDatabase.AssetPathToGUID(kv.Value);
            return d;
        }

        AnimationClip Clip(string clip) =>
            AssetDatabase.LoadAssetAtPath<AnimationClip>(PxaClipBuilder.FindClips(m_Png, "hero")[clip]);

        static ObjectReferenceKeyframe[] SpriteKeys(AnimationClip c, string path = "") =>
            AnimationUtility.GetObjectReferenceCurve(c, EditorCurveBinding.PPtrCurve(path, typeof(SpriteRenderer), "m_Sprite"));

        static Dictionary<string, GUID> NameFileIdTable(string png)
        {
            var factory = new SpriteDataProviderFactories();
            factory.Init();
            var dp = factory.GetSpriteEditorDataProviderFromObject(AssetImporter.GetAtPath(png));
            dp.InitSpriteEditorDataProvider();
            var d = new Dictionary<string, GUID>();
            foreach (var p in dp.GetDataProvider<ISpriteNameFileIdDataProvider>().GetNameFileIdPairs()) d[p.name] = p.GetFileGUID();
            return d;
        }

        void AssertNoWarnings() => Assert.IsEmpty(m_Warnings, string.Join("\n", m_Warnings));

        // ---- U1 / U3 / U4 ----------------------------------------------------------------------------------------

        [Test]
        public void Import_AppliesTextureSettings()
        {
            var ti = Importer;
            Assert.AreEqual(TextureImporterType.Sprite, ti.textureType);
            Assert.AreEqual(SpriteImportMode.Multiple, ti.spriteImportMode);
            Assert.AreEqual(32f, ti.spritePixelsPerUnit);
            Assert.AreEqual(FilterMode.Point, ti.filterMode);
            Assert.AreEqual(TextureImporterCompression.Uncompressed, ti.textureCompression);
            Assert.IsFalse(ti.mipmapEnabled);
            Assert.AreEqual(TextureWrapMode.Clamp, ti.wrapMode);
            Assert.IsTrue(ti.alphaIsTransparency);
            Assert.AreEqual(512, ti.maxTextureSize, "457x491 needs 512, not the 2048 default or a smaller size");
            var ts = new TextureImporterSettings();
            ti.ReadTextureSettings(ts);
            Assert.AreEqual(SpriteMeshType.FullRect, ts.spriteMeshType);
            Assert.IsTrue(PxaTextureImport.IsApplied(ti, Manifest));
            var tex = AssetDatabase.LoadAssetAtPath<Texture2D>(m_Png);
            Assert.AreEqual(457, tex.width);
            Assert.AreEqual(491, tex.height);
        }

        [Test]
        public void Import_SlicesSpritesWithConvertedRectsAndPivots()
        {
            var m = Manifest;
            var sprites = PxaTestUtil.LoadSprites(m_Png);
            Assert.AreEqual(m.Sprites.Length, sprites.Count);
            foreach (var s in m.Sprites)
            {
                Assert.IsTrue(sprites.TryGetValue(s.Name, out var sp), s.Name);
                Assert.AreEqual(new Rect(s.X, m.Texture.Height - s.Y - s.H, s.W, s.H), sp.rect, s.Name);
                Assert.AreEqual((float)s.PivotX, sp.pivot.x, 1e-4f, s.Name);
                Assert.AreEqual((float)(s.H - s.PivotY), sp.pivot.y, 1e-4f, s.Name);
                Assert.AreEqual(32f, sp.pixelsPerUnit);
            }
        }

        [Test]
        public void Import_FileIdIsHashOfManifestId()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            foreach (var s in Manifest.Sprites)
                Assert.AreEqual((long)new GUID(s.Id).GetHashCode(), ids[s.Name], s.Name);
        }

        // ---- U5: absolute pivot check --------------------------------------------------------------------------

        [Test]
        public void Pivot_FootRowBottomEdgeEqualsTransformY()
        {
            var sprites = PxaTestUtil.LoadSprites(m_Png);
            var pixels = PxaTestUtil.ReadPng(m_Png);
            var go = new GameObject("pxa-test-pivot");
            try
            {
                go.transform.position = new Vector3(3.25f, -1.5f, 0);
                var sr = go.AddComponent<SpriteRenderer>();
                int checkedFrames = 0;
                foreach (var name in new[] { "hero__idle__side__", "hero__idle__front__", "hero__idle__back__" })
                for (int i = 0; i < 4; i++)
                {
                    var sp = sprites[name + i];
                    sr.sprite = sp;
                    var r = sp.rect;
                    int lowest = -1;   // lowest opaque row, counted from the rect bottom
                    for (int y = 0; y < (int)r.height && lowest < 0; y++)
                    for (int x = 0; x < (int)r.width; x++)
                        if (pixels.GetPixel((int)r.x + x, (int)r.y + y).a > 0) { lowest = y; break; }
                    Assert.GreaterOrEqual(lowest, 0, sp.name + " is empty");
                    float footEdge = sr.bounds.min.y + lowest / sp.pixelsPerUnit;
                    Assert.AreEqual(go.transform.position.y, footEdge, 1e-4f, sp.name);
                    checkedFrames++;
                }
                Assert.AreEqual(12, checkedFrames);
            }
            finally
            {
                Object.DestroyImmediate(go);
                Object.DestroyImmediate(pixels);
            }
        }

        // ---- U6: clips -------------------------------------------------------------------------------------------

        [Test]
        public void Clips_OnePerAnimation_WithDurFpsLoopAndLabels()
        {
            var m = Manifest;
            var sprites = PxaTestUtil.LoadSprites(m_Png);
            var clips = PxaClipBuilder.FindClips(m_Png, "hero");
            Assert.AreEqual(m.Animations.Length, clips.Count);
            bool sawHold = false;
            foreach (var a in m.Animations)
            {
                Assert.AreEqual($"{m_Dir}/hero__{a.Clip}.anim", clips[a.Clip]);
                var c = AssetDatabase.LoadAssetAtPath<AnimationClip>(clips[a.Clip]);
                Assert.AreEqual(a.Fps, c.frameRate, a.Clip);
                Assert.AreEqual(a.Loop, AnimationUtility.GetAnimationClipSettings(c).loopTime, a.Clip);
                Assert.AreEqual(a.TotalDur / a.Fps, c.length, 1e-4f, a.Clip);
                var keys = SpriteKeys(c);
                int lastDur = a.Frames[a.Frames.Length - 1].Dur;
                Assert.AreEqual(a.Frames.Length + (lastDur > 1 ? 1 : 0), keys.Length, a.Clip);
                int t = 0;
                for (int i = 0; i < a.Frames.Length; i++)
                {
                    Assert.AreEqual(t / a.Fps, keys[i].time, 1e-4f, a.Clip);
                    Assert.AreSame(sprites[a.Frames[i].Sprite], keys[i].value, a.Clip);
                    if (a.Frames[i].Dur > 1) sawHold = true;
                    t += a.Frames[i].Dur;
                }
                if (lastDur > 1)
                {
                    Assert.AreSame(keys[a.Frames.Length - 1].value, keys[a.Frames.Length].value, "closing key holds the last frame");
                    Assert.AreEqual((t - 1) / a.Fps, keys[a.Frames.Length].time, 1e-4f, a.Clip);
                }
                CollectionAssert.Contains(AssetDatabase.GetLabels(c), PxaClipBuilder.ClipLabel(a.Clip));
            }
            Assert.IsTrue(sawHold, "fixture should contain a dur > 1 frame");
        }

        [Test]
        public void Clips_ReimportWithoutChange_DoesNotRewriteAnimFiles()
        {
            var path = Clip("walk__side") != null ? $"{m_Dir}/hero__walk__side.anim" : null;
            var before = File.ReadAllText(path);
            var stamp = File.GetLastWriteTimeUtc(path);
            AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(before, File.ReadAllText(path));
            Assert.AreEqual(stamp, File.GetLastWriteTimeUtc(path));
            AssertNoWarnings();
        }

        [Test]
        public void Clips_BindingPathSetting()
        {
            PxaSettings.instance.clipBindingPath = "Body";
            AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
            var c = Clip("idle__side");
            Assert.IsNull(SpriteKeys(c, ""), "old binding removed");
            Assert.AreEqual(4, SpriteKeys(c, "Body").Length);
        }

        // ---- U9 / U10: regeneration keeps references -------------------------------------------------------------

        [Test]
        public void Regenerate_PixelChange_KeepsFileIdsAndClips()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var clips = ClipGuids();
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            PxaTestUtil.RecolourPng(m_Png, new RectInt(0, 0, 120, 120), new Color32(200, 30, 30, 255));
            PxaTestUtil.SetPngSha(tree, m_Png);
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            ImportTogether(m_Png, m_Manifest);

            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest));
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            CollectionAssert.AreEquivalent(clips, ClipGuids());
            AssertNoWarnings();
        }

        [Test]
        public void Regenerate_AddedFrame_KeepsExistingIdsAndUpdatesClipInPlace()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var clips = ClipGuids();
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            var src = PxaTestUtil.Sprites(tree).Find(s => (string)s["name"] == "hero__idle__side__3");
            const string added = "hero__idle__side__4";
            ((List<object>)tree["sprites"]).Add(new Dictionary<string, object>
            {
                ["id"] = PxaTestUtil.SpriteId("hero", added), ["name"] = added,
                ["pivot"] = src["pivot"], ["rect"] = src["rect"],
            });
            ((List<object>)PxaTestUtil.Anim(tree, "idle__side")["frames"]).Add(new Dictionary<string, object> { ["dur"] = 1.0, ["sprite"] = added });
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);

            var now = PxaTestUtil.FileIds(m_Png);
            foreach (var kv in ids) Assert.AreEqual(kv.Value, now[kv.Key], kv.Key);
            Assert.AreEqual((long)new GUID(PxaTestUtil.SpriteId("hero", added)).GetHashCode(), now[added]);
            CollectionAssert.AreEquivalent(clips, ClipGuids());
            Assert.AreEqual(5, SpriteKeys(Clip("idle__side")).Length);
            Assert.AreEqual(5f / 6f, Clip("idle__side").length, 1e-4f);
            AssertNoWarnings();
        }

        [Test]
        public void Regenerate_RemovedFrame_OnlyThatSpriteGoes_AndComesBackWithSameFileId()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var clips = ClipGuids();
            var original = File.ReadAllText(m_Manifest);
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            const string removed = "hero__idle__side__3";
            ((List<object>)tree["sprites"]).RemoveAll(o => (string)((Dictionary<string, object>)o)["name"] == removed);
            ((List<object>)PxaTestUtil.Anim(tree, "idle__side")["frames"]).RemoveAt(3);
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);

            var now = PxaTestUtil.FileIds(m_Png);
            Assert.IsFalse(now.ContainsKey(removed));
            Assert.AreEqual(ids.Count - 1, now.Count);
            foreach (var kv in now) Assert.AreEqual(ids[kv.Key], kv.Value, kv.Key);
            Assert.AreEqual(3, SpriteKeys(Clip("idle__side")).Length);
            CollectionAssert.AreEquivalent(clips, ClipGuids());
            Assert.IsTrue(NameFileIdTable(m_Png).ContainsKey(removed), "deleted name stays in the provider's name table");
            StringAssert.Contains($"{removed}: {ids[removed]}", File.ReadAllText(m_Png + ".meta"), ".meta nameFileIdTable keeps name → fileID");
            Assert.IsFalse(PxaTestUtil.LoadSprites(m_Png).ContainsKey(removed));

            File.WriteAllText(m_Manifest, original);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(ids[removed], PxaTestUtil.FileIds(m_Png)[removed]);
            AssertNoWarnings();
        }

        [Test]
        public void ManifestOnlyChange_ReimportsPng()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            foreach (var s in PxaTestUtil.Sprites(tree)) s["pivot"] = new List<object> { 20.0, 40.0 };
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);   // only the JSON changed

            var sp = PxaTestUtil.LoadSprites(m_Png)["hero__walk__side__2"];
            Assert.AreEqual(20f, sp.pivot.x, 1e-4f);
            Assert.AreEqual(8f, sp.pivot.y, 1e-4f);
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            AssertNoWarnings();
        }

        // ---- S1 must-fix: move/rename, then manifest change -------------------------------------------------------

        [TestCase("hero")]
        [TestCase("hero_renamed")]
        public void MovedSheet_ManifestChange_ReimportsAndUpdatesClipsInPlace(string newName)
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var clips = ClipGuids();
            var clipPath = $"{m_Dir}/hero__idle__side.anim";
            AssetDatabase.CreateFolder(Root, "Moved");
            string png = $"{Root}/Moved/{newName}.png", manifest = $"{Root}/Moved/{newName}.pxa.json";
            Assert.IsEmpty(AssetDatabase.MoveAsset(m_Png, png));
            Assert.IsEmpty(AssetDatabase.MoveAsset(m_Manifest, manifest));
            m_Png = png;
            m_Manifest = manifest;

            var tree = PxaTestUtil.LoadTree(m_Manifest);
            PxaTestUtil.Anim(tree, "idle__side")["fps"] = 8.0;
            PxaTestUtil.Sprites(tree)[0]["pivot"] = new List<object> { 24.0, 45.0 };
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);

            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest), "PNG reimported after move + manifest change");
            Assert.AreEqual(3f, PxaTestUtil.LoadSprites(m_Png)[(string)PxaTestUtil.Sprites(tree)[0]["name"]].pivot.y, 1e-4f);
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            CollectionAssert.AreEquivalent(clips, ClipGuids(), "same .anim assets, none duplicated");
            Assert.AreEqual(8f, AssetDatabase.LoadAssetAtPath<AnimationClip>(clipPath).frameRate, "clip updated where it was");
            Assert.IsEmpty(AssetDatabase.FindAssets("t:AnimationClip", new[] { Root + "/Moved" }));
            AssertNoWarnings();
        }

        // ---- stale guard and user-fixable problems --------------------------------------------------------------

        [Test]
        public void StaleGuard_PngBeforeManifest_KeepsRectsSilently_ThenApplies()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var userData = Importer.userData;
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            foreach (var s in PxaTestUtil.Sprites(tree)) s["pivot"] = new List<object> { 20.0, 40.0 };

            // CLI step 1: PNG written, manifest not yet.
            PxaTestUtil.RecolourPng(m_Png, new RectInt(0, 0, 60, 60), new Color32(10, 200, 10, 255));
            AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(userData, Importer.userData);
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            Assert.AreEqual(2f, PxaTestUtil.LoadSprites(m_Png)["hero__walk__side__2"].pivot.y, 1e-4f, "previous rects kept");
            AssertNoWarnings();

            // CLI step 2: manifest written.
            PxaTestUtil.SetPngSha(tree, m_Png);
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest));
            Assert.AreEqual(8f, PxaTestUtil.LoadSprites(m_Png)["hero__walk__side__2"].pivot.y, 1e-4f);
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            AssertNoWarnings();
        }

        [Test]
        public void StaleGuard_ManifestWithForeignPng_WarnsAndKeepsSprites()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            PxaTestUtil.RecolourPng(m_Png, new RectInt(0, 0, 60, 60), new Color32(10, 10, 200, 255));
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            PxaTestUtil.Anim(tree, "walk__side")["fps"] = 10.0;
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            ImportTogether(m_Png, m_Manifest);

            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            Assert.AreEqual(12f, Clip("walk__side").frameRate, "clips untouched");
            Assert.AreEqual(1, m_Warnings.Count, string.Join("\n", m_Warnings));
            StringAssert.Contains("does not match texture.sha256", m_Warnings[0]);
        }

        [Test]
        public void HandEditedManifest_IsImportedWithOneWarning()
        {
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            PxaTestUtil.Anim(tree, "walk__side")["fps"] = 10.0;
            PxaTestUtil.WriteManifest(m_Manifest, tree, keepIntegrity: true);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);   // the JSON only

            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest));
            Assert.AreEqual(10f, Clip("walk__side").frameRate, "clip rebuilt from the hand-edited manifest");
            Assert.AreEqual(1, m_Warnings.Count, string.Join("\n", m_Warnings));
            StringAssert.Contains("edited by hand", m_Warnings[0]);
        }

        [Test]
        public void InvalidManifest_KeepsPreviousSpritesWithWarning()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            File.WriteAllText(m_Manifest, "{ \"format\": \"pxa-sheet\", \"schema\": 1, ");
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
            Assert.AreEqual(1, m_Warnings.Count, string.Join("\n", m_Warnings));
            StringAssert.Contains("not valid JSON", m_Warnings[0]);
        }

        [Test]
        public void PngWithoutManifest_IsNotTouched()
        {
            var png = Root + "/plain.png";
            File.Copy(PxaTestUtil.FixturePath("hero.png"), png);
            AssetDatabase.ImportAsset(png, ImportAssetOptions.ForceUpdate);
            var ti = (TextureImporter)AssetImporter.GetAtPath(png);
            Assert.IsNull(PxaTextureImport.AppliedKey(ti));
            Assert.IsFalse(PxaTestUtil.LoadSprites(png).ContainsKey("hero__idle__side__0"), "not sliced");
        }

        // ---- review regressions (07 §10.5) ------------------------------------------------------------------------

        [Test]
        public void Clips_DuplicatedClip_OriginalUpdates_CopyUntouched()
        {
            string orig = $"{m_Dir}/hero__walk__side.anim", copy = $"{m_Dir}/hero__walk__side 1.anim";
            string origGuid = AssetDatabase.AssetPathToGUID(orig);
            Assert.IsTrue(AssetDatabase.CopyAsset(orig, copy));   // what Edit > Duplicate does
            // Worst case of a duplicate: the copy carries the labels and importer userData of its source.
            var copyObj = AssetDatabase.LoadMainAssetAtPath(copy);
            TestContext.WriteLine("labels copied by CopyAsset: " + string.Join(",", AssetDatabase.GetLabels(copyObj)) +
                                  " | userData: " + AssetImporter.GetAtPath(copy).userData);
            AssetDatabase.SetLabels(copyObj, AssetDatabase.GetLabels(AssetDatabase.LoadMainAssetAtPath(orig)));
            var copyImp = AssetImporter.GetAtPath(copy);
            copyImp.userData = AssetImporter.GetAtPath(orig).userData;
            copyImp.SaveAndReimport();
            CollectionAssert.Contains(AssetDatabase.GetLabels(AssetDatabase.LoadMainAssetAtPath(copy)), PxaClipBuilder.ClipLabel("walk__side"));
            StringAssert.Contains(origGuid, AssetImporter.GetAtPath(copy).userData, "precondition: the copy records the source GUID");
            var copyText = File.ReadAllText(copy);

            var tree = PxaTestUtil.LoadTree(m_Manifest);
            PxaTestUtil.Anim(tree, "walk__side")["fps"] = 10.0;
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);

            Assert.AreEqual(10f, AssetDatabase.LoadAssetAtPath<AnimationClip>(orig).frameRate, "original updated");
            Assert.AreEqual(copyText, File.ReadAllText(copy), "copy untouched");
            Assert.AreEqual(origGuid, ClipGuids()["walk__side"]);
            Assert.AreEqual(1, m_Warnings.Count, string.Join("\n", m_Warnings));
            StringAssert.Contains(copy, m_Warnings[0]);
            StringAssert.DoesNotContain(orig + ",", m_Warnings[0]);
            StringAssert.DoesNotContain("delete", m_Warnings[0].ToLowerInvariant());
        }

        [Test]
        public void Clips_UserCurveOnOtherPathSurvives_NoOpReimportKeepsBytes()
        {
            string path = $"{m_Dir}/hero__idle__side.anim";
            var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
            var userSprite = PxaTestUtil.LoadSprites(m_Png)["hero__walk__side__0"];
            AnimationUtility.SetObjectReferenceCurve(clip, EditorCurveBinding.PPtrCurve("Child", typeof(SpriteRenderer), "m_Sprite"),
                new[] { new ObjectReferenceKeyframe { time = 0, value = userSprite } });
            EditorUtility.SetDirty(clip);
            AssetDatabase.SaveAssetIfDirty(clip);

            var tree = PxaTestUtil.LoadTree(m_Manifest);
            PxaTestUtil.Anim(tree, "idle__side")["fps"] = 8.0;
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
            Assert.AreEqual(8f, clip.frameRate);
            Assert.IsNotNull(SpriteKeys(clip, "Child"), "user curve kept on rebuild");

            var bytes = File.ReadAllBytes(path);
            AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
            CollectionAssert.AreEqual(bytes, File.ReadAllBytes(path), "no-op reimport does not rewrite the .anim");

            PxaSettings.instance.clipBindingPath = "Body";
            AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
            clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
            Assert.IsNull(SpriteKeys(clip, ""), "the path PXA wrote before is removed");
            Assert.IsNotNull(SpriteKeys(clip, "Body"));
            Assert.IsNotNull(SpriteKeys(clip, "Child"), "user curve kept when the binding path changes");
            AssertNoWarnings();
        }

        [Test]
        public void DeletedAndReaddedSheet_UpdatesTheSameClips()
        {
            var clips = ClipGuids();
            Assert.IsTrue(AssetDatabase.DeleteAsset(m_Png));
            Assert.IsTrue(AssetDatabase.DeleteAsset(m_Manifest));
            File.Copy(PxaTestUtil.FixturePath("hero.png"), m_Png);
            var tree = PxaTestUtil.LoadTree(PxaTestUtil.FixturePath("hero.pxa.json"));
            PxaTestUtil.Anim(tree, "idle__side")["fps"] = 8.0;
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            ImportTogether(m_Png, m_Manifest);

            CollectionAssert.AreEquivalent(clips, ClipGuids(), "same .anim assets adopted");
            Assert.AreEqual(8f, Clip("idle__side").frameRate);
            Assert.IsEmpty(Directory.GetFiles(m_Dir, "* 1.anim"));
            CollectionAssert.Contains(AssetDatabase.GetLabels(Clip("idle__side")), PxaClipBuilder.TextureLabel(AssetDatabase.AssetPathToGUID(m_Png)));
            AssertNoWarnings();
        }

        void ChangePivots(float y)
        {
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            foreach (var s in PxaTestUtil.Sprites(tree)) s["pivot"] = new List<object> { 24.0, (double)y };
            PxaTestUtil.WriteManifest(m_Manifest, tree);
        }

        [Test]
        public void ManifestOnlyChange_DependencyAlone_ImportsPngOnce()
        {
            PxaPostprocessor.TestDisableFallback = true;
            int before = PxaPostprocessor.TestPreprocessCount;
            ChangePivots(40);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(before + 1, PxaPostprocessor.TestPreprocessCount, "DependsOnSourceAsset reimported the PNG once");
            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest));
            Assert.AreEqual(8f, PxaTestUtil.LoadSprites(m_Png)["hero__walk__side__2"].pivot.y, 1e-4f);
        }

        [Test]
        public void ManifestOnlyChange_WithFallback_StillOneImport()
        {
            int before = PxaPostprocessor.TestPreprocessCount;
            ChangePivots(40);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(before + 1, PxaPostprocessor.TestPreprocessCount, "no second, forced import");
            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest));
            AssertNoWarnings();
        }

        [Test]
        public void LoopGuard_ForcedReimportThatDoesNotApply_WarnsOnceAndStops()
        {
            PxaPostprocessor.TestSkipApply = true;
            int before = PxaPostprocessor.TestPreprocessCount;
            ChangePivots(40);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            int n = PxaPostprocessor.TestPreprocessCount - before;
            Assert.That(n, Is.InRange(1, 2), "dependency import + at most one forced import");
            Assert.IsFalse(PxaTextureImport.IsApplied(Importer, Manifest));
            Assert.AreEqual(1, m_Warnings.Count, string.Join("\n", m_Warnings));
            StringAssert.Contains("not retrying", m_Warnings[0]);

            before = PxaPostprocessor.TestPreprocessCount;
            AssetDatabase.ImportAsset(m_Png, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(before + 1, PxaPostprocessor.TestPreprocessCount, "no further forced import");
            Assert.AreEqual(1, m_Warnings.Count);
        }

        [Test]
        public void SliceOnImport_IsTurnedOffOnApply()
        {
            var ids = PxaTestUtil.FileIds(m_Png);
            var ti = Importer;
            var so = new SerializedObject(ti);
            var entries = so.FindProperty("m_SpriteSheet.m_SpriteCustomMetadata.m_Entries");
            Assert.IsNotNull(entries, "importer layout");
            entries.arraySize++;
            var e = entries.GetArrayElementAtIndex(entries.arraySize - 1);
            e.FindPropertyRelative("m_Key").stringValue = PxaTextureImport.SliceOnImportKey;
            e.FindPropertyRelative("m_Value").stringValue = "True";
            so.ApplyModifiedPropertiesWithoutUndo();
            ti.SaveAndReimport();

            var after = new SerializedObject(Importer).FindProperty("m_SpriteSheet.m_SpriteCustomMetadata.m_Entries");
            for (int i = 0; i < after.arraySize; i++)
                Assert.AreNotEqual(PxaTextureImport.SliceOnImportKey, after.GetArrayElementAtIndex(i).FindPropertyRelative("m_Key").stringValue);
            CollectionAssert.AreEquivalent(ids, PxaTestUtil.FileIds(m_Png));
        }

        [Test]
        public void Ppu_WithoutManifestPpu_FollowsSettingThroughCustomDependency()
        {
            var tree = PxaTestUtil.LoadTree(m_Manifest);
            ((Dictionary<string, object>)tree["texture"]).Remove("ppu");
            PxaTestUtil.WriteManifest(m_Manifest, tree);
            AssetDatabase.ImportAsset(m_Manifest, ImportAssetOptions.ForceUpdate);
            Assert.AreEqual(PxaSettings.instance.defaultPixelsPerUnit, Importer.spritePixelsPerUnit);
            Assert.AreEqual(1, m_Warnings.Count, string.Join("\n", m_Warnings));
            StringAssert.Contains("no texture.ppu", m_Warnings[0]);

            PxaSettings.instance.defaultPixelsPerUnit = 16;
            PxaSettings.RegisterPpuDependency();
            AssetDatabase.Refresh();
            Assert.AreEqual(16f, Importer.spritePixelsPerUnit);
        }

        [Test]
        public void ImportVersion_OutdatedSheetsAreReimported()
        {
            string key = Manifest.ContentKey;
            Assert.IsFalse(PxaTextureImport.IsOutdated(PxaTextureImport.UserDataFor(key)));
            Assert.IsTrue(PxaTextureImport.IsOutdated("pxa;v0;" + key));
            Assert.IsFalse(PxaTextureImport.IsOutdated(""));
            Assert.IsFalse(PxaTextureImport.IsOutdated("someone else's data"));

            var ti = Importer;
            ti.userData = "pxa;v0;" + key;
            AssetDatabase.WriteImportSettingsIfDirty(m_Png);
            var done = PxaStartup.ReimportOutdated();
            CollectionAssert.Contains(done, m_Png);
            Assert.IsTrue(PxaTextureImport.IsApplied(Importer, Manifest));
        }
    }
}
