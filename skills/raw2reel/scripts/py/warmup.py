"""Download and check every model once (setup runs this), so the first real video does not stall on downloads.
usage: warmup.py [--clap]"""
import sys

from common import fetch, log

log('YuNet face detector ...'); fetch('yunet')
log('SAM 2.1 small ...')
from huggingface_hub import hf_hub_download
hf_hub_download('facebook/sam2.1-hiera-small', 'sam2.1_hiera_small.pt', revision='ee5bba1d82bb8749febdf90f45e84b687142ba03')
log('BEN2 ...')
from ben import REPO, REV
hf_hub_download(REPO, 'BEN2_Base.pth', revision=REV)
log('Whisper small (local speech to text) ...')
import os
from common import HOME
from faster_whisper import WhisperModel
WhisperModel(os.environ.get('R2R_WHISPER', 'small'), device='cpu', compute_type='int8', download_root=os.path.join(HOME, 'models', 'whisper'))
if '--clap' in sys.argv:
    log('CLAP (sound search) ...')
    from transformers import ClapModel, ClapProcessor
    ClapModel.from_pretrained('laion/larger_clap_general', revision='ada0c23a36c4e8582805bb38fec3905903f18b41')
    ClapProcessor.from_pretrained('laion/larger_clap_general', revision='ada0c23a36c4e8582805bb38fec3905903f18b41')
import torch, cv2, sam2, ben2, librosa  # noqa: F401
dev = 'mps' if torch.backends.mps.is_available() else 'cuda' if torch.cuda.is_available() else 'cpu'
log(f'ok: torch {torch.__version__} on {dev}, opencv {cv2.__version__}, librosa {librosa.__version__}')
