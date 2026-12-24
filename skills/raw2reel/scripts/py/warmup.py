"""Download and check every model once (setup runs this), so the first real video does not stall on downloads.
usage: warmup.py [--light] [--clap]   light = only what runs without PyTorch"""
import sys

from common import fetch, log

light = '--light' in sys.argv
log('YuNet face detector ...'); fetch('yunet')
log('Robust Video Matting ...'); fetch('rvm')
if not light:
    log('SAM 2.1 small ...')
    from huggingface_hub import hf_hub_download
    hf_hub_download('facebook/sam2.1-hiera-small', 'sam2.1_hiera_small.pt', revision='ee5bba1d82bb8749febdf90f45e84b687142ba03')
    log('BEN2 ...')
    from ben import REPO, REV
    hf_hub_download(REPO, 'BEN2_Base.pth', revision=REV)
log('Whisper small (local speech to text) ...')
import os
import shutil
from common import HOME
from faster_whisper import WhisperModel
try:
    WhisperModel(os.environ.get('R2R_WHISPER', 'small'), device='cpu', compute_type='int8', download_root=os.path.join(HOME, 'models', 'whisper'))
except Exception as e:
    if not light:
        raise
    shutil.rmtree(os.path.join(HOME, 'models', 'whisper'), ignore_errors=True)
    log(f'note: Whisper could not be downloaded ({type(e).__name__}); transcribe with Scribe or your script (--engine align), or run setup again online')
if '--clap' in sys.argv:
    log('CLAP (sound search) ...')
    from transformers import ClapModel, ClapProcessor
    ClapModel.from_pretrained('laion/larger_clap_general', revision='ada0c23a36c4e8582805bb38fec3905903f18b41')
    ClapProcessor.from_pretrained('laion/larger_clap_general', revision='ada0c23a36c4e8582805bb38fec3905903f18b41')
import cv2, librosa, onnxruntime  # noqa: F401
if light:
    log(f'ok: opencv {cv2.__version__}, onnxruntime {onnxruntime.__version__}, librosa {librosa.__version__}')
else:
    import torch, sam2, ben2  # noqa: F401
    dev = 'mps' if torch.backends.mps.is_available() else 'cuda' if torch.cuda.is_available() else 'cpu'
    log(f'ok: torch {torch.__version__} on {dev}, opencv {cv2.__version__}, librosa {librosa.__version__}')
