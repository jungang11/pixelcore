using UnityEngine;

namespace PixelcoreUnity.Pxa
{
    /// <summary>Pure rules of the action sample (jump, slide, reach of a blow): no scene, tested on their own.</summary>
    public static class PxaActionRules
    {
        /// <summary>One step of a jump: height above the ground and vertical speed after <paramref name="dt"/>; landed when it comes back to 0.</summary>
        public static bool Fall(ref float height, ref float speed, float gravity, float dt)
        {
            height += speed * dt - 0.5f * gravity * dt * dt;
            speed -= gravity * dt;
            if (height > 0 || speed > 0) return false;
            height = 0;
            speed = 0;
            return true;
        }

        /// <summary>Slashes that one jump allows.</summary>
        public const int AirBlows = 2;

        /// <summary>
        /// Vertical speed after an air slash that connects with the air: the first of a jump holds the body up for a moment, the next do not.
        /// (With a lift for each, somebody who keeps the attack key going never comes down.)
        /// </summary>
        public static float AirLift(float speed, int blowsBefore, float lift) => blowsBefore == 0 ? Mathf.Max(speed, lift) : speed;

        /// <summary>A speed that dies away: the same loss per second at every frame rate.</summary>
        public static float Slide(float speed, float drag, float dt) => speed * Mathf.Exp(-drag * dt);

        /// <summary>Is <paramref name="target"/> in front of a blow from <paramref name="at"/> (feet positions, world units)?</summary>
        public static bool Reaches(Vector2 at, bool facesLeft, Vector2 target, float reach, float depth)
        {
            float ahead = (target.x - at.x) * (facesLeft ? -1 : 1);
            return ahead >= -0.35f && ahead <= reach && Mathf.Abs(target.y - at.y) <= depth;
        }

        /// <summary>A press is still wanted this long after it was made (a key pressed a moment early is not lost).</summary>
        public static bool Buffered(float pressedAt, float now, float window) => now - pressedAt <= window && now >= pressedAt;

        /// <summary>Whole-pixel camera shake: alternates sides and dies away; zero when it is over.</summary>
        public static Vector2 Shake(float age, float seconds, float pixels, float pixelsPerUnit)
        {
            if (seconds <= 0 || age >= seconds || age < 0) return Vector2.zero;
            float a = Mathf.Ceil(pixels * (1 - age / seconds));
            int n = Mathf.FloorToInt(age * 40);
            return new Vector2((n & 1) == 0 ? a : -a, (n & 2) == 0 ? Mathf.Floor(a * 0.5f) : -Mathf.Floor(a * 0.5f)) / pixelsPerUnit;
        }
    }
}
