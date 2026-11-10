# Loads an image from a base64 string in the prompt itself, so the input never touches disk.
import base64, io
import numpy as np, torch
from PIL import Image, ImageOps

class LoadImageB64InMemory:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"data": ("STRING", {"multiline": False})}}
    RETURN_TYPES = ("IMAGE",)
    FUNCTION = "load"
    CATEGORY = "image"

    def load(self, data):
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(base64.b64decode(data)))).convert("RGB")
        arr = np.asarray(img).astype(np.float32) / 255.0
        return (torch.from_numpy(arr)[None],)

NODE_CLASS_MAPPINGS = {"LoadImageB64InMemory": LoadImageB64InMemory}
NODE_DISPLAY_NAME_MAPPINGS = {"LoadImageB64InMemory": "Load Image (base64, in-memory)"}
