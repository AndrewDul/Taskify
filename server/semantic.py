"""Local MiniLM sentence embeddings. JSON lines arrive on stdin, no network or files written."""
import json
import sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

root = Path(sys.argv[1])
opts = ort.SessionOptions()
opts.intra_op_num_threads = 3
model = ort.InferenceSession(str(root / 'model_quantized.onnx'), opts, providers=['CPUExecutionProvider'])
tok = Tokenizer.from_file(str(root / 'tokenizer.json'))
tok.enable_truncation(max_length=128)
tok.enable_padding(pad_id=tok.token_to_id('<pad>'), pad_token='<pad>')
inputs = [x.name for x in model.get_inputs()]

def encode(texts):
    tokens = tok.encode_batch(texts)
    mask = np.array([t.attention_mask for t in tokens], dtype=np.int64)
    data = {'input_ids': np.array([t.ids for t in tokens], dtype=np.int64),
            'attention_mask': mask, 'token_type_ids': np.zeros_like(mask)}
    hidden = model.run(None, {name: data[name] for name in inputs})[0]
    pooled = (hidden * mask[..., None]).sum(axis=1)
    return pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-9)

# Only one account revision is cached. A change of owner or revision evicts all vectors.
owner, pages = None, {}

def search(job):
    global owner, pages
    if job.get('drop'):
        owner, pages = None, {}
        return []
    revision, offset = job['key'][:3], job['key'][3]
    if revision != owner:
        owner, pages = revision, {}
    query = encode([job['query']])[0]
    texts = job['texts']
    if offset not in pages:
        vectors = np.vstack([encode(texts[i:i+16]) for i in range(0, len(texts), 16)])
        # Bound resident memory even on large imports.
        if len(pages) >= 16:
            pages.pop(next(iter(pages)))
        pages[offset] = vectors
    return (pages[offset] @ query).round(5).tolist()

for line in sys.stdin.buffer:
    try:
        print(json.dumps(search(json.loads(line)), allow_nan=False), flush=True)
    except Exception:
        print('null', flush=True)
    del line
