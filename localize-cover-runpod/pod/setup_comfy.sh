#!/usr/bin/env bash
# Pod-side setup: ComfyUI + Qwen-Image-Edit-2511 models. Logs to /root/setup.log
set -euxo pipefail
trap 'echo FAILED > /root/setup.status' ERR
echo RUNNING > /root/setup.status
export PIP_ROOT_USER_ACTION=ignore HF_HUB_ENABLE_HF_TRANSFER=0
cd /root
[ -d /root/venv ] || python3 -m venv --system-site-packages /root/venv
source /root/venv/bin/activate

# 1) ComfyUI latest release
if [ ! -d ComfyUI ]; then
  git clone https://github.com/Comfy-Org/ComfyUI.git
fi
cd ComfyUI
git fetch --tags
TAG=$(git describe --tags "$(git rev-list --tags --max-count=1)")
git checkout "$TAG"
echo "COMFY_TAG=$TAG"
pip install -q -r requirements.txt
pip install -q -U "huggingface_hub[hf_xet]"
python -c "import torch;print('torch',torch.__version__,torch.cuda.is_available())"

# 2) Models (parallel)
M=/root/ComfyUI/models
dl() { # repo path dest_dir
  hf download "$1" "$2" --local-dir /root/hf_dl >/dev/null
  mv "/root/hf_dl/$2" "$3/" || { echo FAILED > /root/setup.status; exit 1; }
}
dl Comfy-Org/Qwen-Image-Edit_ComfyUI split_files/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors "$M/diffusion_models" &
dl Comfy-Org/Qwen-Image_ComfyUI split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors "$M/text_encoders" &
dl Comfy-Org/Qwen-Image_ComfyUI split_files/vae/qwen_image_vae.safetensors "$M/vae" &
dl lightx2v/Qwen-Image-Edit-2511-Lightning Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors "$M/loras" &
wait
rm -rf /root/hf_dl
ls -la "$M/diffusion_models" "$M/text_encoders" "$M/vae" "$M/loras"

# 3) Launch ComfyUI detached from SSH session
cd /root/ComfyUI
setsid nohup /root/venv/bin/python main.py --listen 127.0.0.1 --port 8188 --disable-metadata > /root/comfyui.log 2>&1 < /dev/null &
echo "SETUP_DONE"
echo DONE > /root/setup.status
