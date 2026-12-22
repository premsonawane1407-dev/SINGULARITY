import type { EntryId } from './catalogue';

/** Each entry at three levels: Cadet (plain words), Navigator (more detail), Astrophysicist (with the numbers). */
export const CODEX_LEVELS = ['Cadet', 'Navigator', 'Astrophysicist'] as const;

export const CODEX_TEXT: Record<EntryId, readonly [string, string, string]> = {
  'sgr-a': [
    'The black hole at the centre of our galaxy, about 26,700 light years away. It weighs as much as four million Suns.',
    'Astronomers followed stars racing around something unseen there for decades, work that shared the 2020 Nobel Prize in Physics. In 2022 the Event Horizon Telescope showed its first picture of it.',
    'The star S2 circles it every 16 years, coming within about 120 AU. Its orbit gives M ≈ 4.3 × 10⁶ M☉ at about 8.2 kpc. The ring seen by the Event Horizon Telescope is about 52 microarcseconds across.',
  ],
  'event-horizon': [
    'The edge of a black hole. Whatever crosses it, even light, cannot come back. It is not a surface you could touch; it is a boundary in space and time.',
    'Without spin the horizon is a sphere of radius 2GM/c², about 3 km for every solar mass. Watched from far away, something falling in seems to slow, redden and fade as it nears the edge.',
    'With G = c = 1 the Kerr horizon is r₊ = M(1 + √(1 − a²)) for spin a. A falling observer crosses it in finite proper time; the distant time coordinate diverges there, not the geometry.',
  ],
  'accretion-disk': [
    'Gas falling towards a black hole spreads into a flat, spinning disk. It rubs against itself, heats up and glows.',
    'The inner disk moves fastest and shines hottest. Lensing lifts its far side into view, so you see it arch above and below the shadow.',
    'The brightness here follows the Novikov–Thorne thin-disk model: the flux vanishes at the last stable orbit and peaks just outside it. In the Blackbody scheme the colour is physical too; other schemes are artistic.',
  ],
  lensing: [
    'Gravity bends the path of light. Stars behind a black hole look pushed aside, stretched into arcs, or appear twice.',
    'Far from a mass, light passing at distance b turns by 4GM/(c²b), twice what Newton’s gravity would give. A solar eclipse expedition measured it for the Sun in 1919.',
    'This observatory follows a light path backwards from your eye for every pixel, through the Schwarzschild or Kerr metric. Near the critical curve the weak-field formula fails and the deflection grows without limit.',
  ],
  'photon-ring': [
    'Close to a black hole, gravity can bend light into a circle. Light that loops round before escaping draws a thin bright ring at the edge of the shadow.',
    'Without spin, light can circle at r = 3M, one and a half times the horizon radius. Those orbits are unstable. Each extra half turn makes a new, thinner, fainter image of the disk.',
    'The critical impact parameter b = 3√3 M ≈ 5.2 M sets the size of the shadow. Higher image orders crowd exponentially against it, each about e^π ≈ 23 times narrower than the last.',
  ],
  doppler: [
    'One side of the disk looks brighter because it is coming towards you. The other side is moving away and looks dimmer.',
    'Gas near the black hole moves at a large fraction of the speed of light. Motion towards you raises the light’s frequency and throws it forward; gravity also lowers it.',
    'Since I_ν/ν³ is invariant along a ray, the total intensity scales as g⁴, where g = ν_observed/ν_emitted includes both the Doppler and the gravitational shift. Set Doppler beaming to 100 % to see it in full.',
  ],
  'frame-dragging': [
    'A spinning black hole drags space around with it. Close in, nothing can stand still.',
    'Spin makes the shadow lopsided and lets matter orbiting the same way get closer in. Inside the ergosphere even light is carried round in the direction of the spin.',
    'The Kerr metric (1963) has mass M and angular momentum J = aGM²/c. The dragging rate is ω = −g_tφ/g_φφ, and the ergosphere reaches out to r = M(1 + √(1 − a² cos²θ)).',
  ],
  isco: [
    'A black hole has an inner edge for orbits: closer than this, nothing can keep circling. It spirals in.',
    'Without spin the innermost stable circular orbit is at 6M, three horizon radii. Spin moves it: down towards M for matter orbiting with the hole, out to 9M for matter orbiting against it.',
    'The energy given up on the way to that orbit is what a thin disk can radiate: about 5.7 % of rest mass without spin and up to 42 % for a maximally spinning hole.',
  ],
  'tidal-forces': [
    'Gravity pulls harder on your near side than your far side. Near a small black hole that difference stretches you into a thin strand.',
    'The stretching grows as M/r³. At the horizon of a star-sized black hole it is deadly; at the horizon of a giant one you might not notice it at all.',
    'Across a length Δr the radial pull differs by about 2GMΔr/r³. A star breaks up near R★(M/M★)^⅓; above roughly 10⁸ M☉ a Sun-like star is swallowed whole instead.',
  ],
  'time-dilation': [
    'Clocks run slower deeper in gravity, and when moving fast. Near a black hole you can age much less than someone far away.',
    'A clock held still at radius r ticks slower by √(1 − 2M/r). A clock in circular orbit is slower still because it also moves: √(1 − 3M/r) without spin.',
    'For circular motion in the equatorial plane dτ/dt = √(−g_tt − 2g_tφΩ − g_φφΩ²). Around a nearly maximal black hole, orbits close to the horizon give very large ratios.',
  ],
  sun: [
    'Our star, a ball of hot gas. It holds almost all of the mass in the Solar System.',
    'Its surface is about 5,500 °C and its core about 15 million °C, where hydrogen fuses into helium. Its light takes about 8 minutes 20 seconds to reach Earth.',
    'M☉ ≈ 1.99 × 10³⁰ kg, 99.86 % of the system’s mass. Effective temperature 5,772 K; luminosity 3.83 × 10²⁶ W.',
  ],
  kepler: [
    'Planets travel in ovals around the Sun. They speed up when close to it and slow down when far.',
    'Each orbit is an ellipse with the Sun at one focus. A line to the planet sweeps equal areas in equal times, and the square of the year grows as the cube of the distance.',
    'T = 2π√(a³/GM). This chart places each planet by solving M = E − e sin E from JPL’s approximate orbital elements, which are valid from 1800 to 2050.',
  ],
  'rocky-worlds': [
    'Mercury, Venus, Earth and Mars are small worlds made of rock and metal.',
    'Venus is the hottest planet although Mercury is closer to the Sun: its thick carbon dioxide air traps heat. Mars once had flowing water.',
    'Mean densities run from 3.9 g/cm³ (Mars) to 5.5 g/cm³ (Earth). Venus turns backwards so slowly that its rotation (243 days) is longer than its year (225 days).',
  ],
  'giant-planets': [
    'Jupiter and Saturn are gas giants; Uranus and Neptune are ice giants. All four have rings and many moons.',
    'Jupiter is more than twice as massive as all the other planets together. Its Great Red Spot is a storm wider than Earth that has raged for well over a century.',
    'Saturn’s mean density is 0.69 g/cm³, less than water. Uranus is tipped 98°, so each pole gets about 42 years of sunlight and then 42 of darkness.',
  ],
  'light-time': [
    'Light is the fastest thing there is, yet space is so large that crossing it still takes time.',
    'At 299,792 km every second, light needs about 1.3 seconds from the Moon, 8 minutes from the Sun and over 4 hours from Neptune.',
    'c = 299,792,458 m/s exactly, by the definition of the metre. One astronomical unit is 499.0 light seconds, so a spacecraft at Neptune waits over 8 hours for any reply.',
  ],
  opposition: [
    'When Earth passes between the Sun and an outer planet, that planet sits opposite the Sun in our sky: large, bright and up all night.',
    'Mars comes to opposition about every 26 months. Some oppositions bring it much closer than others, because its orbit is noticeably oval.',
    'The synodic period S obeys 1/S = 1/T_Earth − 1/T_Mars, about 780 days. Near perihelion Mars comes within about 0.37 AU; near aphelion only about 0.68 AU.',
  ],
  gravity: [
    'Everything with mass pulls on everything else. More mass pulls harder; more distance pulls much less.',
    'The force is Gm₁m₂/r². Double the distance and the pull falls to a quarter.',
    'This lab integrates the Newtonian N-body equations by velocity Verlet, taking shorter steps in close passes. Its readout shows the energy drift: the error of the method.',
  ],
  orbits: [
    'An orbit is falling and always missing. Go fast enough sideways and you circle; faster still and you leave.',
    'Circular speed is √(GM/r). Escape speed is √2 times that. In between you get an ellipse.',
    'The sign of ε = v²/2 − GM/r decides it: negative is bound, zero a parabola, positive a hyperbola. The vis-viva equation is v² = GM(2/r − 1/a).',
  ],
  slingshot: [
    'A spacecraft can swing past a moving planet and leave faster, borrowing a little of the planet’s motion.',
    'Seen from the planet, the probe leaves as fast as it arrived, only turned. Seen from the Sun, that turn can add speed. Voyager 2 used one giant after another to reach Neptune.',
    'The heliocentric velocity changes by the rotation of v∞ = v − v_planet. The planet loses the matching momentum, far too little ever to measure.',
  ],
  'three-body': [
    'Two bodies orbit predictably. Add a third and the motion usually turns complicated and chaotic.',
    'There is no general formula for three bodies, but special solutions exist, such as the Lagrange points and a figure-eight danced by three equal masses.',
    'Poincaré showed how sensitively such motion depends on the start. The figure-eight was found numerically by Moore (1993) and proved by Chenciner and Montgomery (2000).',
  ],
  lagrange: [
    'Some places keep pace with a planet: something small there can stay in step with it for a very long time.',
    'L4 and L5 sit 60° ahead of and behind a planet on its orbit. Jupiter shares its orbit with thousands of Trojan asteroids there.',
    'In the restricted three-body problem L4 and L5 are stable when the mass ratio of the two large bodies exceeds about 24.96. L1, L2 and L3 are unstable.',
  ],
};
