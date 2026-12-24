using System.Linq;
using NUnit.Framework;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    public sealed class PxaVfxTests
    {
        static PxaVfxLibrary.Effect Effect(bool loop) => new PxaVfxLibrary.Effect
        { key = "a/b", frames = new Sprite[3], starts = new[] { 0f, 0.1f, 0.3f }, length = 0.4f, loop = loop, lightIntensity = 2 };

        [Test]
        public void FrameAt_HoldsEachFrameForItsTime_AndAOneShotEnds()
        {
            var e = Effect(false);
            Assert.AreEqual(new[] { 0, 1, 1, 2, -1 }, new[] { 0.05f, 0.1f, 0.29f, 0.35f, 0.4f }.Select(e.FrameAt).ToArray());
            Assert.AreEqual(1, Effect(true).FrameAt(0.4f + 0.15f));
        }

        [Test]
        public void LightAt_FlaresAndDies_AndALoopStaysLit()
        {
            var e = Effect(false);
            Assert.AreEqual(2, e.LightAt(0), 1e-4f);
            Assert.Less(e.LightAt(0.35f), 0.5f);
            Assert.AreEqual(0, e.LightAt(1));
            Assert.Greater(Effect(true).LightAt(1), 1.5f);
        }

        const string Manifest = @"{""format"":""pxa-sheet"",""schema"":1,""asset"":{""id"":""fx_t"",""type"":""vfx""},
          ""texture"":{""file"":""fx_t.png"",""width"":32,""height"":16,""ppu"":16,""sha256"":""{0}""},
          ""sprites"":[{""name"":""fx_t__a__0"",""id"":""0123456789abcdef0123456789abcdef"",""rect"":[0,0,16,16],""pivot"":[8,8]},{""name"":""fx_t__a__1"",""id"":""0123456789abcdef0123456789abcde0"",""rect"":[16,0,16,16],""pivot"":[8,8]}],
          ""animations"":[{""name"":""a"",""clip"":""a"",""fps"":10,""loop"":false,""frames"":[{""sprite"":""fx_t__a__0"",""dur"":2},{""sprite"":""fx_t__a__1"",""dur"":1}]}],
          ""effects"":{""a"":{""lit"":true,""light"":{""color"":""#ff8000"",""radius"":64,""intensity"":1.5,""at"":[8,-16]}}}}";

        [Test]
        public void Library_ReadsTimingAndLightFromTheManifest()
        {
            var m = PxaManifest.Parse(Manifest.Replace("{0}", new string('a', 64)));
            Assert.That(m.Ok, string.Join("; ", m.Errors));
            var tex = new Texture2D(16, 16);
            var s = Sprite.Create(tex, new Rect(0, 0, 16, 16), Vector2.zero);
            var e = PxaVfxLibraryBuilder.Read(m, _ => s).Single();
            Assert.AreEqual("fx_t/a", e.key);
            Assert.AreEqual(0.3f, e.length, 1e-4f);
            Assert.AreEqual(0.2f, e.starts[1], 1e-4f);
            Assert.That(e.lit);
            Assert.AreEqual(4, e.lightRadius, 1e-4f);
            Assert.AreEqual(new Vector2(0.5f, -1), e.lightAt);
            Assert.AreEqual(1.5f, e.lightIntensity, 1e-4f);
            Assert.IsEmpty(PxaVfxLibraryBuilder.Read(m, _ => null), "sprites that are not imported yet: the effect waits");
            Object.DestroyImmediate(s);
            Object.DestroyImmediate(tex);
        }

        [Test]
        public void Play_WithoutAPlayer_DoesNothing_AndAHandleIsSafeAfterTheEnd()
        {
            Assert.IsFalse(PxaVfx.Play("fx_hit/heavy", Vector2.zero).Playing);
            default(PxaVfx.Handle).Stop();
        }
    }
}
