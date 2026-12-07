using System;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// One AnimationClip per manifest animation (= sheet row). Existing clips are found by asset label, never by a
    /// path derived from the PNG (S1-e), and updated in place so Animator references survive (07 §10).
    /// Identity: labels <c>pxa</c>, <c>pxa.tex.&lt;png guid&gt;</c>, <c>pxa.asset.&lt;asset id&gt;</c>, <c>pxa.clip.&lt;clip&gt;</c>,
    /// plus the clip's own GUID and the binding path PXA wrote, in the .anim importer userData. A duplicated .anim
    /// keeps the labels and userData of its source but gets a new GUID, so it is recognised as a copy and left alone.
    /// </summary>
    public static class PxaClipBuilder
    {
        public const string Label = "pxa";
        const string TexPrefix = "pxa.tex.", AssetPrefix = "pxa.asset.", ClipPrefix = "pxa.clip.";
        const string UserDataPrefix = "pxa;guid=";

        public static string TextureLabel(string pngGuid) => TexPrefix + pngGuid;
        public static string AssetLabel(string assetId) => AssetPrefix + assetId;
        public static string ClipLabel(string clip) => ClipPrefix + clip;

        public struct Result
        {
            public int Created, Updated, Unchanged, Deferred, Skipped;
            public List<string> Copies;
        }

        // ---- clip identity in the .anim importer userData --------------------------------------------------------

        /// <summary>"pxa;guid=&lt;own guid&gt;;path=&lt;escaped binding path&gt;" (no spaces: the .meta writer folds at spaces).</summary>
        public static string ClipUserData(string ownGuid, string bindingPath) =>
            UserDataPrefix + ownGuid + ";path=" + Uri.EscapeDataString(bindingPath ?? "");

        /// <summary>Parses the clip userData; false when it was not written by PXA.</summary>
        public static bool TryParseClipUserData(string userData, out string guid, out string bindingPath)
        {
            guid = bindingPath = null;
            if (string.IsNullOrEmpty(userData) || !userData.StartsWith(UserDataPrefix, StringComparison.Ordinal)) return false;
            int semi = userData.IndexOf(";path=", UserDataPrefix.Length, StringComparison.Ordinal);
            if (semi < 0) return false;
            guid = userData.Substring(UserDataPrefix.Length, semi - UserDataPrefix.Length);
            bindingPath = Uri.UnescapeDataString(userData.Substring(semi + 6));
            return true;
        }

        sealed class Candidate
        {
            public string Path, Guid, Clip, TexGuid, AssetId, RecordedPath;
            public bool HasIdentity, IsCopy;
        }

        static Candidate Describe(string guid)
        {
            var c = new Candidate { Guid = guid, Path = AssetDatabase.GUIDToAssetPath(guid) };
            if (string.IsNullOrEmpty(c.Path) || !c.Path.EndsWith(".anim", StringComparison.OrdinalIgnoreCase)) return null;
            foreach (var l in AssetDatabase.GetLabels(new GUID(guid)))
            {
                if (l.StartsWith(ClipPrefix, StringComparison.Ordinal)) c.Clip = l.Substring(ClipPrefix.Length);
                else if (l.StartsWith(TexPrefix, StringComparison.Ordinal)) c.TexGuid = l.Substring(TexPrefix.Length);
                else if (l.StartsWith(AssetPrefix, StringComparison.Ordinal)) c.AssetId = l.Substring(AssetPrefix.Length);
            }
            if (c.Clip == null) return null;
            var imp = AssetImporter.GetAtPath(c.Path);
            if (imp != null && TryParseClipUserData(imp.userData, out var recorded, out var path))
            {
                c.HasIdentity = true;
                c.IsCopy = recorded != guid;
                c.RecordedPath = path;
            }
            return c;
        }

        static string CanonicalPath(string dir, string assetId, string clip) => $"{dir}/{assetId}__{clip}.anim";

        /// <summary>
        /// Existing clips of one sheet by clip name. Copies (recorded GUID ≠ own GUID) are never returned. When several
        /// non-copies share a clip name, the canonical path wins, then ordinal path order. Clips of a deleted texture
        /// (texture label GUID no longer resolves) with the same asset id are adopted (delete + re-add of the PNG).
        /// </summary>
        public static Dictionary<string, string> FindClips(string pngPath, string assetId, List<string> copies = null)
        {
            string pngGuid = AssetDatabase.AssetPathToGUID(pngPath);
            string dir = pngPath.Substring(0, pngPath.LastIndexOf('/'));
            var chosen = new Dictionary<string, Candidate>(StringComparer.Ordinal);

            void Consider(Candidate c)
            {
                if (c == null) return;
                if (c.IsCopy) { copies?.Add(c.Path); return; }
                if (!chosen.TryGetValue(c.Clip, out var cur)) { chosen[c.Clip] = c; return; }
                string canon = assetId != null ? CanonicalPath(dir, assetId, c.Clip) : null;
                bool cIsCanon = c.Path == canon, curIsCanon = cur.Path == canon;
                bool cWins = cIsCanon != curIsCanon ? cIsCanon : string.CompareOrdinal(c.Path, cur.Path) < 0;
                copies?.Add(cWins ? cur.Path : c.Path);
                if (cWins) chosen[c.Clip] = c;
            }

            foreach (var g in AssetDatabase.FindAssets("l:" + TextureLabel(pngGuid)))
            {
                var c = Describe(g);
                if (c != null && c.TexGuid == pngGuid) Consider(c);   // FindAssets may match labels by prefix
            }
            if (assetId != null)
                foreach (var g in AssetDatabase.FindAssets("l:" + AssetLabel(assetId)))
                {
                    var c = Describe(g);
                    if (c == null || c.AssetId != assetId || c.TexGuid == pngGuid || chosen.ContainsKey(c.Clip)) continue;
                    if (c.TexGuid != null && TextureExists(c.TexGuid)) continue;   // belongs to a live sheet
                    Consider(c);
                }

            var map = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var kv in chosen) map[kv.Key] = kv.Value.Path;
            return map;
        }

        /// <summary>GUIDToAssetPath can still answer for a just-deleted asset, so the file and the reverse lookup are checked too.</summary>
        static bool TextureExists(string guid)
        {
            var p = AssetDatabase.GUIDToAssetPath(guid);
            return !string.IsNullOrEmpty(p) && System.IO.File.Exists(p) && AssetDatabase.AssetPathToGUID(p) == guid;
        }

        // ---- build --------------------------------------------------------------------------------------------------

        public static Result Build(string pngPath, PxaManifest m, PxaSettings settings)
        {
            var r = new Result { Copies = new List<string>() };
            if (m.Animations.Length == 0) return r;
            string pngGuid = AssetDatabase.AssetPathToGUID(pngPath);
            string dir = pngPath.Substring(0, pngPath.LastIndexOf('/'));
            var sprites = new Dictionary<string, Sprite>(StringComparer.Ordinal);
            foreach (var o in AssetDatabase.LoadAllAssetsAtPath(pngPath))
                if (o is Sprite sp) sprites[sp.name] = sp;

            var existing = FindClips(pngPath, m.AssetId, r.Copies);
            string bindingPath = settings.clipBindingPath ?? "";
            var binding = EditorCurveBinding.PPtrCurve(bindingPath, typeof(SpriteRenderer), "m_Sprite");

            foreach (var a in m.Animations)
            {
                var keys = Keys(a, sprites);
                if (keys == null) { r.Deferred++; continue; }   // sprites not loaded yet

                string[] labels = { Label, TextureLabel(pngGuid), AssetLabel(m.AssetId), ClipLabel(a.Clip) };
                if (existing.TryGetValue(a.Clip, out var clipPath))
                {
                    var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(clipPath);
                    if (clip == null) { r.Deferred++; continue; }   // labelled but not loadable yet (Library rebuild order)
                    var imp = AssetImporter.GetAtPath(clipPath);
                    TryParseClipUserData(imp != null ? imp.userData : null, out _, out var recordedPath);
                    if (Same(clip, binding, keys, a, recordedPath)) r.Unchanged++;
                    else
                    {
                        Fill(clip, binding, keys, a, recordedPath);
                        EditorUtility.SetDirty(clip);
                        AssetDatabase.SaveAssetIfDirty(clip);
                        r.Updated++;
                    }
                    EnsureIdentity(clip, clipPath, labels, bindingPath);
                    continue;
                }

                string path = CanonicalPath(dir, m.AssetId, a.Clip);
                if (System.IO.File.Exists(path))
                {
                    // Something is there that is not identified as this sheet's clip. Never write "<name> 1.anim".
                    var other = AssetDatabase.LoadMainAssetAtPath(path);
                    if (other == null) r.Deferred++;
                    else
                    {
                        r.Skipped++;
                        PxaLog.WarnOnce("occupied|" + path,
                            $"{pngPath}: clip \"{a.Clip}\" not written: {path} already exists and is not a PXA clip of this sheet. " +
                            "Move or rename that asset, then reimport the PNG.", path);
                    }
                    continue;
                }
                var created = new AnimationClip { frameRate = a.Fps };
                Fill(created, binding, keys, a, null);
                AssetDatabase.CreateAsset(created, path);
                EnsureIdentity(created, path, labels, bindingPath);
                r.Created++;
            }
            return r;
        }

        static void EnsureIdentity(AnimationClip clip, string path, string[] labels, string bindingPath)
        {
            var cur = AssetDatabase.GetLabels(clip);
            bool labelsOk = cur.Length == labels.Length;
            if (labelsOk)
                foreach (var l in labels)
                    if (Array.IndexOf(cur, l) < 0) { labelsOk = false; break; }
            if (!labelsOk) AssetDatabase.SetLabels(clip, labels);

            var imp = AssetImporter.GetAtPath(path);
            string ud = ClipUserData(AssetDatabase.AssetPathToGUID(path), bindingPath);
            if (imp != null && imp.userData != ud)
            {
                imp.userData = ud;
                imp.SaveAndReimport();
            }
        }

        /// <summary>
        /// Key i at (sum of dur before i) / fps. Unity shows the last sprite key for one frame (clip length = last key
        /// time + 1/frameRate), so a closing key is added only when the last frame holds longer (dur &gt; 1). Length is
        /// always sum(dur) / fps, which keeps loops seamless.
        /// </summary>
        public static ObjectReferenceKeyframe[] Keys(PxaAnimInfo a, Dictionary<string, Sprite> sprites)
        {
            int n = a.Frames.Length, lastDur = a.Frames[n - 1].Dur;
            var keys = new ObjectReferenceKeyframe[lastDur > 1 ? n + 1 : n];
            int t = 0;
            Sprite last = null;
            for (int i = 0; i < n; i++)
            {
                if (!sprites.TryGetValue(a.Frames[i].Sprite, out var sp)) return null;
                keys[i] = new ObjectReferenceKeyframe { time = t / a.Fps, value = sp };
                t += a.Frames[i].Dur;
                last = sp;
            }
            if (lastDur > 1) keys[n] = new ObjectReferenceKeyframe { time = (t - 1) / a.Fps, value = last };
            return keys;
        }

        static EditorCurveBinding SpriteBinding(string path) => EditorCurveBinding.PPtrCurve(path, typeof(SpriteRenderer), "m_Sprite");

        static void Fill(AnimationClip clip, EditorCurveBinding binding, ObjectReferenceKeyframe[] keys, PxaAnimInfo a, string recordedPath)
        {
            // Only the curve PXA wrote before (binding path setting changed) goes; user curves on other paths stay.
            if (recordedPath != null && recordedPath != binding.path)
                AnimationUtility.SetObjectReferenceCurve(clip, SpriteBinding(recordedPath), null);
            clip.frameRate = a.Fps;
            AnimationUtility.SetObjectReferenceCurve(clip, binding, keys);
            var st = AnimationUtility.GetAnimationClipSettings(clip);
            st.loopTime = a.Loop;
            AnimationUtility.SetAnimationClipSettings(clip, st);
        }

        static bool Same(AnimationClip clip, EditorCurveBinding binding, ObjectReferenceKeyframe[] keys, PxaAnimInfo a, string recordedPath)
        {
            if (recordedPath != null && recordedPath != binding.path && AnimationUtility.GetObjectReferenceCurve(clip, SpriteBinding(recordedPath)) != null)
                return false;
            if (!Mathf.Approximately(clip.frameRate, a.Fps)) return false;
            if (AnimationUtility.GetAnimationClipSettings(clip).loopTime != a.Loop) return false;
            var cur = AnimationUtility.GetObjectReferenceCurve(clip, binding);
            if (cur == null || cur.Length != keys.Length) return false;
            for (int i = 0; i < keys.Length; i++)
                if (Math.Abs(cur[i].time - keys[i].time) > 1e-5f || cur[i].value != keys[i].value) return false;
            return true;
        }
    }
}
