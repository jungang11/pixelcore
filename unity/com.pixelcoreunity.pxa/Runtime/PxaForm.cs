#if PXA_URP
using System.Reflection;
using UnityEngine.Rendering.Universal;

namespace PixelcoreUnity.Pxa
{
    /// <summary>
    /// Lights that model a figure: a Light2D reads the normal maps of lit sprites only when its quality is set, and URP lets that be
    /// set in the Inspector alone. This does it for lights made at run time.
    /// </summary>
    public static class PxaForm
    {
        const BindingFlags Own = BindingFlags.Instance | BindingFlags.NonPublic;
        static readonly FieldInfo s_Quality = typeof(Light2D).GetField("m_NormalMapQuality", Own), s_Distance = typeof(Light2D).GetField("m_NormalMapDistance", Own);

        /// <summary>False when this version of URP has other names for the fields (the light then stays flat).</summary>
        public static bool Supported => s_Quality != null && s_Distance != null;

        /// <param name="distance">Height of the light over the picture (units): near 0 = only edges that face it, 3 and more = soft.</param>
        public static void Use(Light2D light, float distance)
        {
            if (light == null || !Supported) return;
            s_Quality.SetValue(light, Light2D.NormalMapQuality.Accurate);
            s_Distance.SetValue(light, distance);
        }
    }
}
#endif
