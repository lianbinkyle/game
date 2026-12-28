"""Restore the large texture sources when embedding a pre-existing .blend."""
import bpy
from pathlib import Path
art=Path(__file__).resolve().parents[1]/'art'
for name in ['soil.jpg','relief.jpg']:
    im=bpy.data.images[name]
    im.filepath='//'+name
    im.reload()
    im.pack()
    print(im.name,im.size[:],len(im.packed_file.data))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(art/'MossPost.blend'),compress=True)
