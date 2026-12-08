using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// Rules for maps a character walks between and the characters standing on them (the Playground sample's village:
    /// edge exits, spawn points, NPCs that turn to the player). Pure functions, so the sample's components stay thin and
    /// these rules are covered by EditMode tests. Positions are world units; map pixels are a scene's parallax-1 plane
    /// (a scrolling scene: its view widened by the scroll travel), x from its left edge, y down from its top.
    /// </summary>
    public static class PxaMapRules
    {
        /// <summary>Index of the first zone that holds <paramref name="p"/> (edges included), or -1.</summary>
        public static int ExitAt(IReadOnlyList<Rect> zones, Vector2 p)
        {
            if (zones == null) return -1;
            for (int i = 0; i < zones.Count; i++)
            {
                var z = zones[i];
                if (p.x >= z.xMin && p.x <= z.xMax && p.y >= z.yMin && p.y <= z.yMax) return i;
            }
            return -1;
        }

        /// <summary>
        /// Whether an exit fires: the player stands in a zone and the exits are armed. Exits arm once the player has stood
        /// outside every zone (an arrival inside a zone, or a spawn next to the way back, does not bounce the player back).
        /// Returns the zone index or -1 and updates <paramref name="armed"/>.
        /// </summary>
        public static int Trigger(IReadOnlyList<Rect> zones, Vector2 p, ref bool armed)
        {
            int i = ExitAt(zones, p);
            if (i < 0) { armed = true; return -1; }
            return armed ? i : -1;
        }

        /// <summary>
        /// The width of a scene's walkable plane in pixels: a scrolling scene's view plus its scroll travel (what the
        /// camera can show at parallax 1), else the scene's width.
        /// </summary>
        public static float PlaneWidth(float sceneWidth, float viewWidth, float scrollX) =>
            scrollX > 0 && viewWidth > 0 ? viewWidth + scrollX : sceneWidth;

        /// <summary>World position of a map pixel (plane width <paramref name="planeWidth"/>, scene height
        /// <paramref name="height"/>, the scene prefab centred on the origin).</summary>
        public static Vector2 ToWorld(Vector2 px, float planeWidth, float height, float pixelsPerUnit) =>
            new Vector2((px.x - planeWidth * 0.5f) / pixelsPerUnit, (height * 0.5f - px.y) / pixelsPerUnit);

        /// <summary>
        /// The zone at one end of a walk area: <paramref name="depth"/> world units deep from the left
        /// (<paramref name="right"/> false) or right edge, over the area's full height.
        /// </summary>
        public static Rect EdgeZone(Rect walkArea, bool right, float depth)
        {
            depth = Mathf.Clamp(depth, 0, walkArea.width);
            return right ? new Rect(walkArea.xMax - depth, walkArea.yMin, depth, walkArea.height)
                         : new Rect(walkArea.xMin, walkArea.yMin, depth, walkArea.height);
        }

        /// <summary>
        /// Whether a standing character notices the player: inside an ellipse of <paramref name="radius"/> across and
        /// radius × <paramref name="depthScale"/> into the picture (the ground plane is foreshortened).
        /// </summary>
        public static bool Notices(Vector2 npc, Vector2 player, float radius, float depthScale)
        {
            if (radius <= 0) return false;
            float dx = (player.x - npc.x) / radius, dy = (player.y - npc.y) / (radius * Mathf.Max(1e-4f, depthScale));
            return dx * dx + dy * dy <= 1;
        }

        /// <summary>Whether a character at <paramref name="from"/> faces left to look at <paramref name="to"/>;
        /// <paramref name="current"/> while the other is (almost) straight above or below.</summary>
        public static bool FacesLeftTowards(Vector2 from, Vector2 to, bool current, float deadZone = 1f / 32) =>
            Mathf.Abs(to.x - from.x) <= deadZone ? current : to.x < from.x;
    }
}
