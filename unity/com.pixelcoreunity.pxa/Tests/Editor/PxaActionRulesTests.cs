using NUnit.Framework;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    public sealed class PxaActionRulesTests
    {
        [Test]
        public void Fall_ReachesTheSameHeight_AtAnyFrameRate_AndLands()
        {
            float Apex(int fps, out bool landed)
            {
                float h = 0, v = 8.4f, top = 0;
                landed = false;
                for (int i = 0; i < fps * 3 && !landed; i++) { landed = PxaActionRules.Fall(ref h, ref v, 25, 1f / fps); top = Mathf.Max(top, h); }
                return top;
            }
            float a = Apex(60, out var la), b = Apex(144, out var lb);
            Assert.That(la && lb);
            Assert.AreEqual(8.4f * 8.4f / 50, a, 0.02f);
            Assert.AreEqual(a, b, 0.02f);
        }

        [Test]
        public void Reaches_OnlyAhead_WithinDepth()
        {
            Assert.IsTrue(PxaActionRules.Reaches(Vector2.zero, false, new Vector2(1.5f, 0.2f), 2, 0.6f));
            Assert.IsFalse(PxaActionRules.Reaches(Vector2.zero, true, new Vector2(1.5f, 0.2f), 2, 0.6f), "behind");
            Assert.IsTrue(PxaActionRules.Reaches(Vector2.zero, true, new Vector2(-1.5f, 0), 2, 0.6f));
            Assert.IsFalse(PxaActionRules.Reaches(Vector2.zero, false, new Vector2(1.5f, 0.9f), 2, 0.6f), "another depth");
            Assert.IsFalse(PxaActionRules.Reaches(Vector2.zero, false, new Vector2(2.4f, 0), 2, 0.6f), "too far");
        }

        [Test]
        public void Shake_IsWholePixels_AndEnds()
        {
            for (float t = 0; t < 0.18f; t += 0.01f)
            {
                var s = PxaActionRules.Shake(t, 0.18f, 4, 32) * 32;
                Assert.AreEqual(Mathf.Round(s.x), s.x, 1e-4f);
                Assert.LessOrEqual(Mathf.Abs(s.x), 4);
            }
            Assert.AreEqual(Vector2.zero, PxaActionRules.Shake(0.18f, 0.18f, 4, 32));
            Assert.AreEqual(Vector2.zero, PxaActionRules.Shake(100, 0.18f, 4, 32));
        }

        [Test]
        public void Buffered_KeepsAnEarlyPress_ForAMoment()
        {
            Assert.IsTrue(PxaActionRules.Buffered(1, 1.1f, 0.16f));
            Assert.IsFalse(PxaActionRules.Buffered(1, 1.2f, 0.16f));
        }

        [Test]
        public void AirSlash_KeptGoing_DoesNotHoldTheHeroUp()
        {
            // the attack key is pressed again and again from the moment of the jump: he still comes down
            float h = 0, v = 8.4f, t = 0, next = 0;
            int blows = 0;
            for (; t < 5; t += 1 / 60f)
            {
                if (t >= next) { v = PxaActionRules.AirLift(v, blows++, 2.2f); next = t + 0.13f; }
                if (PxaActionRules.Fall(ref h, ref v, v > 0 ? 25 : 32, 1 / 60f)) break;
            }
            Assert.Less(t, 1f, "a jump without slashes lasts about 0.64 s");
            Assert.AreEqual(2.2f, PxaActionRules.AirLift(-3, 0, 2.2f));
            Assert.AreEqual(-3, PxaActionRules.AirLift(-3, 1, 2.2f));
        }

        [Test]
        public void Slide_IsFrameRateIndependent()
        {
            float a = 4, b = 4;
            for (int i = 0; i < 30; i++) a = PxaActionRules.Slide(a, 11, 1 / 60f);
            for (int i = 0; i < 72; i++) b = PxaActionRules.Slide(b, 11, 1 / 144f);
            Assert.AreEqual(a, b, 1e-3f);
        }
    }
}
