using System.Collections.Generic;
using System.IO;
using NUnit.Framework;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>
    /// A prop sheet in a scene's light with a contact shadow sprite (05 §14.4, E-79): fixture Fixtures~/barrel.{png,pxa.json}
    /// = `pxa build barrel` of examples/scenes (texture.alpha "soft", one animation `idle`, sprite `barrel__shadow` without
    /// a clip, semi-transparent shadow px). Regenerate: copy examples/scenes to a temp folder, `pxa init`, `pxa build barrel`
    /// (GPU), copy build/out/barrel/barrel.{png,pxa.json} here.
    /// </summary>
    public class PxaPropShadowTests
    {
        const string Root = "Assets/__PxaShadowTests__";
        const string Png = Root + "/barrel.png", Manifest = Root + "/barrel.pxa.json";
        readonly List<string> m_Warnings = new List<string>();

        [SetUp]
        public void SetUp()
        {
            PxaLog.ResetForTests();
            if (AssetDatabase.IsValidFolder(Root)) AssetDatabase.DeleteAsset(Root);
            AssetDatabase.CreateFolder("Assets", "__PxaShadowTests__");
            File.Copy(PxaTestUtil.FixturePath("barrel.png"), Png);
            File.Copy(PxaTestUtil.FixturePath("barrel.pxa.json"), Manifest);
            AssetDatabase.StartAssetEditing();
            try { AssetDatabase.ImportAsset(Png, ImportAssetOptions.ForceUpdate); AssetDatabase.ImportAsset(Manifest, ImportAssetOptions.ForceUpdate); }
            finally { AssetDatabase.StopAssetEditing(); }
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
            if ((type == LogType.Warning || type == LogType.Error) && message.StartsWith("[PXA]")) m_Warnings.Add(message);
        }

        [Test]
        public void ShadowSprite_IsSlicedWithStableIdAndThePropPivot_NoClip()
        {
            var m = PxaManifest.Load(Manifest);
            Assert.IsTrue(m.Ok, string.Join("\n", m.Errors));
            var ti = (TextureImporter)AssetImporter.GetAtPath(Png);
            Assert.IsTrue(PxaTextureImport.IsApplied(ti, m));
            var sprites = PxaTestUtil.LoadSprites(Png);
            CollectionAssert.AreEquivalent(new[] { "barrel__idle__0", "barrel__shadow" }, sprites.Keys);
            var ids = PxaTestUtil.FileIds(Png);
            foreach (var s in m.Sprites) Assert.AreEqual((long)new GUID(s.Id).GetHashCode(), ids[s.Name], s.Name);
            // the same cell and pivot: a child object with the shadow lines up under the prop without an offset
            Assert.AreEqual(sprites["barrel__idle__0"].rect.size, sprites["barrel__shadow"].rect.size);
            Assert.AreEqual(sprites["barrel__idle__0"].pivot, sprites["barrel__shadow"].pivot);
            // one clip for the one animation; the shadow sprite is not animated
            var clips = PxaClipBuilder.FindClips(Png, "barrel");
            CollectionAssert.AreEquivalent(new[] { "idle" }, clips.Keys);
            var keys = AnimationUtility.GetObjectReferenceCurve(AssetDatabase.LoadAssetAtPath<AnimationClip>(clips["idle"]),
                EditorCurveBinding.PPtrCurve("", typeof(SpriteRenderer), "m_Sprite"));
            Assert.AreEqual(1, keys.Length);
            Assert.AreEqual("barrel__idle__0", keys[0].value.name);
            Assert.IsEmpty(m_Warnings, string.Join("\n", m_Warnings));
        }

        [Test]
        public void SoftAlpha_SemiTransparentShadowPxSurviveTheImport()
        {
            var ti = (TextureImporter)AssetImporter.GetAtPath(Png);
            Assert.AreEqual(TextureImporterAlphaSource.FromInput, ti.alphaSource);
            Assert.IsTrue(ti.alphaIsTransparency, "soft alpha keeps alphaIsTransparency (05 §10)");
            Assert.AreEqual(TextureImporterCompression.Uncompressed, ti.textureCompression);
            Assert.IsTrue(ti.DoesSourceTextureHaveAlpha());

            var shadow = PxaTestUtil.LoadSprites(Png)["barrel__shadow"];
            var r = shadow.rect;
            var src = PxaTestUtil.ReadPng(Png);
            var tex = AssetDatabase.LoadAssetAtPath<Texture2D>(Png);
            var rt = RenderTexture.GetTemporary(tex.width, tex.height, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            var read = new Texture2D(tex.width, tex.height, TextureFormat.RGBA32, false);
            var prev = RenderTexture.active;
            try
            {
                Graphics.Blit(tex, rt);
                RenderTexture.active = rt;
                read.ReadPixels(new Rect(0, 0, tex.width, tex.height), 0, 0);
                read.Apply();
                var partial = new HashSet<byte>();
                int checkedPx = 0;
                for (int y = (int)r.yMin; y < (int)r.yMax; y++)
                for (int x = (int)r.xMin; x < (int)r.xMax; x++)
                {
                    byte want = ((Color32)src.GetPixel(x, y)).a, got = ((Color32)read.GetPixel(x, y)).a;
                    Assert.AreEqual(want, got, $"alpha at ({x}, {y})");
                    if (want > 0 && want < 255) partial.Add(want);
                    checkedPx++;
                }
                Assert.Greater(checkedPx, 0);
                Assert.GreaterOrEqual(partial.Count, 2, "the shadow has an inner alpha and a rim alpha (E-79)");
            }
            finally
            {
                RenderTexture.active = prev;
                RenderTexture.ReleaseTemporary(rt);
                Object.DestroyImmediate(read);
                Object.DestroyImmediate(src);
            }
        }
    }
}
