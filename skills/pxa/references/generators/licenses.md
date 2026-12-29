# Release checklist for original artwork

PXA is MIT software. Models, adapters, reference art, online services and exported assets each have their own terms.
These pointers are a starting point for a release review. Recheck the actual file, revision and intended use.

1. Record the exact provider, model revision, file source, applicable terms, retrieval date and any adapters.
2. Check permission to run weights commercially, distribute weights and publish outputs separately.
   Retain notices and attribution when required. Avoid material with unclear provenance.
3. Check whether a hosted service may retain prompts or reference images. Upload only original material cleared for that service.
4. Use an original design. Review the final art for accidental character, logo or stylistic copying.

**EN review** Identify the exact files used and flag any missing license, attribution or distribution condition.
**KO 검토** 사용한 파일을 정확히 적고 라이선스·저작자 표시·배포 조건이 확인되지 않은 항목을 표시하세요.

## Primary sources

- [official] [Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) and
  [Comfy-Org repack](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B) list [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).
  Check the separate [FLUX non-commercial terms](https://github.com/black-forest-labs/flux2/blob/main/model_licenses/LICENSE-FLUX-NON-COMMERICAL)
  and [FLUX.1 dev](https://github.com/black-forest-labs/flux/blob/main/model_licenses/LICENSE-FLUX1-dev)
  before substituting other variants. A family name alone does not establish usage rights.
- [official] Other image models |
  [schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell) · [Qwen Image Edit](https://huggingface.co/Qwen/Qwen-Image-Edit-2511) ·
  [Z-Image](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) · [SDXL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md) ·
  [Stability terms](https://stability.ai/community-license-agreement)
- [official] Masks |
  [BiRefNet](https://huggingface.co/ZhengPeng7/BiRefNet) · [BEN2](https://huggingface.co/PramaLLC/BEN2) ·
  [RMBG 2.0](https://huggingface.co/briaai/RMBG-2.0) · [PXA matte sources](../extras.md)
- [official] Assistants |
  [Qwen3](https://huggingface.co/Qwen/Qwen3-8B) · [Phi](https://huggingface.co/microsoft/Phi-4-mini-instruct) ·
  [Gemma](https://ai.google.dev/gemma/terms) · [Llama](https://www.llama.com/llama3_1/license/)
- [official] Hosted services |
  [OpenAI](https://openai.com/policies/row-terms-of-use/) · [Gemini API](https://ai.google.dev/gemini-api/terms).
  Check the terms for your region, product and account.
- [community] Additional checkpoints and references outside the tested path |
  [Pony](https://huggingface.co/AstraliteHeart/pony-diffusion-v6-xl) ·
  [Illustrious](https://huggingface.co/OnomaAIResearch/Illustrious-xl-early-release-v0) ·
  [Fair AI Public License](https://freedevproject.org/faipl-1.0-sd/) ·
  [other Klein tutorial](https://docs.comfy.org/tutorials/flux/flux-3-klein).
  A tutorial is insufficient evidence of a model license. No unverified revenue threshold is assumed.
