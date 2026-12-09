# Virtual Angel — Daily Ritual

**Virtual Angel** is an interactive 3D web artwork. It imagines a near future in which idol worship grows more intense and fans follow their idols like religious devotees. What would everyday life look like for those fans?

You play a devoted fan who worships their idol through a series of gestures in the center of a room. The central television shows your reflection. Every time you complete a gesture, the surrounding televisions light up with responses left by other followers. The screens flash one after another at first, then nearly in unison, as if the whole room were taking part in the same ritual.

At the end, the idol appears as an angel on the central television, and the words **“I SEE YOU”** appear on screen. Surrounded by signs of other followers, you might still feel that those words were meant for you alone.

## Online experience

[The link to the final hosted version will be added here after deployment.](https://donghuaiyu5-ui.github.io/Future-as-System/)

## How to experience the ritual

1. Click the cross to enter the room.
2. Select the central television and allow camera access when prompted.
3. Follow the prompts to press your palms together, make a heart at chest level, and raise both hands above your head. Hold each gesture for about one second.
4. After the third gesture, the idol appears and the camera turns off.

## How the site works

- **3D scene.** The room was modeled in Blender, exported as a `.glb` file, and loaded and rendered with Three.js. The image on the central television is drawn on a canvas and applied as a texture to the 3D screen.
- **Gesture recognition.** A Teachable Machine model runs in the browser with TensorFlow.js. The camera feed is processed on your device. When the current gesture is recognized continuously for about one second, the site plays its effect before advancing to the next step.
- **Side-screen flashes.** Completing a gesture triggers the four side televisions. The delay between screens shortens as the ritual progresses, so the flashes are staggered at first and overlap during the final gesture effect. With reduced motion enabled, the side screens glow steadily during the effects.

## Run locally

From the project folder, start a static server with Python 3.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000) in your browser. You can also open `index.html` directly in Safari. If your browser blocks camera access from a local file, use the local server.

## Project layout

| Path | Contents |
| --- | --- |
| `index.html`, `style.css` | Page structure and visual styling |
| `src/entrance.js` | Entrance prompts, sound, and transition into the room |
| `src/experience.js` | 3D scene, television, camera, gesture recognition, and finale |
| `assets/gesture/` | Gesture model, class labels, and weights |
| `assets/offline/` | Assets used when opening the page directly from a local file |
| `assets/vendor/` | Bundled JavaScript libraries and third-party notices |

## Tools and resources

- **Blender** was used to model the 3D room and export it as a `.glb` file.
- **Three.js** renders the room and displays the canvas texture on the central television.
- **Teachable Machine and TensorFlow.js** were used to build the gesture recognition model and run it in the browser.
- **OpenAI Codex** assisted with discussing the interaction design, implementing the side-screen flashes, troubleshooting display issues in Safari, and organizing the code and documentation.

Third-party license notices are included in `assets/vendor/` and `assets/fonts/`.

## Deploy with GitHub Pages

Upload the contents of this folder to the repository root with the directory structure intact. Under **Settings → Pages**, select **Deploy from a branch**, then select the repository branch and **/(root)**. Add the published URL to the **Online experience** section above.
