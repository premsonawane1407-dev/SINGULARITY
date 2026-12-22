/**
 * What there is to do and to discover: destinations on the star chart, objectives, ranks and the titles of the codex.
 * Plain data — the longer codex texts live in codexText.ts and are loaded only when the codex is opened.
 */

export type ZoneId = 'blackhole' | 'solar' | 'gravity';

export interface Destination {
  id: string;
  /** Missing for places that are planned but not built: they are shown, honestly, as uncharted. */
  zone?: ZoneId;
  name: string;
  region: string;
  distance: string;
  summary: string;
  /** Position on the chart, percent of its box. */
  x: number;
  y: number;
}

export const DESTINATIONS: readonly Destination[] = [
  { id: 'sol', zone: 'solar', name: 'Sol System', region: 'Home', distance: '0 light years', summary: 'Eight planets on their real orbits. Run time forwards or back, fly to each world and time a signal between them.', x: 16, y: 66 },
  { id: 'lab', zone: 'gravity', name: 'Gravity Lab', region: 'Orbital station', distance: 'in Earth orbit', summary: 'A sandbox of Newtonian gravity. Launch worlds, chase the figure-eight and ride a planet’s pull.', x: 30, y: 84 },
  { id: 'sgra', zone: 'blackhole', name: 'Sagittarius A*', region: 'The Singularity', distance: '≈ 26,700 light years', summary: 'The black hole at the centre of the Milky Way. Every pixel is a ray of light traced through curved spacetime.', x: 54, y: 40 },
  { id: 'proxima', name: 'Worlds Unknown', region: 'Proxima Centauri', distance: '4.2 light years', summary: 'Planets around other stars.', x: 30, y: 43 },
  { id: 'orion', name: 'Stellar Nursery', region: 'Orion Nebula', distance: '≈ 1,300 light years', summary: 'Where stars are born.', x: 43, y: 66 },
  { id: 'andromeda', name: 'Galactic Frontiers', region: 'Andromeda', distance: '2.5 million light years', summary: 'Galaxies and how they collide.', x: 66, y: 62 },
  { id: 'cmb', name: 'Cosmic Origin', region: 'The first light', distance: '13.8 billion years ago', summary: 'The afterglow of the beginning.', x: 70, y: 18 },
];

export const destinationOfZone = (zone: ZoneId): Destination => DESTINATIONS.find((d) => d.zone === zone)!;

export type ObjectiveId =
  | 'bh-arrive' | 'bh-lensing' | 'bh-spin' | 'bh-launch' | 'bh-fly' | 'bh-mission'
  | 'sol-tour' | 'sol-signal' | 'sol-opposition'
  | 'gl-orbit' | 'gl-escape' | 'gl-slingshot' | 'gl-eight' | 'gl-lagrange';

export interface Objective {
  id: ObjectiveId;
  zone: ZoneId;
  title: string;
  how: string;
  xp: number;
  /** Codex entries this unlocks. */
  reveals: readonly EntryId[];
}

export const OBJECTIVES: readonly Objective[] = [
  { id: 'bh-arrive', zone: 'blackhole', title: 'Arrive at Sagittarius A*', how: 'Set course from the star chart.', xp: 50, reveals: ['sgr-a', 'event-horizon', 'accretion-disk'] },
  { id: 'bh-lensing', zone: 'blackhole', title: 'Unbend the light', how: 'Press L to switch lensing off, then on again.', xp: 80, reveals: ['lensing'] },
  { id: 'bh-spin', zone: 'blackhole', title: 'Spin it up', how: 'Raise the spin to 0.9 or more (Scene tab).', xp: 100, reveals: ['frame-dragging', 'isco'] },
  { id: 'bh-launch', zone: 'blackhole', title: 'Throw something in', how: 'Launch a test body in Experiments.', xp: 100, reveals: ['tidal-forces'] },
  { id: 'bh-fly', zone: 'blackhole', title: 'Take the pilot’s seat', how: 'Open Fly and start a flight.', xp: 100, reveals: ['time-dilation'] },
  { id: 'bh-mission', zone: 'blackhole', title: 'Fly a mission home', how: 'Complete any flight mission.', xp: 250, reveals: [] },
  { id: 'sol-tour', zone: 'solar', title: 'Grand tour', how: 'Visit all eight planets.', xp: 200, reveals: [] },
  { id: 'sol-signal', zone: 'solar', title: 'Call home', how: 'Send a signal to any planet and wait for it to arrive.', xp: 100, reveals: ['light-time'] },
  { id: 'sol-opposition', zone: 'solar', title: 'Catch Mars', how: 'Find a date when Mars is at opposition.', xp: 150, reveals: ['opposition'] },
  { id: 'gl-orbit', zone: 'gravity', title: 'A lasting orbit', how: 'Launch a world that completes two laps of the star.', xp: 100, reveals: ['orbits'] },
  { id: 'gl-escape', zone: 'gravity', title: 'Break free', how: 'Launch something fast enough to leave for good.', xp: 80, reveals: ['orbits'] },
  { id: 'gl-slingshot', zone: 'gravity', title: 'Slingshot', how: 'Load “Slingshot” and gain energy by passing the giant.', xp: 180, reveals: ['slingshot'] },
  { id: 'gl-eight', zone: 'gravity', title: 'Figure of eight', how: 'Load “Figure eight” and watch one full period.', xp: 80, reveals: ['three-body'] },
  { id: 'gl-lagrange', zone: 'gravity', title: 'Keeping pace', how: 'Load “Trojans” and watch one lap of the giant.', xp: 80, reveals: ['lagrange'] },
];

