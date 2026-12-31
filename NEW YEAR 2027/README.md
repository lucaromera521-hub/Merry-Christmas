# SUPERNOVA — New Year 2027

A static cinematic New Year experience using HTML, CSS, JavaScript, Three.js, GSAP, and a responsive WebGL scene.

## Live Server preview

Open `index.html` in VS Code and choose **Live Server: Open with Live Server**. No npm install or environment file is required.

The project can also be hosted directly on Netlify because `netlify.toml` publishes the repository root.

## Structure

- `index.html` — page structure
- `css/style.css` — responsive cinematic design
- `js/main.js` — experience orchestration
- `js/scene.js` — procedural Three.js tree, lighting, camera, and 3D ornaments
- `js/animations.js` — cinematic reveal motion
- `js/countdown.js` — Africa/Cairo countdown calculation
- `assets/images/` — production image assets, if added later
- `assets/winner.json` — pre-event static winner state

## Countdown

The countdown targets January 1, 2027 at 00:00 in Africa/Cairo. It is calculated from a fixed UTC instant, `2026-12-31T22:00:00Z`, and is independent of the visitor's local timezone.

## Music

The music control loads `assets/audio/christmas-background.mp3`, copied from the project owner's supplied WhatsApp recording. The recording's origin and distribution license must be confirmed by the owner before public redistribution.

Playback starts only after a visitor activates the control.

## Local participation

Names and batches are stored in that visitor's browser `localStorage`. They do not create a shared participant database and must not be presented as shared registration.

For a published static participant list, add entries to `assets/participants.json` using `{ "id", "name", "batch" }`. The 3D rendering and stable placement system consume this static provider, but it is not synchronized across visitors.

For automatic cross-device submission, a future shared provider is required.

## Development reveal simulation

For local testing only, open `index.html?demo=1`. The demo winner is clearly marked in the result text and is not part of the normal public interface. It is not a secure or real winner.

## Static winner publishing

The public pre-event state is kept in `assets/winner.json` with no winner.

At event time, replace that file through the organizer's static deployment workflow, then redeploy or refresh as chosen. All visitors receive the same deployed file. This frontend has no secret winner mechanism and does not contain a secure countdown-based reveal.

## 3D implementation

The tree is original procedural geometry built in Three.js. It uses instanced foliage, instanced branch geometry, emissive light points, real ornaments, a physical star, a reflective-looking platform, and atmospheric particles. No licensed external 3D model is required.

The scene uses adaptive quality levels for desktop, tablet, and lower-powered mobile devices. Dynamic name plaques use CanvasTexture and support Arabic text rendered safely through Canvas, not HTML injection.

## Optional npm preview

```bash
npm run dev
npm run preview
```

npm is optional. The normal Live Server workflow does not depend on it.
