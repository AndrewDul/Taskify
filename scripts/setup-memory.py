"""Run with Python 3.11 from the repository root. Only model installation needs network access."""
import subprocess
import venv
from pathlib import Path
import hashlib, os, sys, urllib.request
root = Path(os.environ.get('TASKIFY_DATA', '.taskify')) / 'semantic'
root.mkdir(parents=True, exist_ok=True)
base = 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/'
for name, digest in [('tokenizer.json','b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441'), ('onnx/model_quantized.onnx','66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc')]:
    dest = root / Path(name).name
    if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest() == digest:
        continue
    tmp = dest.with_suffix('.part')
    urllib.request.urlretrieve(base+name, tmp)
    if hashlib.sha256(tmp.read_bytes()).hexdigest() != digest:
        sys.exit('Incorrect file checksum')
    tmp.replace(dest)
    print('Verified', dest.name)

env = root / 'venv'
venv.create(env, with_pip=True)
python = env / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
subprocess.run([str(python), '-m', 'pip', 'install', '--only-binary=:all:', 'tokenizers==0.21.4', 'onnxruntime==1.22.1', 'numpy==2.2.6'], check=True)
print('Local semantic search is ready.')
