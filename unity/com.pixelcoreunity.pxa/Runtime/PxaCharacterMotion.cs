using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>The three views a PXA character sheet draws (spec <c>views</c>).</summary>
    public enum PxaView { Front, Side, Back }

    /// <summary>Locomotion state of a walking character: which clip family plays.</summary>
    public enum PxaGait { Idle, Walk, Run }

    /// <summary>
    /// Pure helpers for a PXA character walking on a ground plane seen from the side with depth (an adventure or
    /// beat 'em up view: left / right along the ground, up / down into the picture). No state, no Unity objects, so the
    /// Playground sample's components stay thin and these rules are covered by EditMode tests.
    /// Positions are the character's pivot (the feet, an edge coordinate of the sheet) in world units.
    /// </summary>
    public static class PxaCharacterMotion
    {
        /// <summary>tan 22.5°: input within 22.5° of straight up / down shows the back / front view, the rest the side view
        /// (8 directions: the four diagonals walk in profile, as in most side-on games).</summary>
        public const float SideSlope = 0.41421356f;

        /// <summary>The view for a move input; <paramref name="current"/> when the input is inside the dead zone.</summary>
        public static PxaView ViewFor(Vector2 input, PxaView current, float deadZone = 0.1f)
        {
            float ax = Mathf.Abs(input.x), ay = Mathf.Abs(input.y);
            if (ax <= deadZone && ay <= deadZone) return current;
            if (ax > deadZone && ax >= ay * SideSlope) return PxaView.Side;
            return input.y > 0 ? PxaView.Back : PxaView.Front;
        }

        /// <summary>Whether the side view faces left. Sheets draw facing right (spec <c>facing.draw</c>), so left = a runtime
        /// flip (<c>facing.flip: "runtime"</c>). No horizontal input keeps the current facing.</summary>
        public static bool FacesLeft(Vector2 input, bool current, float deadZone = 0.1f)
        {
            if (input.x < -deadZone) return true;
            if (input.x > deadZone) return false;
            return current;
        }

        /// <summary>Sprite flip for a view: only the side view flips (front and back are drawn symmetric to the viewer).</summary>
        public static bool FlipX(PxaView view, bool facesLeft) => view == PxaView.Side && facesLeft;

        /// <summary>Idle inside the dead zone, else walk or run.</summary>
        public static PxaGait GaitFor(Vector2 input, bool run, float deadZone = 0.1f)
        {
            if (Mathf.Abs(input.x) <= deadZone && Mathf.Abs(input.y) <= deadZone) return PxaGait.Idle;
            return run ? PxaGait.Run : PxaGait.Walk;
        }

        /// <summary>
        /// Ground velocity (units / s) for a move input: each axis clamped to [−1, 1] but not normalised, so a diagonal
        /// keeps the full sideways speed the walk cycle was drawn for (no foot sliding in profile) and adds the slower
        /// depth speed (<paramref name="depthScale"/>: the ground plane is foreshortened).
        /// </summary>
        public static Vector2 Velocity(Vector2 input, PxaGait gait, float walkSpeed, float runSpeed, float depthScale)
        {
            if (gait == PxaGait.Idle) return Vector2.zero;
            float s = gait == PxaGait.Run ? runSpeed : walkSpeed;
            return new Vector2(Mathf.Clamp(input.x, -1, 1) * s, Mathf.Clamp(input.y, -1, 1) * s * depthScale);
        }

        /// <summary>
        /// Clip playback rate that keeps the feet planted: the side view follows the sideways speed, front and back the
        /// depth speed, relative to the speed the clip was drawn for. Clamped to [<paramref name="min"/>, 2].
        /// </summary>
        public static float PlaybackRate(PxaView view, Vector2 velocity, float clipSpeed, float depthScale, float min = 0.35f)
        {
            if (clipSpeed <= 0) return 1;
            float v = view == PxaView.Side ? Mathf.Abs(velocity.x) : Mathf.Abs(velocity.y) / Mathf.Max(1e-4f, depthScale);
            if (v <= 0) return 1;
            return Mathf.Clamp(v / clipSpeed, min, 2);
        }

        /// <summary>
        /// The velocity that keeps a step of <paramref name="dt"/> inside <paramref name="area"/> (the walkable ground):
        /// a component that would leave it is cut to reach the edge (or to walk back in from outside).
        /// </summary>
        public static Vector2 ClampVelocity(Vector2 position, Vector2 velocity, float dt, Rect area)
        {
            if (dt <= 0) return velocity;
            var next = position + velocity * dt;
            if (next.x < area.xMin) velocity.x = (area.xMin - position.x) / dt;
            else if (next.x > area.xMax) velocity.x = (area.xMax - position.x) / dt;
            if (next.y < area.yMin) velocity.y = (area.yMin - position.y) / dt;
            else if (next.y > area.yMax) velocity.y = (area.yMax - position.y) / dt;
            return velocity;
        }

        /// <summary>
        /// Idle when the walkable area stops the move (what is left after <see cref="ClampVelocity"/> is under 10 % of
        /// the wanted speed), so the character stands at the edge instead of walking on the spot.
        /// </summary>
        public static PxaGait GaitAfterClamp(PxaGait gait, Vector2 wanted, Vector2 clamped)
        {
            if (gait == PxaGait.Idle) return gait;
            return clamped.sqrMagnitude < wanted.sqrMagnitude * 0.01f ? PxaGait.Idle : gait;
        }

        /// <summary>
        /// The directions in which a body was stopped by something (a collider): per axis the sign of the commanded
        /// velocity when the body moved less than <paramref name="ratio"/> of it during the step, else 0.
        /// </summary>
        public static Vector2Int Blocked(Vector2 commanded, Vector2 moved, float ratio = 0.25f)
        {
            int Axis(float c, float m) => Mathf.Abs(c) > 1e-4f && m * Mathf.Sign(c) < ratio * Mathf.Abs(c) ? (int)Mathf.Sign(c) : 0;
            return new Vector2Int(Axis(commanded.x, moved.x), Axis(commanded.y, moved.y));
        }

        /// <summary>A velocity without its parts that push in a blocked direction (see <see cref="Blocked"/>).</summary>
        public static Vector2 WithoutBlocked(Vector2 velocity, Vector2Int blocked)
        {
            if (blocked.x != 0 && Mathf.Sign(velocity.x) == blocked.x) velocity.x = 0;
            if (blocked.y != 0 && Mathf.Sign(velocity.y) == blocked.y) velocity.y = 0;
            return velocity;
        }

        /// <summary>
        /// A following camera on the pixel grid without jitter: the target snapped minus the snapped lag (target − the
        /// smoothed camera). The target's place on screen is then the snapped lag, which stays put while the camera keeps
        /// pace (rounding the target and the camera each on their own flickers the target by a pixel as they cross pixel
        /// edges at different moments).
        /// </summary>
        public static Vector2 SnapFollow(Vector2 target, Vector2 camera, float pixelsPerUnit) =>
            Snap(target, pixelsPerUnit) - Snap(target - camera, pixelsPerUnit);

        /// <summary>A point clamped into a rectangle.</summary>
        public static Vector2 ClampPoint(Vector2 p, Rect area) =>
            new Vector2(Mathf.Clamp(p.x, area.xMin, area.xMax), Mathf.Clamp(p.y, area.yMin, area.yMax));

        /// <summary>
        /// Camera centre for a wanted centre: the view (half extents <paramref name="halfView"/>) stays inside
        /// <paramref name="bounds"/>; on an axis where the view is as large as the bounds or larger it is centred.
        /// </summary>
        public static Vector2 ClampCamera(Vector2 wanted, Vector2 halfView, Rect bounds)
        {
            float x = bounds.width <= halfView.x * 2 ? bounds.center.x : Mathf.Clamp(wanted.x, bounds.xMin + halfView.x, bounds.xMax - halfView.x);
            float y = bounds.height <= halfView.y * 2 ? bounds.center.y : Mathf.Clamp(wanted.y, bounds.yMin + halfView.y, bounds.yMax - halfView.y);
            return new Vector2(x, y);
        }

        /// <summary>Rounds to whole pixels (1 / <paramref name="pixelsPerUnit"/>), the same rounding as the scene parallax.</summary>
        public static Vector2 Snap(Vector2 v, float pixelsPerUnit)
        {
            if (pixelsPerUnit <= 0) return v;
            return new Vector2(Mathf.Round(v.x * pixelsPerUnit) / pixelsPerUnit, Mathf.Round(v.y * pixelsPerUnit) / pixelsPerUnit);
        }

        /// <summary>Sorting order for depth by the ground position: lower on screen (nearer) draws in front.</summary>
        public static int SortingOrderFor(float y, float pixelsPerUnit, int offset = 0) =>
            Mathf.Clamp(offset - Mathf.RoundToInt(y * pixelsPerUnit), short.MinValue, short.MaxValue);

        /// <summary>Phase (0..1) in a new clip that keeps the foot timing of the old one: contact moves to contact.</summary>
        public static float MapPhase(float phase, float fromContact, float toContact) => Frac(phase - fromContact + toContact);

        /// <summary>Whether the phase passed <paramref name="mark"/> going from <paramref name="previous"/> to
        /// <paramref name="current"/> (forward, wrapping at 1; at most one cycle per step).</summary>
        public static bool Crossed(float previous, float current, float mark)
        {
            previous = Frac(previous); current = Frac(current); mark = Frac(mark);
            if (current >= previous) return mark > previous && mark <= current;
            return mark > previous || mark <= current;   // wrapped
        }

        /// <summary>Fractional part in [0, 1).</summary>
        public static float Frac(float v)
        {
            v -= Mathf.Floor(v);
            return v >= 1 ? 0 : v;
        }
    }
}
