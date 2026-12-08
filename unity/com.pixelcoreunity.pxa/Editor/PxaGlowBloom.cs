#if PXA_URP
using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// Opt-in bloom for PXA scene glow (M5, D-28; 07 §13.3). Creates a URP Volume Profile asset with one Bloom whose
    /// threshold (1.5, gamma) is above every LDR px: the baked scene (at most 1.0) never blooms, only the glow sprites
    /// (PXA/Sprite Glow adds HDR light, PxaSceneLights.glowIntensity) do. Writes nothing to ProjectSettings or the
    /// pipeline asset. To use it: a Global Volume with this profile, and on the camera Post Processing on and HDR on
    /// (the pipeline asset must allow HDR). HDR changes the exact colours a little (R11G11B10 buffer: 1-unit shifts,
    /// D-27); with the glow off keep the camera HDR off for byte-exact pixels.
    /// </summary>
    public static class PxaGlowBloom
    {
        /// <summary>Threshold in gamma space: above 1 + its soft knee for every LDR px (URP: knee = threshold / 2 in linear).</summary>
        public const float Threshold = 1.5f;
        public const float Intensity = 1f, Scatter = 0.7f;

        /// <summary>Creates the profile at <paramref name="path"/> (Assets/…/name.asset, unique). Returns its path.</summary>
        public static string CreateProfile(string path)
        {
            path = AssetDatabase.GenerateUniqueAssetPath(path);
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, path);
            var bloom = profile.Add<Bloom>(true);
            bloom.name = "Bloom";
            bloom.threshold.Override(Threshold);
            bloom.intensity.Override(Intensity);
            bloom.scatter.Override(Scatter);
            bloom.highQualityFiltering.Override(true);
            AssetDatabase.AddObjectToAsset(bloom, profile);
            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            return path;
        }

        /// <summary>
        /// The PXA output folder (e.g. Assets/Art/PXA): outputs live in &lt;out&gt;/&lt;asset id&gt;/, so the most common parent of
        /// the folders that hold PXA clips / scene prefabs (label "pxa"). Assets when there are none.
        /// </summary>
        public static string OutputFolder()
        {
            var count = new System.Collections.Generic.Dictionary<string, int>();
            string best = "Assets";
            int most = 0;
            foreach (var guid in AssetDatabase.FindAssets("l:" + PxaSceneImport.Label))
            {
                var dir = Path.GetDirectoryName(AssetDatabase.GUIDToAssetPath(guid))?.Replace('\\', '/');
                var parent = string.IsNullOrEmpty(dir) ? null : Path.GetDirectoryName(dir)?.Replace('\\', '/');
                if (string.IsNullOrEmpty(parent) || !parent.StartsWith("Assets", System.StringComparison.Ordinal)) continue;
                count.TryGetValue(parent, out int n);
                count[parent] = ++n;
                if (n > most) { most = n; best = parent; }
            }
            return best;
        }

        [MenuItem("Assets/Create/PXA/Glow Bloom Profile", false, 300)]
        static void Create()
        {
            // the folder selected in the Project window, else the PXA output folder
            string folder = OutputFolder();
            var sel = Selection.activeObject != null ? AssetDatabase.GetAssetPath(Selection.activeObject) : null;
            if (!string.IsNullOrEmpty(sel)) folder = AssetDatabase.IsValidFolder(sel) ? sel : Path.GetDirectoryName(sel).Replace('\\', '/');
            var p = CreateProfile(folder + "/PxaGlowBloom.asset");
            Selection.activeObject = AssetDatabase.LoadAssetAtPath<VolumeProfile>(p);
            Debug.Log($"[PXA] {p}: Bloom threshold {Threshold} (only PXA glow blooms). Add a Global Volume with it, and turn on Post Processing and HDR on the camera.");
        }
    }
}
#endif
