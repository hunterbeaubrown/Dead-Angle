# Dead Angle

A first-person shooter about breaking into people's dreams, that runs in a web browser. Enemies take cover, flank and suppress you;
walls break apart; doors open onto other dreams. No installing, no internet needed: the whole game is one file.

## Download and play

1. Open [**gift/Dead Angle.html**](gift/Dead%20Angle.html) on this page.
2. Press the **Download raw file** button (the arrow pointing down, at the top right of the file).
3. Double-click the downloaded `Dead Angle.html`. It opens in your browser and the game starts.

Use **Microsoft Edge or Google Chrome** on a computer with a graphics card made in the last few years. Click once on the page to
let it capture the mouse; press **Esc** to get it back. An Xbox controller works too: plug it in and press a button.

The game saves on your computer, in the browser you play it in.

## What there is to do

- **Play**: the story, in two parts. *Four Floors Down* is a heist through four dreams, one inside the other, and it can be played
  from both sides: as the thief, or as the man being robbed. *The Open Doors* is five battles with helicopters, tanks, walkers,
  a space battle and a walking giant. Each mission ends at a door that opens onto the next one.
- **Sleepwalk**: an open world with no missions. Eight places joined by doors you can see through and walk through, and a house
  whose rooms change when you are not looking. Nine keepsakes to find. Tick **Peaceful** for no enemies: light three lamps in each
  place to find what was left there.
- **Battles**: two armies fight over flags, with vehicles.
- **Endless**: a building that goes on for ever.
- **Duel**: two players on two computers. Choose **Duel** (first to ten) or **Wander together** (peaceful Sleepwalk for two).
  One of you hosts and gets a code, the other pastes it in and sends back an answer; any chat will carry them.
  Some home networks will not let two computers reach each other.

## Controls

| Keyboard and mouse | |
|---|---|
| W A S D | Move; Shift to sprint |
| Mouse | Left fires, right aims, wheel swaps guns, R reloads |
| Space | Jump; moving at an obstacle, climb over it or pull yourself up |
| C | Crouch, or slide while sprinting |
| E | Use, take, talk, open doors, get into vehicles |
| G | Hold to aim a grenade, let go to throw |
| T / B | Stick a C4 charge / set them all off |
| H | Use a health kit |
| Q | Slow time |
| V | Kick: opens thin walls, knocks shields aside |
| F | Flashlight (enemies notice it) |
| 4 | Melee weapon: left swings, right blocks, R throws. Block just as a blow lands to parry |
| Tab (hold) | The wheel: guns, gear and dream arts. Point with the mouse, let go (or click) to choose |
| 5 6 7 8 | Dream arts straight away: Blink, Dark vision, Shadow walk, Shove |
| M | Map and side jobs |
| I | Show what the soldiers are planning |
| Esc | Menu |

| Xbox controller | |
|---|---|
| Left stick | Move; press it to sprint |
| Right stick | Look; press it to kick |
| RT / LT | Fire / aim |
| RB / LB | Grenade (hold to aim) / tap for slow time, hold for the wheel (point with the right stick, let go to choose) |
| A / B | Jump and climb / crouch and slide |
| X | Use, take, talk, reload |
| Y | Other gun; hold for the blade |
| D-pad | Up heals, down flashlight, left shield or cloak, right C4 (hold to set them all off) |
| LB + A B X Y | Dream arts straight away |
| View / Menu | Map / pause |

Behind somebody who has not seen you, **E** (or **X**) kills quietly or knocks them out, and **E** again carries the body.
In the game, **Controls** on the main menu has the full list, vehicles included.

## For whoever changes the game

Everything is plain JavaScript files loaded by `index.html`: no libraries, no build step, no pictures or sounds on disk.
To run it from this folder, start `tools/serve.ps1` in PowerShell and open http://localhost:8123.
`tools/gift.ps1` packs it all into `gift/Dead Angle.html` again. `CLAUDE.md` describes how the code is laid out.
