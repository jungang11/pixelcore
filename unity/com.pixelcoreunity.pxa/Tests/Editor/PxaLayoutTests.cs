using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using NUnit.Framework;
using PixelcoreUnity.Pxa.Editor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>The layout editor's plan.json reader / writer and its rules (F20, D-32).</summary>
    public sealed class PxaLayoutTests
    {
        static string Harbour() => File.ReadAllText(PxaTestUtil.FixturePath("harbour_plan.json"));

        static PxaPlanDocument.Edit E(string id, int dx = 0, int dy = 0, int w = 0, int h = 0) => new PxaPlanDocument.Edit { Id = id, Dx = dx, Dy = dy, W = w, H = h };

        static List<string> ChangedLines(string a, string b)
        {
            var la = a.Split('\n'); var lb = b.Split('\n');
            Assert.AreEqual(la.Length, lb.Length, "same number of lines");
            var r = new List<string>();
            for (int i = 0; i < la.Length; i++) if (la[i] != lb[i]) r.Add(la[i].Trim() + " -> " + lb[i].Trim());
            return r;
        }

        [Test]
        public void Parse_Harbour_ItemsInScenePixels()
        {
            var d = PxaPlanDocument.Parse(Harbour());
            Assert.AreEqual(640, d.Width); Assert.AreEqual(360, d.Height);
            var post = d.Find("lamppost");
            Assert.AreEqual(PxaPlanDocument.ItemKind.Box, post.Kind);
            Assert.AreEqual("play", post.Plane);
            Assert.AreEqual("(189, 158, 8×122)", post.PxBox(640, 360).ToString(), "Math.round of value × size, as the page does");
            Assert.AreEqual("(193, 151, 0×0)", d.Find("light.lamps.0").PxBox(640, 360).ToString());
            Assert.AreEqual(PxaPlanDocument.ItemKind.Ellipse, d.Find("wheel").Kind);
            Assert.AreEqual(PxaPlanDocument.ItemKind.Outline, d.Find("millroof").Kind);
            Assert.AreEqual(1, d.Find("mill").Mirrors.Count, "the mill region carries the mill box");
            Assert.AreEqual(1, d.Find("wheel").Mirrors.Count);
            Assert.AreEqual(0, d.Find("lamppost").Mirrors.Count);
            Assert.Throws<FormatException>(() => PxaPlanDocument.Parse("{\"shapes\": []}"), "no size");
            Assert.Throws<FormatException>(() => PxaPlanDocument.Parse("{\"size\": [640, 360],"));
        }

        [Test]
        public void Write_Unchanged_IsByteIdentical()
        {
            var text = Harbour();
            var d = PxaPlanDocument.Parse(text);
            Assert.AreSame(text, d.Write(new PxaPlanDocument.Edit[0]));
            Assert.AreEqual(text, d.Write(new[] { E("lamppost"), E("mill") }), "empty edits change nothing");
            // a resize to the same px keeps the original text (0.012 × 640 = 7.68 → 8 px)
            Assert.AreEqual(text, d.Write(new[] { E("lamppost", w: 8, h: 122) }));
        }

        [Test]
        public void Write_Move_ChangesOnlyThatNumber_AndMovingBackRestoresTheFile()
        {
            var text = Harbour();
            var d = PxaPlanDocument.Parse(text);
            var moved = d.Write(new[] { E("lamppost", dx: 20) });
            var lines = ChangedLines(text, moved);
            Assert.AreEqual(1, lines.Count, string.Join("\n", lines));
            Assert.AreEqual("0.295, -> 0.327,", lines[0], "189 → 209 px: the shortest decimal the page rounds to 209");
            var d2 = PxaPlanDocument.Parse(moved);
            Assert.AreEqual("(209, 158, 8×122)", d2.Find("lamppost").PxBox(640, 360).ToString());
            Assert.AreEqual(d.Find("lantern").PxBox(640, 360).ToString(), d2.Find("lantern").PxBox(640, 360).ToString(), "only what was edited moves");
            Assert.AreEqual(text, d2.Write(new[] { E("lamppost", dx: -20) }), "moving back gives the original bytes");
        }

        [Test]
        public void Write_MovingBackOverTwoApplies_UsesTheBaselineText()
        {
            var text = Harbour();
            var d = PxaPlanDocument.Parse(text);
            var group = new[] { E("lamppost", dx: 20), E("lantern", dx: 20), E("light.lamps.0", dx: 20) };
            var moved = PxaPlanDocument.Parse(d.Write(group));
            Assert.AreEqual(3, ChangedLines(text, moved.Text).Count);
            var back = new[] { E("lamppost", dx: -20), E("lantern", dx: -20), E("light.lamps.0", dx: -20) };
            // without the earlier file the lamp's x comes back as 0.302 (also 193 px, the page draws the same)
            var plain = moved.Write(back);
            CollectionAssert.AreEqual(new[] { "\"x\": 0.302, -> \"x\": 0.301," }, ChangedLines(plain, text));
            Assert.AreEqual(text, moved.Write(back, d), "with the baseline: the original bytes");
            // a baseline of another size is ignored
            Assert.AreEqual(plain, moved.Write(back, PxaPlanDocument.Parse("{\"size\": [320, 180]}")));
        }

        [Test]
        public void Write_KeepsCrlfAndEverythingElse()
        {
            var text = Harbour().Replace("\r\n", "\n").Replace("\n", "\r\n");
            var d = PxaPlanDocument.Parse(text);
            var t = d.Write(new[] { E("lamppost", dx: 20) });
            Assert.AreEqual(text.Length, t.Length, "0.295 -> 0.327: same length");
            Assert.AreEqual(text.Replace("     0.295,\r\n", "     0.327,\r\n"), t);
            Assert.AreEqual(text, PxaPlanDocument.Parse(t).Write(new[] { E("lamppost", dx: -20) }, d));
        }

        [Test]
        public void Write_MillAndRegion_BackOverTwoApplies_WithResize()
        {
            var text = Harbour();
            var d = PxaPlanDocument.Parse(text);
            var d2 = PxaPlanDocument.Parse(d.Write(new[] { E("mill", dx: 7, dy: -3, w: 150, h: 170) }));
            Assert.AreEqual("(436, 112, 150×170)", d2.Find("mill").PxBox(640, 360).ToString());
            Assert.AreEqual(1, d2.Find("mill").Mirrors.Count);
            Assert.AreEqual(text, d2.Write(new[] { E("mill", dx: -7, dy: 3, w: 179, h: 166) }, d), "shape and region come back byte for byte");
        }

        [Test]
        public void Write_Outline_ResizesFromItsBounds()
        {
            var d = PxaPlanDocument.Parse(Harbour());
            var b = d.Find("millroof").PxBox(640, 360);
            var d2 = PxaPlanDocument.Parse(d.Write(new[] { E("millroof", w: b.width * 2) }));
            var p = d2.Find("millroof").PxPoints(640, 360);
            Assert.AreEqual(b.x, Mathf.Min(p[0].x, Mathf.Min(p[1].x, p[2].x)), 1e-3f, "the left edge stays");
            Assert.AreEqual(b.height, d2.Find("millroof").PxBox(640, 360).height, "height unchanged");
        }

        [Test]
        public void UseSize_MeasuresPxInTheScenesSize()
        {
            var d = PxaPlanDocument.Parse(Harbour());
            d.UseSize(1280, 720);
            Assert.AreEqual("(378, 317, 15×245)", d.Find("lamppost").PxBox(1280, 720).ToString());
            var t = PxaPlanDocument.Parse(d.Write(new[] { E("lamppost", dx: 40) }));
            Assert.AreEqual(418, PxaPlanDocument.JsRound(t.Find("lamppost").Tokens[0].Value * 1280));
        }

        [Test]
        public void Write_Box_KeepsItsRegionInStep()
        {
            var text = Harbour();
            var d = PxaPlanDocument.Parse(text);
            var t = d.Write(new[] { E("mill", dx: -10, w: 170) });
            var lines = ChangedLines(text, t);
            Assert.AreEqual(4, lines.Count, "x and w of the shape and of its region: " + string.Join("\n", lines));
            var d2 = PxaPlanDocument.Parse(t);
            Assert.AreEqual("(419, 115, 170×166)", d2.Find("mill").PxBox(640, 360).ToString());
            Assert.AreEqual(1, d2.Find("mill").Mirrors.Count, "the region still matches the shape");
        }

        [Test]
        public void Write_Outline_MovesEveryPointExactly()
        {
            var d = PxaPlanDocument.Parse(Harbour());
            var d2 = PxaPlanDocument.Parse(d.Write(new[] { E("millroof", dx: 16, dy: -9) }));
            var a = d.Find("millroof").PxPoints(640, 360); var b = d2.Find("millroof").PxPoints(640, 360);
            for (int i = 0; i < a.Count; i++)
            {
                Assert.AreEqual(a[i].x + 16, b[i].x, 1e-4f);
                Assert.AreEqual(a[i].y - 9, b[i].y, 1e-4f);
            }
        }

        [Test]
        public void Write_Point_MovesTheLamp()
        {
            var d = PxaPlanDocument.Parse(Harbour());
            var d2 = PxaPlanDocument.Parse(d.Write(new[] { E("light.lamps.0", dx: 20, dy: -2) }));
            Assert.AreEqual("(213, 149, 0×0)", d2.Find("light.lamps.0").PxBox(640, 360).ToString());
            Assert.Throws<ArgumentException>(() => d.Write(new[] { E("nope", dx: 1) }));
        }

        [Test]
        public void FormatPx_IsShortAndRoundsBackToThePixel()
        {
            Assert.AreEqual("0.327", PxaPlanDocument.FormatPx(209, 640));
            Assert.AreEqual("0.28", PxaPlanDocument.FormatPx(101, 360));
            Assert.AreEqual("0", PxaPlanDocument.FormatPx(0, 360));
            Assert.AreEqual("1", PxaPlanDocument.FormatPx(360, 360));
            foreach (var size in new[] { 360, 640, 1000, 1080 })
                for (int px = -5; px <= size + 5; px++)
                {
                    var s = PxaPlanDocument.FormatPx(px, size);
                    var v = double.Parse(s, CultureInfo.InvariantCulture);
                    Assert.AreEqual(px, PxaPlanDocument.JsRound(v * size), $"{px} / {size} -> {s}");
                    Assert.LessOrEqual(s.Length, 8, s);
                }
            Assert.AreEqual(2, PxaPlanDocument.JsRound(1.5)); Assert.AreEqual(-1, PxaPlanDocument.JsRound(-1.5), "halves up, as Math.round");
        }

        [Test]
        public void ReadByScript_FindsBoxesShapesAndLamps()
        {
            var ids = new List<string>();
            PxaLayoutTarget.ReadByScriptText("const MILL = box('mill'), W = box( \"wheel\" );\n" +
                "const roof = plan.shapes.find((s) => s.id === 'millroof');\nconst L = [plan.light.lamps[0].x, plan.light.lamps[ 1 ].y];\n" +
                "// shapeRect(…) and boxes() are not plan reads; box('commented') neither\nconst r = shapeRect(1, 2, 3, 4); boxes('x');\n" +
                "/* const old = box('gone'); */ const url = 'http://x/y'; const q = box('after-string');", ids);
            CollectionAssert.AreEqual(new[] { "mill", "wheel", "after-string", "millroof", "light.lamps.0", "light.lamps.1" }, ids);
            ids.Clear();
            PxaLayoutTarget.ReadByScriptText("const MILL = box('mill'), W = box( \"wheel\" );\n" +
                "const roof = plan.shapes.find((s) => s.id === 'millroof');\nconst L = [plan.light.lamps[0].x, plan.light.lamps[ 1 ].y];", ids);
            CollectionAssert.AreEqual(new[] { "mill", "wheel", "millroof", "light.lamps.0", "light.lamps.1" }, ids);
        }

        [Test]
        public void Target_GroupsAndExternalChange()
        {
            var dir = Path.Combine(Path.GetTempPath(), "pxa_layout_test_" + Guid.NewGuid().ToString("N").Substring(0, 8));
            Directory.CreateDirectory(dir);
            try
            {
                var path = Path.Combine(dir, "plan.json");
                File.WriteAllText(path, Harbour());
                var t = new PxaLayoutTarget { PlanPath = path, Plan = PxaPlanDocument.Parse(File.ReadAllText(path)) };
                foreach (var id in new[] { "lamppost", "lantern", "light.lamps.0", "mill" }) t.Editable.Add(id);
                t.Groups.Add(new[] { "lamppost", "lantern", "light.lamps.0" });
                CollectionAssert.AreEqual(new[] { "lantern", "lamppost", "light.lamps.0" }, t.GroupOf("lantern"));
                CollectionAssert.AreEqual(new[] { "mill" }, t.GroupOf("mill"));
                Assert.IsFalse(t.PlanChangedOnDisk());
                File.WriteAllText(path, Harbour().Replace("0.295", "0.3"));
                Assert.IsTrue(t.PlanChangedOnDisk(), "a write by someone else since the load is seen");
                File.Delete(path);
                Assert.IsTrue(t.PlanChangedOnDisk());
            }
            finally { Directory.Delete(dir, true); }
        }

        [Test]
        public void CliEnvironment_Parses()
        {
            var env = PxaCliRun.ParseEnv("CHROME=C:/x y/chrome.exe; PX_GPU=vulkan\nBAD\n=no");
            Assert.AreEqual(2, env.Count);
            Assert.AreEqual("CHROME", env[0].Key); Assert.AreEqual("C:/x y/chrome.exe", env[0].Value);
            Assert.AreEqual("vulkan", env[1].Value);
        }
    }
}
