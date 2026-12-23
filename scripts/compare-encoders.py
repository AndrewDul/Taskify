"""Optional CPU retrieval probe. Only fictional text, local ONNX files and no downloads."""
import json
import subprocess
import sys
import time
from pathlib import Path

pairs = [
    ("W soboty jeżdżę rowerem po lesie", "weekend cycling in the woods"),
    ("My favourite dessert is cheesecake", "Co lubię jeść na słodko?"),
    ("Moja siostra Ola gra na skrzypcach", "Which instrument does my sister play?"),
    ("I work on robot navigation", "Czym zajmuję się w robotyce?"),
    ("Urlop spędzę nad Bałtykiem", "Gdzie pojadę na wakacje?"),
    ("My university is in York", "Where do I study?"),
    ("Dobrze uczę się przed śniadaniem", "When do I learn best?"),
    ("I take a train to the office", "Jak dojeżdżam do pracy?"),
    ("W domu rośnie bazylia", "What herbs do I grow?"),
    ("I am learning Japanese", "Jakiego języka się uczę?"),
    ("Gram w szachy w środę", "midweek board games"),
    ("My pet is a rabbit called Pepper", "Jak nazywa się mój królik?"),
    ("Projekt Aurora dotyczy wiatraków", "czego dotyczy aurora"),
    ("On Sundays I swim", "co robie w niedziele"),
    ("W wolnych chwilach maluję akwarele", "watercolour hobbies"),
    ("I volunteer at an animal shelter", "gdzie jestem wolontariuszem"),
]
for root, e5 in [(Path('.taskify/semantic'), False), (Path('artifacts/e5'), True)]:
    worker = subprocess.Popen([sys.executable, '-I', '-B', 'server/semantic.py', str(root)],
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    try:
        docs = [('passage: ' if e5 else '') + row[0] for row in pairs]
        ranks, delays, negatives = [], [], []
        for i, query in enumerate([q for _, q in pairs] + ['Where did I park?', 'Jaki mam numer buta?', 'holiday budget']):
            start = time.monotonic()
            job = dict(key=[1, 1, '2030-01-01', 0], texts=docs, query=('query: ' if e5 else '') + query)
            worker.stdin.write((json.dumps(job) + '\n').encode())
            worker.stdin.flush()
            scores = json.loads(worker.stdout.readline())
            delays.append(round((time.monotonic() - start)*1000))
            if i < len(pairs):
                ranks.append(sorted(range(len(scores)), key=scores.__getitem__, reverse=True).index(i)+1)
            else:
                negatives.append(max(scores))
        print(root, 'top1', ranks.count(1), 'top5', sum(r<=5 for r in ranks), 'of', len(pairs),
              'first ms', delays[0], 'median warm ms', sorted(delays[1:])[len(delays)//2],
              'unrelated best scores', negatives)
    finally:
        worker.terminate()
        worker.wait()
