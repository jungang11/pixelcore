using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// The form of a sheet for the 2D lights: <c>&lt;id&gt;__normal.png</c> beside <c>&lt;id&gt;.png</c> becomes its secondary texture
    /// <c>_NormalMap</c>. Sprites with a lit material then take light on the side that faces it.
    /// </summary>
    public static class PxaNormalMap
    {
        public const string Suffix = "__normal.png", Property = "_NormalMap";

        /// <summary>The sheet a normal map belongs to, or null when the path is none (or the sheet has no manifest).</summary>
        public static string SheetOf(string path)
        {
            if (!path.EndsWith(Suffix, StringComparison.OrdinalIgnoreCase)) return null;
            var png = path.Substring(0, path.Length - Suffix.Length) + ".png";
            var man = PxaManifest.ManifestPathFor(png);
            return File.Exists(man) && !PxaSceneManifest.IsSceneManifest(man) ? png : null;
        }

        /// <summary>From OnPreprocessTexture of the map itself.</summary>
        public static void Preprocess(TextureImporter ti)
        {
            ti.textureType = TextureImporterType.NormalMap;
            ti.convertToNormalmap = false;
            ti.filterMode = FilterMode.Point;
            ti.textureCompression = TextureImporterCompression.Uncompressed;
            ti.mipmapEnabled = false;
            ti.wrapMode = TextureWrapMode.Clamp;
            ti.npotScale = TextureImporterNPOTScale.None;
            ti.maxTextureSize = PxaManifest.MaxTextureSize;
        }

        /// <summary>Gives the sheet its map (or takes a lost one away). True when the sheet is being imported again because of it.</summary>
        public static bool Link(TextureImporter sheet, string png) => Link(sheet, png, true);

        internal static bool Link(TextureImporter sheet, string png, bool enabled)
        {
            var path = png.Substring(0, png.Length - 4) + Suffix;
            var map = enabled ? AssetDatabase.LoadAssetAtPath<Texture2D>(path) : null;
            var now = sheet.secondarySpriteTextures ?? Array.Empty<SecondarySpriteTexture>();
            var has = now.FirstOrDefault(t => t.name == Property);
            if (has.texture == map) return false;
            // a map somebody else has set stays when pxa has none
            if (map == null && has.texture != null && !string.Equals(AssetDatabase.GetAssetPath(has.texture), path, StringComparison.OrdinalIgnoreCase)) return false;
            var next = now.Where(t => t.name != Property).ToList();
            if (map != null) next.Add(new SecondarySpriteTexture { name = Property, texture = map });
            sheet.secondarySpriteTextures = next.ToArray();
            sheet.SaveAndReimport();
            return true;
        }
    }
}
