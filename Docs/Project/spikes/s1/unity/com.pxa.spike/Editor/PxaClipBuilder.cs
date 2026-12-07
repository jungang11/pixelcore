using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Pxa.Spike
{
    public static class PxaClipBuilder
    {
        public static void Build(string pngPath, PxaManifest m)
        {
            var sprites = AssetDatabase.LoadAllAssetsAtPath(pngPath).OfType<Sprite>().ToDictionary(s => s.name);
            var dir = Path.GetDirectoryName(pngPath).Replace('\\', '/');
            var binding = EditorCurveBinding.PPtrCurve("", typeof(SpriteRenderer), "m_Sprite");
            foreach (var a in m.animations)
            {
                var clipPath = $"{dir}/{m.asset.id}__{a.name}.anim";
                var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(clipPath);
                bool created = clip == null;
                if (created) clip = new AnimationClip();

                var keys = new System.Collections.Generic.List<ObjectReferenceKeyframe>();
                float t = 0;
                Sprite last = null;
                foreach (var f in a.frames)
                {
                    if (!sprites.TryGetValue(f.sprite, out var sp)) { Debug.LogWarning($"[PXA] missing sprite {f.sprite}"); continue; }
                    keys.Add(new ObjectReferenceKeyframe { time = t / a.fps, value = sp });
                    t += Mathf.Max(1, f.dur);
                    last = sp;
                }
                if (last != null) keys.Add(new ObjectReferenceKeyframe { time = t / a.fps, value = last }); // hold last frame

                clip.frameRate = a.fps;
                AnimationUtility.SetObjectReferenceCurve(clip, binding, keys.ToArray()); // replaces curve in place
                var st = AnimationUtility.GetAnimationClipSettings(clip);
                st.loopTime = a.loop;
                AnimationUtility.SetAnimationClipSettings(clip, st);

                if (created) AssetDatabase.CreateAsset(clip, clipPath);
                else { EditorUtility.SetDirty(clip); AssetDatabase.SaveAssetIfDirty(clip); }
                Debug.Log($"[PXA] clip {(created ? "created" : "updated")} {clipPath} keys={keys.Count}");
            }
        }
    }
}
