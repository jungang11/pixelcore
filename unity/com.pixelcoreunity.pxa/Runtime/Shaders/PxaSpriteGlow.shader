// PXA scene glow (M5, D-28): the emissive px of a PXA scene, ADDED as HDR light (texture × tint × _Intensity), so a
// Bloom whose threshold is above 1 blooms these px and nothing else. Binary alpha (clip at 0.5) like every PXA texture.
// Built-in includes only (no URP include): it compiles in URP (2D and Universal renderers: no LightMode tag = the
// SRPDefaultUnlit pass) and in the built-in pipeline. The scene's baked px stay untouched: with _Intensity 0 or the
// renderer off nothing is added.
Shader "PXA/Sprite Glow"
{
    Properties
    {
        [PerRendererData] _MainTex ("Sprite", 2D) = "white" {}
        [HDR] _Color ("Tint", Color) = (1, 1, 1, 1)
        _Intensity ("Intensity (HDR multiplier)", Float) = 1
    }
    SubShader
    {
        Tags { "Queue" = "Transparent" "RenderType" = "Transparent" "IgnoreProjector" = "True" "PreviewType" = "Plane" "CanUseSpriteAtlas" = "True" }
        Cull Off ZWrite Off
        Blend One One
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            float4 _Color;
            float _Intensity;
            struct appdata { float4 vertex : POSITION; float4 color : COLOR; float2 uv : TEXCOORD0; };
            struct v2f { float4 pos : SV_POSITION; float4 color : COLOR; float2 uv : TEXCOORD0; };
            v2f vert (appdata v) { v2f o; o.pos = UnityObjectToClipPos(v.vertex); o.color = v.color; o.uv = v.uv; return o; }
            float4 frag (v2f i) : SV_Target
            {
                float4 c = tex2D(_MainTex, i.uv);
                clip(c.a - 0.5);
                return float4(c.rgb * _Color.rgb * i.color.rgb * i.color.a * _Intensity, 0);
            }
            ENDCG
        }
    }
}
