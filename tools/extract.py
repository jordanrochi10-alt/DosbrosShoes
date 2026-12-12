import re
import os

script_dir = os.path.dirname(os.path.abspath(__file__))
bab_path = os.path.join(script_dir, '..', 'dokumen', 'bab.html')
out_path = os.path.join(script_dir, '..', 'dokumen', 'bab_text.txt')

with open(bab_path, "r", encoding="utf-8") as f:
    content = f.read()
# remove images
content = re.sub(r'<img[^>]*>', '', content)
content = content.replace('</p>', '\n\n').replace('<br/>', '\n')
content = re.sub(r'<[^>]*>', '', content)

with open(out_path, "w", encoding="utf-8") as f:
    f.write(content)
