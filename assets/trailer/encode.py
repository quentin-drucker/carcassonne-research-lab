"""Run by edit.py inside Blender, which brings its own video encoder: frames and sound to docs/trailer.mp4."""
import os, sys
import bpy
count = int(sys.argv[sys.argv.index("--") + 1]); root = os.getcwd(); scene = bpy.context.scene; r = scene.render
scene.view_settings.view_transform = "Standard"; scene.sequencer_colorspace_settings.name = "sRGB"
r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps = 1920, 1080, 100, 60; scene.frame_start, scene.frame_end = 1, count
strips = scene.sequence_editor_create().strips
film = strips.new_image("film", f"{root}/artifacts/trailer/cut/0000.jpg", 1, 1)
for n in range(1, count): film.elements.append(f"{n:04d}.jpg")
strips.new_sound("sound", f"{root}/artifacts/trailer/sound.wav", 2, 1)
r.image_settings.media_type = "VIDEO"; f = r.ffmpeg; f.format, f.codec, f.constant_rate_factor, f.ffmpeg_preset, f.gopsize = "MPEG4", "H264", "MEDIUM", "BEST", 60; f.audio_codec, f.audio_bitrate, f.audio_mixrate = "AAC", 192, 48000
r.filepath = f"{root}/docs/trailer.mp4"; r.use_file_extension = False
bpy.ops.render.render(animation=True)
