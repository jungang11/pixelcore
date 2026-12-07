// S2 spike: plays a decomposed pixelcore scene. Static layers are SpriteRenderers in the scene; sheet layers get
// their cell sprites here (Sprite.Create from the sheet texture, not saved) and change per frame. 1 world unit = 1 px,
// origin = the frame's top-left, y down in the manifest -> y up in Unity.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace PxaS2
{
    [Serializable] public class S2Layer { public string id, type, file, blend; public float z, parallax; public int order, cols, padding, fps; public int[] rect, cell, frames, offs; }
    [Serializable] public class S2Manifest { public int[] size; public int fps, frames; public S2Layer[] layers; }

    [ExecuteAlways]
    public class S2Player : MonoBehaviour
    {
        public TextAsset manifest;
        public Texture2D[] sheets;
        public Camera cam;
        [Tooltip("Loop time in seconds (edit mode); play mode runs the clock")] public float time;

        S2Manifest m;
        Vector3 cam0;
        readonly Dictionary<string, Sprite[]> cells = new();
        readonly Dictionary<string, SpriteRenderer> renderers = new();

        void OnEnable() => Build();

        public void Build()
        {
            if (manifest == null) return;
            m = JsonUtility.FromJson<S2Manifest>(manifest.text);
            cells.Clear(); renderers.Clear();
            foreach (Transform c in transform) { var r = c.GetComponent<SpriteRenderer>(); if (r) renderers[c.name] = r; }
            if (cam) cam0 = cam.transform.position;
            foreach (var L in m.layers)
            {
                if (L.type != "sheet") continue;
                var tex = Array.Find(sheets, t => t && t.name + ".png" == L.file);
                if (!tex) { Debug.LogWarning($"S2: no texture {L.file}"); continue; }
                int n = 0; foreach (var k in L.frames) n = Math.Max(n, k + 1);
                int cw = L.cell[0], ch = L.cell[1], pad = L.padding;
                var arr = new Sprite[n];
                for (int k = 0; k < n; k++)
                {
                    int x = (k % L.cols) * (cw + pad), yTop = (k / L.cols) * (ch + pad);
                    arr[k] = Sprite.Create(tex, new Rect(x, tex.height - yTop - ch, cw, ch), new Vector2(0, 1), 1, 0, SpriteMeshType.FullRect);
                    arr[k].hideFlags = HideFlags.DontSave;
                    arr[k].name = $"{L.id}_{k}";
                }
                cells[L.id] = arr;
            }
            Apply(time);
        }

        void Update()
        {
            if (m == null) return;
            if (Application.isPlaying) time = Time.time % (m.frames / (float)m.fps);
            Apply(time);
        }

        /// <summary>Show loop time t. Frame f = floor(t * fps); a sheet at its own fps shows frames[f * fps_sheet / fps].</summary>
        public void Apply(float t)
        {
            if (m == null) return;
            int f = Mathf.FloorToInt(t * m.fps + 1e-3f) % m.frames;
            Vector3 dc = cam ? cam.transform.position - cam0 : Vector3.zero;
            foreach (var L in m.layers)
            {
                if (!renderers.TryGetValue(L.id, out var r)) continue;
                float x = L.rect[0], y = L.rect[1];
                if (L.type == "sheet" && cells.TryGetValue(L.id, out var arr))
                {
                    int i = (f * L.fps / m.fps) % L.frames.Length;
                    r.sprite = arr[L.frames[i]];
                    if (L.offs != null && L.offs.Length > 0) { x = L.offs[2 * f]; y = L.offs[2 * f + 1]; }
                }
                float k = 1f - L.parallax;   // parallax: a far layer follows the camera part of the way
                r.transform.localPosition = new Vector3(x + dc.x * k, -y + dc.y * k, 0);
            }
        }
    }
}
