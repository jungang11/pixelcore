// SPDX-License-Identifier: MIT
using UnityEngine;

namespace PixelcoreUnity.Pxa.Samples
{
    [RequireComponent(typeof(Camera))]
    public sealed class PxaFirelight : MonoBehaviour
    {
        [SerializeField] GameObject fire;
        [SerializeField] GameObject accurate;
        [SerializeField] GameObject flat;

        void Update()
        {
            var view = GetComponent<Camera>();
            view.orthographicSize = Mathf.Max(4.5f, 8f / view.aspect);
        }

        void OnGUI()
        {
            if (GUI.Button(new Rect(12, 12, 104, 32), fire.activeSelf ? "Fire ON" : "Fire OFF"))
                fire.SetActive(!fire.activeSelf);

            if (GUI.Button(new Rect(122, 12, 124, 32), accurate.activeSelf ? "Normals ON" : "Normals OFF"))
            {
                // 두 광원의 차이는 Normal Map Quality뿐이다. 한 번에 하나만 켠다.
                bool useNormals = !accurate.activeSelf;
                flat.SetActive(!useNormals);
                accurate.SetActive(useNormals);
            }
        }
    }
}
