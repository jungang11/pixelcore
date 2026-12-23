using System;
using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    /// <summary>
    /// One walkable map of a multi-map scene (the Playground village): a PXA scene prefab instance with the ground the
    /// player may walk on, the camera's bounds, named spawn points and exits to other maps. All maps sit at the world
    /// origin; <see cref="PxaMapSwitcher"/> keeps one active. Everything that belongs to the map (its scene, its Global
    /// Light 2D, the foreground edge fix) is a child and goes on and off with it; its standing characters live under the
    /// shared actors group (so they sort with the player) in <see cref="actors"/>.
    /// </summary>
    [AddComponentMenu("PXA/Samples/PXA Map")]
    public sealed class PxaMap : MonoBehaviour
    {
        [Serializable]
        public struct Spawn
        {
            public string id;
            [Tooltip("The feet, world units.")]
            public Vector2 position;
            public bool facesLeft;
        }

        [Serializable]
        public struct Exit
        {
            [Tooltip("Where the feet trigger the exit (world units), usually the last few pixels of the walk area at an edge.")]
            public Rect zone;
            [Tooltip("The PxaMap id to go to.")]
            public string toMap;
            [Tooltip("The spawn id there.")]
            public string toSpawn;
        }

        public string id;
        [Tooltip("Where the feet may go (world units).")]
        public Rect walkArea;
        [Tooltip("What the camera may show (world units): the scene's walkable plane.")]
        public Rect cameraBounds;
        [Tooltip("Order of the shared actors SortingGroup on this map: between the scene's playfield layers and its foreground.")]
        public int actorsOrder = 175;
        [Tooltip("This map's standing characters (a child of the shared actors group), on only while the map is.")]
        public GameObject actors;
        public List<Spawn> spawns = new List<Spawn>();
        public List<Exit> exits = new List<Exit>();

        readonly List<Rect> m_Zones = new List<Rect>();

        /// <summary>The exit zones, in <see cref="exits"/> order.</summary>
        public IReadOnlyList<Rect> Zones
        {
            get
            {
                m_Zones.Clear();
                foreach (var e in exits) m_Zones.Add(e.zone);
                return m_Zones;
            }
        }

        /// <summary>The spawn with this id; else the first one; else the walk area's centre.</summary>
        public Spawn SpawnFor(string spawnId)
        {
            foreach (var s in spawns) if (s.id == spawnId) return s;
            return spawns.Count > 0 ? spawns[0] : new Spawn { id = "", position = walkArea.center };
        }
    }
}
