using System.Collections.Generic;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>The editor's unsaved edits, as an object so that Undo / Redo cover them.</summary>
    public sealed class PxaLayoutSession : ScriptableObject
    {
        public List<PxaPlanDocument.Edit> edits = new List<PxaPlanDocument.Edit>();
        public string selected = "";
    }
}
