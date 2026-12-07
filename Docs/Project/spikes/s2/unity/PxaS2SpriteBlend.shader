// S2 spike: one sprite shader for the three blend modes of a decomposed pixelcore scene (alpha / add / multiply).
// URP 17.3 ships Sprite-Unlit-Default (alpha) only. No LightMode tag: the 2D renderer draws it as SRPDefaultUnlit.
// PXA_S2_GAMMA (global keyword): output the texture's stored sRGB bytes, so blending runs on sRGB values (needs a
// non-sRGB target); without it the project's Linear colour space blends in linear.
Shader "PxaS2/SpriteBlend"
{
    Properties
    {
        [PerRendererData] _MainTex ("Texture", 2D) = "white" {}
        [Enum(UnityEngine.Rendering.BlendMode)] _Src ("Src", Float) = 5
        [Enum(UnityEngine.Rendering.BlendMode)] _Dst ("Dst", Float) = 10
    }
    SubShader
    {
        Tags { "Queue" = "Transparent" "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "IgnoreProjector" = "True" }
        Cull Off ZWrite Off ZTest Always
        Blend [_Src] [_Dst]
        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ PXA_S2_GAMMA
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Color.hlsl"
            TEXTURE2D(_MainTex); SAMPLER(sampler_MainTex);
            struct Attributes { float4 positionOS : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float2 uv : TEXCOORD0; };
            Varyings vert (Attributes i) { Varyings o; o.positionCS = TransformObjectToHClip(i.positionOS.xyz); o.uv = i.uv; return o; }
            half4 frag (Varyings i) : SV_Target
            {
                half4 c = SAMPLE_TEXTURE2D(_MainTex, sampler_MainTex, i.uv);
                clip(c.a - 0.5);
            #ifdef PXA_S2_GAMMA
                c.rgb = LinearToSRGB(c.rgb);
            #endif
                return c;
            }
            ENDHLSL
        }
    }
}
