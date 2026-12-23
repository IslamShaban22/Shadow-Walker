# Shadow Walker

A first-person 3D puzzle game by **Shadow Walkers**, built with JavaScript, Three.js and WebGL for CSC317 Computer Graphics.

You are trapped in a museum with a movable lamp. Change the beam's height, direction and color to reveal switches, create paths across gaps and redirect light through mirrors before time or battery power runs out.

![Crossing a chasm on shadow platforms](docs/images/room3_platforms.png)

## My contribution · Eslam Shaban

I designed rooms and puzzles, animated the rotating ring and pendulum, and worked on doors, buttons and levers. I also implemented gameplay systems for time, battery life and scoring, plus menus, the HUD and audio. We shared game integration and testing as a team.

[Room logic](src/rooms) · [Ring](src/objects/RotatingRing.js) · [Pendulum](src/objects/Pendulum.js) · [HUD](src/GameUI.js) · [Audio](src/AudioSystem.js)

## Play on desktop

1. Download **Code → Download ZIP**, extract it and open the folder containing `server.js` in a terminal.
2. With Node.js installed, run the command below. Three.js is included locally.

```sh
node server.js
```

3. Open [localhost:8080](http://localhost:8080) in a WebGL 2 browser. Select **Start Game** and click inside the game to capture the mouse. Use Ctrl+C in the terminal to stop the server.

## Four rooms

| Room | Puzzle |
| --- | --- |
| The Pillar | Adjust the lamp until the pillar casts a shadow in the right place. |
| The Rotating Ring | Align a moving ring's projection with its target. |
| The Pendulum Crossing | Time jumps across shadow platforms while managing two lamps. |
| The Mirror Gallery | Rotate both mirrors to direct a reflected beam onto a crystal. |

| The Pillar | The Rotating Ring |
| --- | --- |
| ![Pillar puzzle](docs/images/room1_solved.png) | ![Ring projection](docs/images/room2_circle.png) |

## Controls

| Input | Action |
| --- | --- |
| WASD, Shift, Space | Move, sprint, jump |
| Mouse | Look around |
| Left click, right drag | Pick up or place a lamp, drag a placed lamp |
| R / F or mouse wheel | Raise or lower the lamp |
| Arrow keys / T | Adjust beam direction or aim at the crosshair |
| C / L / Tab | Change color, toggle light, select next lamp |
| E / Q near a mirror | Rotate the mirror in opposite directions |

## Team credits

- **Eslam Shaban** — room and puzzle design, animation, game systems, interface and audio.
- **Ahmed Mohamed** — first-person camera, movement, input, collision detection and lamp controls.
- **Fares Emad** — lighting, shadow mapping, materials, procedural textures and shaders.

The original game credits use the names Islam Shaaban and Ahmed Elgnainy. This portfolio copy preserves the game source and includes the [Three.js license](vendor/three/LICENSE).