export const objective = (id: ObjectiveId): Objective => OBJECTIVES.find((o) => o.id === id)!;

export type CodexGroup = 'Black holes' | 'Solar System' | 'Gravity';

export const ENTRIES = [
  { id: 'sgr-a', group: 'Black holes', title: 'Sagittarius A*', find: 'Travel to the galactic centre.' },
  { id: 'event-horizon', group: 'Black holes', title: 'The event horizon', find: 'Travel to the galactic centre.' },
  { id: 'accretion-disk', group: 'Black holes', title: 'The accretion disk', find: 'Travel to the galactic centre.' },
  { id: 'lensing', group: 'Black holes', title: 'Gravitational lensing', find: 'Switch the bending of light off and on.' },
  { id: 'photon-ring', group: 'Black holes', title: 'The photon ring', find: 'Look very closely at the edge of the shadow.' },
  { id: 'doppler', group: 'Black holes', title: 'Doppler beaming', find: 'Turn the Doppler effect up to its physical value.' },
  { id: 'frame-dragging', group: 'Black holes', title: 'Spin and frame dragging', find: 'Make the black hole spin fast.' },
  { id: 'isco', group: 'Black holes', title: 'The last stable orbit', find: 'Make the black hole spin fast.' },
  { id: 'tidal-forces', group: 'Black holes', title: 'Tides and spaghettification', find: 'Throw something at the black hole.' },
  { id: 'time-dilation', group: 'Black holes', title: 'Time dilation', find: 'Fly there yourself.' },
  { id: 'sun', group: 'Solar System', title: 'The Sun', find: 'Visit the Sol System.' },
  { id: 'kepler', group: 'Solar System', title: 'Kepler’s laws', find: 'Visit the Sol System.' },
  { id: 'rocky-worlds', group: 'Solar System', title: 'Rocky worlds', find: 'Fly to an inner planet.' },
  { id: 'giant-planets', group: 'Solar System', title: 'Giant planets', find: 'Fly to an outer planet.' },
  { id: 'light-time', group: 'Solar System', title: 'The speed of light', find: 'Send a signal to a planet.' },
  { id: 'opposition', group: 'Solar System', title: 'Opposition', find: 'Find Mars opposite the Sun.' },
  { id: 'gravity', group: 'Gravity', title: 'Newtonian gravity', find: 'Board the Gravity Lab.' },
  { id: 'orbits', group: 'Gravity', title: 'Orbits and escape speed', find: 'Launch something in the Gravity Lab.' },
  { id: 'slingshot', group: 'Gravity', title: 'Gravity assist', find: 'Gain speed from a moving planet.' },
  { id: 'three-body', group: 'Gravity', title: 'The three-body problem', find: 'Watch three equal stars dance.' },
  { id: 'lagrange', group: 'Gravity', title: 'Lagrange points', find: 'Watch the Trojans keep pace.' },
] as const satisfies ReadonlyArray<{ id: string; group: CodexGroup; title: string; find: string }>;

export type EntryId = (typeof ENTRIES)[number]['id'];

export const CODEX_GROUPS: readonly CodexGroup[] = ['Black holes', 'Solar System', 'Gravity'];

export const DISCOVERY_XP = 25;

export const RANKS = [
  { xp: 0, name: 'Cadet' },
  { xp: 200, name: 'Observer' },
  { xp: 600, name: 'Navigator' },
  { xp: 1200, name: 'Astronomer' },
  { xp: 2000, name: 'Pioneer' },
] as const;

export interface RankState {
  level: number;
  name: string;
  /** XP into this rank and XP needed for the next one (null at the top). */
  into: number;
  span: number | null;
}

export function rankFor(xp: number): RankState {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1]!.xp) i += 1;
  const next = RANKS[i + 1];
  return { level: i + 1, name: RANKS[i]!.name, into: xp - RANKS[i]!.xp, span: next ? next.xp - RANKS[i]!.xp : null };
}
