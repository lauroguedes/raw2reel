"""BEN2 (Background Erase Network) still cut-outs: hair and soft edges in one pass.
Python use: from ben import load, cutout; m = load(); rgba = cutout(m, pil_image)"""
from common import device

REPO, REV = 'PramaLLC/BEN2', 'e48a20765fb421d19dcdb0bf3cc61e802ca5ec8f'   # pinned Hugging Face commit


def load():
    from ben2 import BEN_Base
    from huggingface_hub import hf_hub_download
    ck = hf_hub_download(REPO, 'BEN2_Base.pth', revision=REV)
    m = BEN_Base().to(device()).eval()
    m.loadcheckpoints(ck)
    return m


def cutout(m, im, refine=False):
    import torch
    with torch.inference_mode():
        out = m.inference(im.convert('RGB'), refine_foreground=refine)
    out = out.convert('RGBA')
    return out.resize(im.size) if out.size != im.size else out
