#!/usr/bin/env bash
# Full pod setup for the JP->KO cover localizer. Expects inmem_image_loader.py and vlm_server.py in /root.
# Progress: /root/setup.status (RUNNING / DONE / FAILED), details in /root/setup.log
set -euxo pipefail
trap 'echo FAILED > /root/setup.status' ERR
echo RUNNING > /root/setup.status
export PIP_ROOT_USER_ACTION=ignore
VLM_REPO=${VLM_REPO:-Qwen/Qwen3-VL-32B-Instruct}
cd /root
[ -d /root/venv ] || python3 -m venv --system-site-packages /root/venv
source /root/venv/bin/activate

# ComfyUI (latest release tag) — used for the optional generative erase
[ -d ComfyUI ] || git clone https://github.com/Comfy-Org/ComfyUI.git
cd ComfyUI && git fetch --tags && git checkout "$(git describe --tags "$(git rev-list --tags --max-count=1)")"
pip install -q -r requirements.txt
pip install -q -U "huggingface_hub[hf_xet]" accelerate
cp /root/inmem_image_loader.py custom_nodes/
python -c "import torch;print('torch',torch.__version__,torch.cuda.is_available(),torch.cuda.get_device_name())"

M=/root/ComfyUI/models
dl() { hf download "$1" "$2" --local-dir /root/hf_dl >/dev/null && mv "/root/hf_dl/$2" "$3/"; }
dl Comfy-Org/Qwen-Image-Edit_ComfyUI split_files/diffusion_models/qwen_image_edit_2511_fp8mixed.safetensors "$M/diffusion_models" &
dl Comfy-Org/Qwen-Image_ComfyUI split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors "$M/text_encoders" &
dl Comfy-Org/Qwen-Image_ComfyUI split_files/vae/qwen_image_vae.safetensors "$M/vae" &
dl lightx2v/Qwen-Image-Edit-2511-Lightning Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors "$M/loras" &
hf download "$VLM_REPO" --local-dir "/root/models/$(basename "$VLM_REPO")" >/dev/null &
curl -sfL -o /root/models/big-lama.pt --create-dirs \
  https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt &
for j in $(jobs -p); do wait "$j"; done
rm -rf /root/hf_dl
du -sh /root/models/* "$M"/diffusion_models "$M"/text_encoders

cd /root/ComfyUI
setsid nohup /root/venv/bin/python main.py --listen 127.0.0.1 --port 8188 --disable-metadata > /root/comfyui.log 2>&1 < /dev/null &
echo DONE > /root/setup.status
