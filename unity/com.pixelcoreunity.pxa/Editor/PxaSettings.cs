using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// Project-wide importer settings. Unity-only choices live here, never in the manifest (core/adapter split).
    /// The file is written only when someone changes a value in Project Settings &gt; Pixelcore for Unity (PXA).
    /// </summary>
    [FilePath("ProjectSettings/PixelcoreUnityPxaSettings.asset", FilePathAttribute.Location.ProjectFolder)]
    public sealed class PxaSettings : ScriptableSingleton<PxaSettings>
    {
        [Tooltip("Transform path from the Animator to the SpriteRenderer that the clips animate. Empty = the same GameObject.")]
        public string clipBindingPath = "";

        [Tooltip("Pixels per unit when a manifest has no texture.ppu.")]
        public float defaultPixelsPerUnit = 32;

        [Tooltip("Log a one-time hint about the unlit sprite material for assets whose shading is baked into the pixels.")]
        public bool lightingHint = true;

        public void SaveSettings() => Save(true);

        /// <summary>Custom dependency of sheets whose manifest has no texture.ppu (they use <see cref="defaultPixelsPerUnit"/>).</summary>
        public const string PpuDependency = "pxa/ppu";

        /// <summary>Re-registers the PPU custom dependency; sheets that use it reimport on the next refresh when it changed.</summary>
        public static void RegisterPpuDependency() =>
            AssetDatabase.RegisterCustomDependency(PpuDependency,
                Hash128.Compute(instance.defaultPixelsPerUnit.ToString("R", System.Globalization.CultureInfo.InvariantCulture)));
    }

    static class PxaSettingsProvider
    {
        [SettingsProvider]
        static SettingsProvider Create() =>
            new SettingsProvider("Project/Pixelcore for Unity (PXA)", SettingsScope.Project)
            {
                keywords = new HashSet<string> { "pxa", "pixelcore", "sprite", "clip", "binding" },
                guiHandler = _ =>
                {
                    var s = PxaSettings.instance;
                    EditorGUI.BeginChangeCheck();
                    var path = EditorGUILayout.TextField(new GUIContent("Clip binding path",
                        "Transform path from the Animator to the SpriteRenderer. Empty = same GameObject."), s.clipBindingPath);
                    var ppu = EditorGUILayout.FloatField(new GUIContent("Default pixels per unit",
                        "Used only when a manifest has no texture.ppu."), s.defaultPixelsPerUnit);
                    var hint = EditorGUILayout.Toggle(new GUIContent("Lighting hint",
                        "One-time Console hint for baked-lighting assets (unlit sprite material)."), s.lightingHint);
                    if (EditorGUI.EndChangeCheck())
                    {
                        s.clipBindingPath = (path ?? "").Trim().Trim('/');
                        s.defaultPixelsPerUnit = Mathf.Max(0.01f, ppu);
                        s.lightingHint = hint;
                        s.SaveSettings();
                        PxaSettings.RegisterPpuDependency();
                        EditorApplication.delayCall += () => AssetDatabase.Refresh();
                    }
                    EditorGUILayout.Space();
                    EditorGUILayout.HelpBox("Changes apply on the next import. Reimport to update existing sheets and clips.", MessageType.Info);
                    if (GUILayout.Button("Reimport all PXA sheets", GUILayout.Width(220))) EditorApplication.delayCall += PxaMenu.ReimportAll;
                },
            };
    }
}
