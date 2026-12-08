using NUnit.Framework;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>Rules of the Playground sample's character controller (PxaCharacterMotion, M6a).</summary>
    public class PxaCharacterMotionTests
    {
        static readonly Rect Area = Rect.MinMaxRect(-9, -5, 9, -3);

        [TestCase(1, 0, PxaView.Side)]
        [TestCase(-1, 0, PxaView.Side)]
        [TestCase(0, 1, PxaView.Back)]
        [TestCase(0, -1, PxaView.Front)]
        [TestCase(1, 1, PxaView.Side)]      // keyboard diagonals walk in profile
        [TestCase(-1, -1, PxaView.Side)]
        [TestCase(0.3f, 1, PxaView.Back)]   // within 22.5° of vertical
        [TestCase(0.45f, 1, PxaView.Side)]  // beyond it
        public void ViewFor_EightDirections(float x, float y, PxaView expected)
        {
            Assert.AreEqual(expected, PxaCharacterMotion.ViewFor(new Vector2(x, y), PxaView.Front));
        }

        [Test]
        public void ViewFor_DeadZone_KeepsTheCurrentView()
        {
            Assert.AreEqual(PxaView.Back, PxaCharacterMotion.ViewFor(new Vector2(0.05f, -0.05f), PxaView.Back));
            Assert.AreEqual(PxaView.Side, PxaCharacterMotion.ViewFor(Vector2.zero, PxaView.Side));
        }

        [Test]
        public void Facing_FlipsOnlyTheSideViewToTheLeft()
        {
            Assert.IsTrue(PxaCharacterMotion.FacesLeft(new Vector2(-1, 0), false));
            Assert.IsFalse(PxaCharacterMotion.FacesLeft(new Vector2(1, 1), true));
            Assert.IsTrue(PxaCharacterMotion.FacesLeft(new Vector2(0, 1), true), "no horizontal input keeps the facing");
            Assert.IsTrue(PxaCharacterMotion.FlipX(PxaView.Side, true));
            Assert.IsFalse(PxaCharacterMotion.FlipX(PxaView.Side, false));
            Assert.IsFalse(PxaCharacterMotion.FlipX(PxaView.Front, true));
            Assert.IsFalse(PxaCharacterMotion.FlipX(PxaView.Back, true));
        }

        [Test]
        public void Gait_AndSpeed_PickTheClipAndKeepTheFeetPlanted()
        {
            Assert.AreEqual(PxaGait.Idle, PxaCharacterMotion.GaitFor(new Vector2(0.05f, 0), true));
            Assert.AreEqual(PxaGait.Walk, PxaCharacterMotion.GaitFor(new Vector2(1, 0), false));
            Assert.AreEqual(PxaGait.Run, PxaCharacterMotion.GaitFor(new Vector2(0, -1), true));

            const float walk = 1.25f, run = 3.85f, depth = 0.7f;
            Assert.AreEqual(Vector2.zero, PxaCharacterMotion.Velocity(new Vector2(1, 0), PxaGait.Idle, walk, run, depth));
            var w = PxaCharacterMotion.Velocity(new Vector2(1, 1), PxaGait.Walk, walk, run, depth);
            Assert.AreEqual(walk, w.x, 1e-5f, "a diagonal keeps the full sideways speed (not normalised)");
            Assert.AreEqual(walk * depth, w.y, 1e-5f, "depth is foreshortened");
            var r = PxaCharacterMotion.Velocity(new Vector2(-2, 0), PxaGait.Run, walk, run, depth);
            Assert.AreEqual(-run, r.x, 1e-5f, "input is clamped to one");

            Assert.AreEqual(1, PxaCharacterMotion.PlaybackRate(PxaView.Side, w, walk, depth), 1e-5f);
            Assert.AreEqual(1, PxaCharacterMotion.PlaybackRate(PxaView.Back, new Vector2(0, walk * depth), walk, depth), 1e-5f);
            Assert.AreEqual(0.5f, PxaCharacterMotion.PlaybackRate(PxaView.Side, new Vector2(walk * 0.5f, 0), walk, depth), 1e-5f);
            Assert.AreEqual(0.35f, PxaCharacterMotion.PlaybackRate(PxaView.Side, new Vector2(0.01f, 0), walk, depth), 1e-5f, "clamped low");
        }

        [Test]
        public void ClampVelocity_StopsAtTheEdgeOfTheGround()
        {
            const float dt = 0.02f;
            var v = PxaCharacterMotion.ClampVelocity(new Vector2(8.99f, -4), new Vector2(2, 0), dt, Area);
            Assert.AreEqual(0.5f, v.x, 1e-4f, "reaches the edge exactly");
            var p = new Vector2(8.99f, -4) + v * dt;
            Assert.AreEqual(9, p.x, 1e-5f);
            v = PxaCharacterMotion.ClampVelocity(new Vector2(0, -3), new Vector2(1, 1), dt, Area);
            Assert.AreEqual(new Vector2(1, 0), v, "the other axis keeps moving along the edge");
            v = PxaCharacterMotion.ClampVelocity(new Vector2(0, -6), Vector2.zero, dt, Area);
            Assert.Greater(v.y, 0, "outside walks back in");
            Assert.AreEqual(new Vector2(9, -3), PxaCharacterMotion.ClampPoint(new Vector2(20, 0), Area));

            var want = new Vector2(1.25f, 0);
            Assert.AreEqual(PxaGait.Idle, PxaCharacterMotion.GaitAfterClamp(PxaGait.Walk, want, Vector2.zero), "stands at the edge");
            Assert.AreEqual(PxaGait.Walk, PxaCharacterMotion.GaitAfterClamp(PxaGait.Walk, want, want * 0.5f));
        }

        [Test]
        public void Blocked_StandsAgainstAColliderButWalksAway()
        {
            var cmd = new Vector2(1.25f, 0.5f);
            Assert.AreEqual(new Vector2Int(1, 0), PxaCharacterMotion.Blocked(cmd, new Vector2(0, 0.5f)), "stopped sideways, still sliding in depth");
            Assert.AreEqual(Vector2Int.zero, PxaCharacterMotion.Blocked(cmd, cmd * 0.9f));
            Assert.AreEqual(new Vector2Int(-1, 0), PxaCharacterMotion.Blocked(new Vector2(-1, 0), new Vector2(0.1f, 0)), "pushed back counts too");
            Assert.AreEqual(Vector2Int.zero, PxaCharacterMotion.Blocked(Vector2.zero, Vector2.zero), "standing is not blocked");

            var b = new Vector2Int(1, 0);
            Assert.AreEqual(new Vector2(0, 0.5f), PxaCharacterMotion.WithoutBlocked(cmd, b));
            Assert.AreEqual(new Vector2(-1.25f, 0), PxaCharacterMotion.WithoutBlocked(new Vector2(-1.25f, 0), b), "walking away is free");
            Assert.AreEqual(PxaGait.Idle, PxaCharacterMotion.GaitAfterClamp(PxaGait.Walk, new Vector2(1.25f, 0), PxaCharacterMotion.WithoutBlocked(new Vector2(1.25f, 0), b)));
        }

        [Test]
        public void Camera_StaysInsideTheSceneAndOnThePixelGrid()
        {
            var scene = new Rect(-10, -5.625f, 20, 11.25f);
            Assert.AreEqual(Vector2.zero, PxaCharacterMotion.ClampCamera(new Vector2(7, -3), new Vector2(10, 5.625f), scene), "a view as large as the scene stays centred");
            var half = new Vector2(7.5f, 4.21875f);   // 480 × 270 px at 32 ppu
            Assert.AreEqual(new Vector2(2.5f, -1.40625f), PxaCharacterMotion.ClampCamera(new Vector2(9, -9), half, scene));
            Assert.AreEqual(new Vector2(-2.5f, 1.40625f), PxaCharacterMotion.ClampCamera(new Vector2(-9, 9), half, scene));
            Assert.AreEqual(new Vector2(1, 0.5f), PxaCharacterMotion.ClampCamera(new Vector2(1, 0.5f), half, scene));

            // a camera following a target that moves in sub-pixel steps (also left of the origin), with a lag that grows
            // and shrinks like SmoothDamp's: the snapped target's screen px is the snapped lag (it only changes when the lag crosses a px: no flicker)
            for (int i = 0; i < 400; i++)
            {
                float tx = -40f + i * 0.37f, lag = 3f + 2f * Mathf.Sin(i * 0.05f);   // px
                var target = new Vector2(tx / 32, -7.3f / 32);
                var cam = PxaCharacterMotion.SnapFollow(target, target - new Vector2(lag / 32, -1.2f / 32), 32);
                int px = Mathf.RoundToInt((PxaCharacterMotion.Snap(target, 32).x - cam.x) * 32);
                Assert.AreEqual(Mathf.RoundToInt(lag), px, $"step {i}: the screen px is the snapped lag");
                Assert.AreEqual(cam.x * 32, Mathf.Round(cam.x * 32), 1e-3f, "x on the pixel grid");
                Assert.AreEqual(cam.y * 32, Mathf.Round(cam.y * 32), 1e-3f, "y on the pixel grid");
            }

            var s = PxaCharacterMotion.Snap(new Vector2(0.51f, -0.2f), 32);
            Assert.AreEqual(16f / 32, s.x, 1e-6f);
            Assert.AreEqual(-6f / 32, s.y, 1e-6f);
        }

        [Test]
        public void SortingOrder_LowerOnScreenDrawsInFront()
        {
            int near = PxaCharacterMotion.SortingOrderFor(-4.5f, 32), far = PxaCharacterMotion.SortingOrderFor(-3.5f, 32);
            Assert.Greater(near, far);
            Assert.AreEqual(144, near);
            Assert.AreEqual(145, PxaCharacterMotion.SortingOrderFor(-4.5f, 32, 1));
            Assert.AreEqual(short.MaxValue, PxaCharacterMotion.SortingOrderFor(-1e6f, 32));
        }

        [Test]
        public void Phase_MapsContactToContact_AndDetectsFootsteps()
        {
            // walk contacts 0 / 0.5, run contacts 0.125 / 0.625: a walk at its first contact enters the run at its first contact
            Assert.AreEqual(0.125f, PxaCharacterMotion.MapPhase(0, 0, 0.125f), 1e-6f);
            Assert.AreEqual(0.625f, PxaCharacterMotion.MapPhase(0.5f, 0, 0.125f), 1e-6f);
            Assert.AreEqual(0.0f, PxaCharacterMotion.MapPhase(0.125f, 0.125f, 0), 1e-6f);
            Assert.AreEqual(0.9f, PxaCharacterMotion.MapPhase(0.025f, 0.125f, 0), 1e-5f);

            Assert.IsTrue(PxaCharacterMotion.Crossed(0.4f, 0.55f, 0.5f));
            Assert.IsFalse(PxaCharacterMotion.Crossed(0.5f, 0.55f, 0.5f), "starting on the mark is not a new step");
            Assert.IsTrue(PxaCharacterMotion.Crossed(0.95f, 0.05f, 0), "wraps at 1");
            Assert.IsFalse(PxaCharacterMotion.Crossed(0.95f, 0.05f, 0.5f));
            Assert.IsFalse(PxaCharacterMotion.Crossed(0.3f, 0.3f, 0.3f), "paused");
            Assert.AreEqual(0, PxaCharacterMotion.Frac(1), 1e-6f);
            Assert.AreEqual(0.75f, PxaCharacterMotion.Frac(-0.25f), 1e-6f);
        }
    }
}
