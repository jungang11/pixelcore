using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// Walks the player between <see cref="PxaMap"/>s in one Unity scene (no Build Settings entries, no scene loads):
    /// when the player's feet enter a map's exit zone, the screen fades to black, the map is swapped for the exit's
    /// target, the player is put at the target spawn facing into the map, the follow camera takes the new bounds and jumps
    /// to the player, and the screen fades back in. Input is held during the fade. Exits arm only after the player has
    /// stood outside every exit of the map (<see cref="PxaMapRules.Trigger"/>), so an arrival never bounces back.
    /// </summary>
    [DefaultExecutionOrder(-60)]   // before the follow camera (-50): a swap and its camera jump land in the same frame
    [AddComponentMenu("PXA/Samples/PXA Map Switcher")]
    public sealed class PxaMapSwitcher : MonoBehaviour
    {
        public List<PxaMap> maps = new List<PxaMap>();
        public string startMap;
        public string startSpawn;
        public PxaPlayerController player;
        public PxaFollowCamera follow;
        [Tooltip("The SortingGroup of the actors (player, props, standing characters); its order is set per map.")]
        public SortingGroup actors;
        [Tooltip("Seconds to fade out, and again to fade in (0 = cut).")]
        [Min(0)] public float fadeSeconds = 0.3f;
        public Color fadeColor = Color.black;

        public PxaMap Current { get; private set; }
        public bool Switching { get; private set; }

        bool m_Armed;
        SpriteRenderer m_Fade;

        void Start()
        {
            var first = Find(startMap);
            if (first == null && maps.Count > 0) first = maps[0];
            if (first != null) Enter(first, startSpawn);
        }

        void Update()
        {
            if (Switching || Current == null || player == null) return;
            int i = PxaMapRules.Trigger(Current.Zones, player.transform.position, ref m_Armed);
            if (i < 0) return;
            var exit = Current.exits[i];
            var to = Find(exit.toMap);
            if (to == null || to == Current) { m_Armed = false; return; }
            StartCoroutine(Go(to, exit.toSpawn));
        }

        public PxaMap Find(string id)
        {
            if (string.IsNullOrEmpty(id)) return null;
            foreach (var m in maps) if (m != null && m.id == id) return m;
            return null;
        }

        /// <summary>Goes to a map with the fade (ignored while a switch is running).</summary>
        public void GoTo(string mapId, string spawnId)
        {
            var to = Find(mapId);
            if (to != null && !Switching) StartCoroutine(Go(to, spawnId));
        }

        IEnumerator Go(PxaMap to, string spawnId)
        {
            Switching = true;
            bool wasScripted = player.scripted;
            var wasMove = player.scriptedMove;
            player.scripted = true;
            player.scriptedMove = Vector2.zero;
            yield return Fade(0, 1);
            Enter(to, spawnId);
            yield return null;   // the new map's components start (parallax, foreground edges) under the black frame
            yield return Fade(1, 0);
            player.scripted = wasScripted;
            player.scriptedMove = wasMove;
            Switching = false;
        }

        /// <summary>Shows a map at once (no fade): the others off, the player at the spawn, the camera there.</summary>
        public void Enter(PxaMap map, string spawnId)
        {
            // the others off first: two maps on at once would have two Global Light 2Ds for a moment
            foreach (var m in maps)
            {
                if (m == null || m == map) continue;
                m.gameObject.SetActive(false);
                if (m.actors != null) m.actors.SetActive(false);
            }
            map.gameObject.SetActive(true);
            if (map.actors != null) map.actors.SetActive(true);
            Current = map;
            m_Armed = false;
            if (actors != null) actors.sortingOrder = map.actorsOrder;
            if (follow != null) follow.bounds = map.cameraBounds;
            if (player != null)
            {
                player.walkArea = map.walkArea;
                var s = map.SpawnFor(spawnId);
                player.Teleport(s.position);
                player.Face(s.facesLeft);
            }
            if (follow != null) follow.SnapToTarget();
        }

        IEnumerator Fade(float from, float to)
        {
            var r = FadeRenderer();
            if (r == null) yield break;
            float t = 0;
            while (fadeSeconds > 0 && t < fadeSeconds)
            {
                Set(r, Mathf.Lerp(from, to, t / fadeSeconds));
                t += Time.unscaledDeltaTime;
                yield return null;
            }
            Set(r, to);
        }

        void Set(SpriteRenderer r, float a)
        {
            var c = fadeColor;
            c.a = a;
            r.color = c;
            r.enabled = a > 0;
        }

        /// <summary>A sprite over the whole view, on the camera, drawn after everything.</summary>
        SpriteRenderer FadeRenderer()
        {
            if (m_Fade != null) return m_Fade;
            if (follow == null) return null;
            var tex = new Texture2D(1, 1) { filterMode = FilterMode.Point };
            tex.SetPixel(0, 0, Color.white);
            tex.Apply();
            var go = new GameObject("Fade");
            go.transform.SetParent(follow.transform, false);
            go.transform.localPosition = new Vector3(0, 0, 1);
            var cam = follow.GetComponent<Camera>();
            float h = cam != null && cam.orthographic ? cam.orthographicSize * 2 : 20;
            go.transform.localScale = new Vector3(h * 4, h * 2, 1);   // wider than any aspect the window may have
            m_Fade = go.AddComponent<SpriteRenderer>();
            m_Fade.sprite = Sprite.Create(tex, new Rect(0, 0, 1, 1), new Vector2(0.5f, 0.5f), 1);
            m_Fade.sortingOrder = short.MaxValue;
            m_Fade.enabled = false;
            return m_Fade;
        }
    }
}
