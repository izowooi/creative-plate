#!/usr/bin/env bash
# Lean setup for text-region detection / analysis: Qwen3-VL-32B-Instruct + LaMa only (no ComfyUI, no Thinking).
# ~10 min, ~65GB disk (120GB container disk is enough). Expects vlm_server.py in /root.
# torch is upgraded on purpose: with the image's torch 2.9.1 generation was CPU-bound (GPU ~25%, 3-5 min per
# cover); with the current torch it is ~50 s per cover. torchvision is required by the Qwen3-VL processor.
set -euxo pipefail
trap 'echo FAILED > /root/setup.status' ERR
echo RUNNING > /root/setup.status
export PIP_ROOT_USER_ACTION=ignore
cd /root
[ -d /root/venv ] || python3 -m venv --system-site-packages /root/venv
source /root/venv/bin/activate
pip install -q -U torch torchvision
pip install -q -U "huggingface_hub[hf_xet]" accelerate transformers pillow numpy
python -c "import torch,transformers;print('torch',torch.__version__,torch.cuda.is_available(),torch.cuda.get_device_name(),'tf',transformers.__version__); from transformers import Qwen3VLForConditionalGeneration"
hf download Qwen/Qwen3-VL-32B-Instruct --local-dir /root/models/Qwen3-VL-32B-Instruct >/dev/null &
curl -sfL -o /root/models/big-lama.pt --create-dirs \
  https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt &
for j in $(jobs -p); do wait "$j"; done
du -sh /root/models/*
echo DONE > /root/setup.status
