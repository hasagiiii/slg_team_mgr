import json
from pathlib import Path
import sys
from reader import Capture, export

cap = Capture(Path(sys.argv[1]).resolve())
cap.shifts = json.loads((cap.root/'offsets.json').read_text())
print(len(cap.shifts), sum(cap.shifts), export(cap))
