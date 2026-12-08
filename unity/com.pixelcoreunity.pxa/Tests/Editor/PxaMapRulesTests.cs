using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>Rules of the Playground village's maps and standing characters (PxaMapRules, M6c).</summary>
    public class PxaMapRulesTests
    {
        static readonly Rect Walk = Rect.MinMaxRect(-24, -5.5f, 24, -4);

        [Test]
        public void EdgeZone_LeftAndRight_CoverTheEndsOverTheFullHeight()
        {
            var l = PxaMapRules.EdgeZone(Walk, false, 0.5f);
            var r = PxaMapRules.EdgeZone(Walk, true, 0.5f);
            Assert.AreEqual(Rect.MinMaxRect(-24, -5.5f, -23.5f, -4), l);
            Assert.AreEqual(Rect.MinMaxRect(23.5f, -5.5f, 24, -4), r);
            Assert.AreEqual(Walk.width, PxaMapRules.EdgeZone(Walk, true, 100).width, 1e-5f, "clamped to the area");
        }

        [Test]
        public void ExitAt_FindsTheZone_EdgesIncluded()
        {
            var zones = new List<Rect> { PxaMapRules.EdgeZone(Walk, false, 0.5f), PxaMapRules.EdgeZone(Walk, true, 0.5f) };
            Assert.AreEqual(0, PxaMapRules.ExitAt(zones, new Vector2(-24, -5)));
            Assert.AreEqual(1, PxaMapRules.ExitAt(zones, new Vector2(23.5f, -4)));
            Assert.AreEqual(-1, PxaMapRules.ExitAt(zones, new Vector2(0, -5)));
            Assert.AreEqual(-1, PxaMapRules.ExitAt(null, Vector2.zero));
        }

        [Test]
        public void Trigger_ArmsOnlyAfterStandingOutside()
        {
            var zones = new List<Rect> { PxaMapRules.EdgeZone(Walk, true, 0.5f) };
            bool armed = false;
            var inZone = new Vector2(23.8f, -5);
            Assert.AreEqual(-1, PxaMapRules.Trigger(zones, inZone, ref armed), "an arrival inside the zone does not fire");
            Assert.IsFalse(armed);
            Assert.AreEqual(-1, PxaMapRules.Trigger(zones, new Vector2(20, -5), ref armed));
            Assert.IsTrue(armed, "outside every zone arms");
            Assert.AreEqual(0, PxaMapRules.Trigger(zones, inZone, ref armed), "walking back in fires");
        }

        [Test]
        public void PlaneWidth_ScrollingSceneIsViewPlusTravel()
        {
            Assert.AreEqual(960, PxaMapRules.PlaneWidth(994, 640, 320));
            Assert.AreEqual(640, PxaMapRules.PlaneWidth(640, 0, 0), "a scene that does not scroll: its width");
        }

        [Test]
        public void ToWorld_CentresThePlaneOnTheOrigin()
        {
            Assert.AreEqual(new Vector2(-15, 5.625f), PxaMapRules.ToWorld(new Vector2(0, 0), 960, 360, 32));
            Assert.AreEqual(new Vector2(0, -5.625f), PxaMapRules.ToWorld(new Vector2(480, 360), 960, 360, 32));
        }

        [Test]
        public void Notices_IsAnEllipseForeshortenedIntoThePicture()
        {
            var npc = new Vector2(0, -5);
            Assert.IsTrue(PxaMapRules.Notices(npc, new Vector2(2.4f, -5), 2.5f, 0.7f));
            Assert.IsFalse(PxaMapRules.Notices(npc, new Vector2(2.6f, -5), 2.5f, 0.7f));
            Assert.IsTrue(PxaMapRules.Notices(npc, new Vector2(0, -5 + 1.7f), 2.5f, 0.7f));
            Assert.IsFalse(PxaMapRules.Notices(npc, new Vector2(0, -5 + 1.8f), 2.5f, 0.7f), "into the picture: radius x depth scale");
            Assert.IsFalse(PxaMapRules.Notices(npc, npc, 0, 0.7f), "radius 0 never notices");
        }

        [Test]
        public void FacesLeftTowards_KeepsTheCurrentFacingStraightAboveOrBelow()
        {
            Assert.IsTrue(PxaMapRules.FacesLeftTowards(Vector2.zero, new Vector2(-1, 0), false));
            Assert.IsFalse(PxaMapRules.FacesLeftTowards(Vector2.zero, new Vector2(1, 0), true));
            Assert.IsTrue(PxaMapRules.FacesLeftTowards(Vector2.zero, new Vector2(0.01f, 1), true));
            Assert.IsFalse(PxaMapRules.FacesLeftTowards(Vector2.zero, new Vector2(-0.01f, -1), false));
        }
    }
}
