import { paceBeats } from './timeline';
import type { Beat } from './types';

export interface TopicPresetTemplate {
  id: string;
  name: string;
  generateBeats: (anchor: string) => Beat[];
}

export const TOPIC_TEMPLATES: Record<string, TopicPresetTemplate> = {
  cinema: {
    id: 'cinema',
    name: 'Cinema & Match Cuts',
    generateBeats: (anchor = 'match cut') => [
      {
        id: 'c1',
        contextBefore:
          'ARCHIVAL DISPATCH · VOL. 44 — In classical montage theory, the graphic transition establishes a visual rhyme across non-linear time. Editors align compositional axes, optical momentum, and luminance values on the boundary frame.',
        text: `This kinetic ${anchor} conveys pure momentum across time.`,
        anchorWord: anchor,
        contextAfter:
          'Stanley Kubrick famously hurled a bone into prehistoric skies, cutting instantly to an orbital spacecraft in 2001: A Space Odyssey. The human visual cortex bridges millions of years in a single twentieth-of-a-second frame swap.',
        background: { type: 'paper', value: '#F5F1E8' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 62,
      },
      {
        id: 'c2',
        contextBefore:
          'COGNITIVE PERCEPTION REPORT · SEC. 12 — By preserving rotational velocity and focal placement across the cut point, biological optical persistence tricks the visual cortex into interpreting two separate film reels as one continuous motion.',
        text: `The graphic ${anchor} completely deceives human perception.`,
        anchorWord: anchor,
        contextAfter:
          'The viewer tracks the continuous kinetic motion without consciously noticing that the entire background geometry, color temperature, and historical epoch have instantly changed underneath.',
        background: { type: 'paper', value: '#ECE7DC' },
        durationInFrames: 16,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'mono',
        fontSize: 58,
      },
      {
        id: 'c3',
        contextBefore:
          'JOURNAL OF MODERN ESSAY FILM · ISSUE 89 — Modern investigative journalism and digital video essays rely on unbroken virtual camera choreographies to guide spectators through intricate narrative evidence.',
        text: `The continuous ${anchor} never resets its velocity.`,
        anchorWord: anchor,
        contextAfter:
          'Visual stillness is the exact moment where cuts become jarringly visible. By enforcing persistent sub-pixel camera drift and dynamic micro-shake, the seam dissolves entirely into fluid momentum.',
        background: { type: 'paper', value: '#FAF7F0' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 64,
      },
      {
        id: 'c4',
        contextBefore:
          'OPTICAL LABORATORY NOTES · CHAPTER 7 — When directional motion blur, subtle color grading bridges, and typography anchor points align, hard architectural edits disappear into an uninterrupted optical continuum.',
        text: `Every single frame carries ${anchor} across scene seams.`,
        anchorWord: anchor,
        contextAfter:
          'The eye remains securely locked onto the anchor point while the world transforms around it, creating zero cognitive resistance and maximum emotional retention.',
        background: { type: 'paper', value: '#F2EDE3' },
        durationInFrames: 16,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'sans',
        fontSize: 60,
      },
      {
        id: 'c5',
        contextBefore:
          'THE EDITORIAL MANIFESTO · RETROSPECTIVE — From the avant-garde French New Wave to twentieth-century cinematic masterpieces and contemporary motion design, this remains visual storytelling’s ultimate illusion.',
        text: `And that is how the ${anchor} disappears entirely.`,
        anchorWord: anchor,
        contextAfter:
          'One unbroken camera move, zero velocity reset, and mathematically flawless anchor tracking across infinite dimensions of thought, typography, and motion.',
        background: { type: 'paper', value: '#F8F5EE' },
        durationInFrames: 24,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 66,
      },
    ],
  },
  cosmos: {
    id: 'cosmos',
    name: 'Cosmos & Deep Space',
    generateBeats: (anchor = 'event horizon') => [
      {
        id: 's1',
        contextBefore:
          'ASTROPHYSICAL ANNALS · VOL. 108 — Deep within the collapsing core of supermassive stellar giants, gravitational curvature curves inward toward a mathematical singularity where classical physics ceases to operate.',
        text: `At the ${anchor} space and time completely invert.`,
        anchorWord: anchor,
        contextAfter:
          'Nothing, not even electromagnetic photons propagating at light speed, can escape once the critical Schwarzschild radius is breached. Time dilates infinitely for external observers.',
        background: { type: 'paper', value: '#F4F0E8' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 62,
      },
      {
        id: 's2',
        contextBefore:
          'DEEP SPACE OBSERVATORY SURVEY — Microwave background radiation collected across 13.8 billion light-years reveals the primordial thermal fluctuations that seeded the cosmic web of galaxies and dark matter halos.',
        text: `Past the ${anchor} light itself bends irreversibly.`,
        anchorWord: anchor,
        contextAfter:
          'Gravitational lensing warps the geometry of background star clusters into glowing Einstein rings, magnifying ancient galactic nurseries from the dawn of creation.',
        background: { type: 'paper', value: '#EAE5DA' },
        durationInFrames: 16,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'mono',
        fontSize: 58,
      },
      {
        id: 's3',
        contextBefore:
          'INTERFEROMETER DETECTION LOG · RUN 9 — When binary neutron stars spiral into violent coalescence, gravitational ripples propagate across the fabric of spacetime, vibrating laser sensors on Earth across millions of light years.',
        text: `The ${anchor} expands faster with every passing epoch.`,
        anchorWord: anchor,
        contextAfter:
          'Dark energy accelerates cosmic expansion, driving distant superclusters beyond our observable horizon into an eternal, ever-cooling expanse of silence.',
        background: { type: 'paper', value: '#F6F2E9' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 64,
      },
      {
        id: 's4',
        contextBefore:
          'ORIGINS OF MATTER ESSAY — Every atom of carbon in your bloodstream and iron in your cells was synthesized in the nuclear furnace of ancient exploding stars billions of years before Earth condensed.',
        text: `We are all conscious fragments of the ${anchor}.`,
        anchorWord: anchor,
        contextAfter:
          'The cosmos awakened to contemplate its own profound architecture through human consciousness adrift on a pale blue dot in the galactic ocean.',
        background: { type: 'paper', value: '#F9F6EE' },
        durationInFrames: 24,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'sans',
        fontSize: 66,
      },
    ],
  },
  brain: {
    id: 'brain',
    name: 'Brain & Psychology',
    generateBeats: (anchor = 'rewires itself') => [
      {
        id: 'b1',
        contextBefore:
          'NEUROSCIENCE QUARTERLY · ISSUE 31 — The human cerebral cortex contains approximately 86 billion neurons, interconnected by hundreds of trillions of synaptic junctions firing electrical action potentials continuously.',
        text: `Your brain ${anchor} with every single focused thought.`,
        anchorWord: anchor,
        contextAfter:
          'Through dynamic neuroplasticity and dendritic remodeling, repeated conscious concentration physically reconstructs neural pathways and strengthens cortical connections.',
        background: { type: 'paper', value: '#F5F1E8' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 62,
      },
      {
        id: 'b2',
        contextBefore:
          'COGNITIVE BIOLOGY REVIEW — During slow-wave and REM sleep cycles, the brain initiates high-throughput memory consolidation, clearing metabolic waste while synchronizing rhythmic hippocampal oscillations.',
        text: `It actively ${anchor} during cycles of deep restorative sleep.`,
        anchorWord: anchor,
        contextAfter:
          'Transient short-term memories from the hippocampus are permanently encoded into distributed cortical networks, hardening motor skills and abstract insights overnight.',
        background: { type: 'paper', value: '#EDE8DD' },
        durationInFrames: 16,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'mono',
        fontSize: 58,
      },
      {
        id: 'b3',
        contextBefore:
          'ATTENTION LABS MONOGRAPH — In an era of fractured digital attention, sustained deep focus triggers neurochemical cascades that suppress the default mode network and unleash rapid creative synthesis.',
        text: `When it ${anchor} extraordinary cognitive velocity unlocks.`,
        anchorWord: anchor,
        contextAfter:
          'Entering the flow state releases dopamine and norepinephrine, heightening sensory bandwidth and enabling effortless mastery over complex creative tasks.',
        background: { type: 'paper', value: '#F7F4EC' },
        durationInFrames: 24,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'sans',
        fontSize: 64,
      },
    ],
  },
  history: {
    id: 'history',
    name: 'History & Ancient Secrets',
    generateBeats: (anchor = 'true north') => [
      {
        id: 'h1',
        contextBefore:
          'ARCHAEOLOGICAL SURVEY · GIZA EXPEDITION — Rising from the desert plateau four millennia ago, the Great Pyramid exhibits astronomical alignment so precise it baffles modern satellite geodesists and architects.',
        text: `The Great Pyramid aligns flawlessly to ${anchor}.`,
        anchorWord: anchor,
        contextAfter:
          'With a rotational deviation of less than one-fifteenth of a single degree, ancient builders hoisted millions of multi-ton limestone monoliths into mathematical harmony.',
        background: { type: 'paper', value: '#F3EFE6' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 62,
      },
      {
        id: 'h2',
        contextBefore:
          'MANUSCRIPT PRESERVATION MONOGRAPH — From the lost scrolls of the Library of Alexandria to Baghdad’s House of Wisdom, human knowledge traversed continents on fragile vellum manuscripts and papyrus rolls.',
        text: `Ancient lost secrets were oriented toward ${anchor}.`,
        anchorWord: anchor,
        contextAfter:
          'Centuries of spherical geometry, astronomical tables, and botanical pharmacopeias survived the collapse of empires to illuminate the Renaissance.',
        background: { type: 'paper', value: '#ECE6DA' },
        durationInFrames: 16,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'mono',
        fontSize: 58,
      },
      {
        id: 'h3',
        contextBefore:
          'ANTIKYTHERA MECHANISM RESTORATION — Recovered from an Aegean shipwreck, this bronze clockwork mechanism containing over thirty differential gears proved ancient civilizations built sophisticated analog computers.',
        text: `Every ancient instrument points toward ${anchor}.`,
        anchorWord: anchor,
        contextAfter:
          'Precision bronze gear trains predicted solar eclipses, lunar phases, and planetary orbits with astonishing clockwork accuracy centuries ahead of its time.',
        background: { type: 'paper', value: '#F9F6EE' },
        durationInFrames: 24,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'sans',
        fontSize: 64,
      },
    ],
  },
  vox: {
    id: 'vox',
    name: 'Vox Kinetic Style',
    generateBeats: (anchor = 'match cut') => [
      {
        id: 'v1',
        contextBefore:
          'VOX EDITORIAL LAB · INVESTIGATIVE SERIES — Kinetic motion typography paired with high-contrast highlighter wipes and unbroken camera pans drives modern documentary retention.',
        text: `This signature ${anchor} drives maximum narrative retention.`,
        anchorWord: anchor,
        contextAfter:
          'By anchoring the viewers gaze to a single geometric axis, visual storytellers explain complex macroeconomic and cultural forces with effortless clarity.',
        background: { type: 'paper', value: '#F5F1E8' },
        durationInFrames: 18,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'serif',
        fontSize: 62,
      },
      {
        id: 'v2',
        contextBefore:
          'DIGITAL MONOGRAPH · SEC. 8 — High-speed archival document reveals with paper textures and fluid rotating title cards establish authority and cinematic immersion.',
        text: `The editorial ${anchor} transforms raw data into storytelling.`,
        anchorWord: anchor,
        contextAfter:
          'Spectators process intricate historical evidence seamlessly when typography fluidly rotates across optical cut boundaries.',
        background: { type: 'paper', value: '#ECE7DC' },
        durationInFrames: 16,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'mono',
        fontSize: 58,
      },
      {
        id: 'v3',
        contextBefore:
          'VISUAL JOURNALISM FORUM — Continuous virtual camera drift guarantees the spectator never feels the boundary between distinct scenes or evidence exhibits.',
        text: `The ${anchor} dissolves boundaries into pure momentum.`,
        anchorWord: anchor,
        contextAfter:
          'Zero velocity reset, vibrant marker accents, and optical precision define the new standard for viral cinematic typography.',
        background: { type: 'paper', value: '#FAF7F0' },
        durationInFrames: 24,
        highlightColor: '#FFE500',
        highlightStyle: 'marker',
        fontStyle: 'sans',
        fontSize: 64,
      },
    ],
  },
};

export function getDynamicBeats(
  topic = 'cinema',
  anchorWord = 'match cut',
  customText = '',
  highlightColor = '#FFE500'
): Beat[] {
  const resolvedAnchor =
    anchorWord && anchorWord.trim().length > 0
      ? anchorWord.trim()
      : 'match cut';

  if (customText && customText.trim().length > 0) {
    const lines = customText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const paperTones = ['#F5F1E8', '#ECE7DC', '#FAF7F0', '#F2EDE3', '#F8F5EE'];
    const fontCycle: Array<'serif' | 'mono' | 'serif' | 'sans' | 'serif'> = [
      'serif',
      'mono',
      'serif',
      'sans',
      'serif',
    ];

    const contextSnippets = [
      {
        before:
          'ARCHIVAL DISPATCH · SPECIAL INVESTIGATION — In modern documentary editing, kinetic transitions maintain optical momentum across scene boundaries, guiding the viewer with unbroken camera drift.',
        after:
          'Every single frame carries optical velocity forward into the next scene without cognitive friction, locking the audience into an unbroken narrative flow.',
      },
      {
        before:
          'EDITORIAL NOTES · SECTION 14 — By preserving rotational velocity and focal placement across the cut point, biological persistence tricks the visual cortex into seamless continuity.',
        after:
          'The viewer tracks the continuous kinetic motion without consciously noticing that the entire background geometry and historical epoch have instantly swapped underneath.',
      },
      {
        before:
          'THE MOTION MANIFESTO — From classical cinema montages to contemporary digital journalism, the invisible match cut remains visual storytelling’s most elegant optical illusion.',
        after:
          'One continuous virtual camera move, zero velocity reset, and mathematically flawless anchor tracking across time and motion.',
      },
    ];

    return paceBeats(lines.map((line, idx) => {
      const isHero = idx === lines.length - 1;
      const snippet = contextSnippets[idx % contextSnippets.length];
      const lineText = line.toLowerCase().includes(resolvedAnchor.toLowerCase())
        ? line
        : `${line} ${resolvedAnchor}`;

      return {
        id: `custom_${idx + 1}`,
        contextBefore: snippet.before,
        text: lineText,
        anchorWord: resolvedAnchor,
        contextAfter: snippet.after,
        background: {
          type: 'paper',
          value: paperTones[idx % paperTones.length],
        },
        durationInFrames: isHero ? 24 : 17,
        highlightColor,
        highlightStyle: 'marker',
        fontStyle: fontCycle[idx % fontCycle.length],
        fontSize: 62,
      };
    }));
  }

  const template = TOPIC_TEMPLATES[topic] || TOPIC_TEMPLATES.cinema;
  return paceBeats(template.generateBeats(resolvedAnchor));
}

export const TOPIC_PRESETS = {
  cinema: { id: 'cinema', name: 'Cinema', beats: TOPIC_TEMPLATES.cinema.generateBeats('match cut') },
  cosmos: { id: 'cosmos', name: 'Cosmos', beats: TOPIC_TEMPLATES.cosmos.generateBeats('event horizon') },
  brain: { id: 'brain', name: 'Brain', beats: TOPIC_TEMPLATES.brain.generateBeats('rewires itself') },
  history: { id: 'history', name: 'History', beats: TOPIC_TEMPLATES.history.generateBeats('true north') },
};
