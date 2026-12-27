# Kit in 3D

Kit is built from simple shapes in three.js (`index.html`) and posed in code (`POSES`).
`render.js` renders each move to transparent PNG frames in headless Chrome; the frames are
then packed into the animated WebP clips in `assets/kit/` that the app plays.

    npm i --no-save three playwright
    ln -s node_modules/three/build three
    node render.js /tmp/kit3d          # one folder of PNGs per move

Then pack each folder into `assets/kit/kit-<move>.webp` (360x420, Pillow `save_all=True`).
