using System.Collections.Generic;
using System.IO;
using NUnit.Framework;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    public class PxaJsonTests
    {
        [Test]
        public void Hash_MatchesCliJsonHash()
        {
            // Same literal as skills/pxa/test/pack.test.mjs (05 §1 "해시용 JSON").
            var v = PxaJson.Parse("{\"b\":2,\"a\":[1,\"x\"]}");
            Assert.AreEqual("{\"a\":[1,\"x\"],\"b\":2}", PxaJson.Compact(v));
            Assert.AreEqual("sha256:8cbd548a32262b76a6536efe4e7ba86a0e811fcd0475d83a43e10acd0615aa37", PxaJson.Hash(v));
        }

        [TestCase(0.0, "0")]
        [TestCase(-0.0, "0")]
        [TestCase(12.0, "12")]
        [TestCase(-3.0, "-3")]
        [TestCase(0.1, "0.1")]
        [TestCase(12.5, "12.5")]
        [TestCase(1.0 / 3.0, "0.3333333333333333")]
        [TestCase(1e21, "1e+21")]
        [TestCase(1e20, "100000000000000000000")]
        [TestCase(1.5e-7, "1.5e-7")]
        [TestCase(0.000001, "0.000001")]
        [TestCase(123456789012345680000.0, "123456789012345680000")]
        // Vectors from Node (String(x)), incl. ties between equally short candidates and the double range ends.
        [TestCase(116485322.90039062, "116485322.90039062")]
        [TestCase(906188822219572.2, "906188822219572.2")]
        [TestCase(1e15 + 0.25, "1000000000000000.2")]
        [TestCase(5e-324, "5e-324")]
        [TestCase(1.7976931348623157e308, "1.7976931348623157e+308")]
        [TestCase(0.1 + 0.2, "0.30000000000000004")]
        [TestCase(123e-20, "1.23e-18")]
        [TestCase(-2.5e-8, "-2.5e-8")]
        [TestCase(4.35, "4.35")]
        public void FormatNumber_MatchesEcmaScript(double d, string expected) =>
            Assert.AreEqual(expected, PxaJson.FormatNumber(d));

        [Test]
        public void Compact_SortsKeysByUtf16AndEscapesLikeJsonStringify()
        {
            var v = PxaJson.Parse("{\"b\":1,\"B\":2,\"a\\u00e9\":3,\"s\":\"q\\\"\\\\\\n\\u0001\\/\"}");
            Assert.AreEqual("{\"B\":2,\"aé\":3,\"b\":1,\"s\":\"q\\\"\\\\\\n\\u0001/\"}", PxaJson.Compact(v));
        }

        [TestCase("")]
        [TestCase("{")]
        [TestCase("{\"a\":1,}")]
        [TestCase("[01]")]
        [TestCase("{\"a\":1} x")]
        [TestCase("\"unterminated")]
        [TestCase("1e999")]
        [TestCase("[-1e400]")]
        public void Parse_RejectsInvalidJson(string text) =>
            Assert.Throws<PxaJsonException>(() => PxaJson.Parse(text));
    }

    public class PxaManifestTests
    {
        static string FixtureText => File.ReadAllText(PxaTestUtil.FixturePath("hero.pxa.json"));

        [Test]
        public void Fixture_ParsesAndIntegrityMatchesCli()
        {
            var m = PxaManifest.Parse(FixtureText);
            Assert.IsTrue(m.Ok, string.Join("\n", m.Errors));
            Assert.IsTrue(m.IntegrityOk, "integrity written by the Node CLI must equal the C# canonical hash");
            Assert.AreEqual(m.Integrity, m.ContentKey);
            Assert.AreEqual("hero", m.AssetId);
            Assert.AreEqual(1, m.Schema);
            Assert.AreEqual("baked", m.Lighting);
            Assert.AreEqual(56, m.Sprites.Length);
            Assert.AreEqual(10, m.Animations.Length);
            Assert.AreEqual(32f, m.Texture.Ppu);
            Assert.AreEqual(457, m.Texture.Width);
            Assert.AreEqual(491, m.Texture.Height);
            Assert.AreEqual(PxaManifest.FileSha256(PxaTestUtil.FixturePath("hero.png")), m.Texture.Sha256);
        }

        [Test]
        public void Integrity_DetectsHandEditButNotReformatting()
        {
            var tree = (Dictionary<string, object>)PxaJson.Parse(FixtureText);
            // Reformatting (compact, other key order) keeps the integrity.
            Assert.IsTrue(PxaManifest.Parse(PxaJson.Compact(tree)).IntegrityOk);
            PxaTestUtil.Sprites(tree)[0]["pivot"] = new List<object> { 24.0, 45.0 };
            var edited = PxaManifest.Parse(PxaJson.Compact(tree));
            Assert.IsTrue(edited.Ok);
            Assert.IsFalse(edited.IntegrityOk);
        }

        [Test]
        public void Validation_ReportsContractViolations()
        {
            var tree = (Dictionary<string, object>)PxaJson.Parse(FixtureText);
            PxaTestUtil.Sprites(tree)[1]["name"] = PxaTestUtil.Sprites(tree)[0]["name"];
            PxaTestUtil.Sprites(tree)[2]["rect"] = new List<object> { 450.0, 1.0, 56.0, 48.0 };
            ((Dictionary<string, object>)tree["texture"])["sha256"] = "nope";
            var m = PxaManifest.Parse(PxaJson.Compact(tree));
            Assert.IsFalse(m.Ok);
            StringAssert.Contains("used twice", string.Join("\n", m.Errors));
            StringAssert.Contains("outside", string.Join("\n", m.Errors));
            StringAssert.Contains("texture.sha256", string.Join("\n", m.Errors));

            var newer = (Dictionary<string, object>)PxaJson.Parse(FixtureText);
            newer["schema"] = 2.0;
            StringAssert.Contains("schema 2", PxaManifest.Parse(PxaJson.Compact(newer)).Errors[0]);
            foreach (var bad in new[] { "ABCDEF0123456789ABCDEF0123456789", "00000000000000000000000000000000", "123" })
            {
                var t = (Dictionary<string, object>)PxaJson.Parse(FixtureText);
                PxaTestUtil.Sprites(t)[0]["id"] = bad;
                var e = PxaManifest.Parse(PxaJson.Compact(t));
                Assert.IsFalse(e.Ok, bad);
                StringAssert.Contains("32 lowercase hex", e.Errors[0]);
            }
            Assert.IsFalse(PxaManifest.Parse("{\"format\":\"other\"}").Ok);
            Assert.IsFalse(PxaManifest.Parse("not json").Ok);
        }

        [Test]
        public void Coordinates_TopLeftEdgePivotToUnity()
        {
            // 05 §5.3 and S1 §2: rect [1,1,16,16] in a 35 px high sheet → y' = 35 − 1 − 16 = 18.
            Assert.AreEqual(new Rect(1, 18, 16, 16), PxaCoordinates.ToUnityRect(1, 1, 16, 16, 35));
            // pivot [24,46] in a 48×48 cell → (0.5, 2/48): the bottom edge of foot row 45.
            var p = PxaCoordinates.ToUnityPivot(24, 46, 48, 48);
            Assert.AreEqual(0.5f, p.x, 1e-6f);
            Assert.AreEqual(2f / 48f, p.y, 1e-6f);
            // Hero cell 56×48, pivot [24,46] → 2 px above the cell bottom.
            Assert.AreEqual(2f, PxaCoordinates.ToUnityPivot(24, 46, 56, 48).y * 48f, 1e-4f);
        }

        [Test]
        public void ManifestPaths_AreSiblings()
        {
            Assert.AreEqual("Assets/A/hero.pxa.json", PxaManifest.ManifestPathFor("Assets/A/hero.png"));
            Assert.AreEqual("Assets/A.b/hero.png", PxaManifest.PngPathFor("Assets/A.b/hero.pxa.json"));
            Assert.AreEqual(512, PxaManifest.NextPow2(491));
            Assert.AreEqual(32, PxaManifest.NextPow2(1));
            Assert.AreEqual(4096, PxaManifest.NextPow2(4096));
            Assert.AreEqual(8192, PxaManifest.NextPow2(4097));
        }
    }
}
