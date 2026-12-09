export type TemplateGroup = 'Typography' | 'Maps' | 'Social' | 'Data' | 'Broadcast' | 'Diagrams';

export type Template = {
  id: string;
  name: string;
  category: string;
  group: TemplateGroup;
  description: string;
  duration: string;
  aspect: '9:16' | '16:9';
  aspects: readonly ['9:16', '16:9'];
  mood: string;
  accent: string;
  badge: string;
  tags: string[];
  /** Default on-screen text for canvas templates (also the studio's starting prompt). */
  sampleText?: string;
  /** Short hint shown under the studio text box. */
  textHint?: string;
  /** Kept for saved projects, but not listed in the gallery. */
  hidden?: boolean;
  /** Separate inputs in the editor. Their values are joined into the on-screen text. */
  fields?: TemplateField[];
  /** Turns the on-screen text into field values. Defaults to splitting on "|". */
  parseFields?: (text: string) => string[];
  /** Turns field values into the on-screen text. Defaults to joining with " | ". */
  composeFields?: (values: string[]) => string;
  /** Colour variants offered in the editor. The first one is the default look. */
  palettes?: TemplatePalette[];
  /** Label for the photo slot, or false when the template ignores media. */
  media?: TemplateMedia | false;
  /** Paper / background colour of the active palette. */
  paper?: string;
  /** Main text colour of the active palette. */
  ink?: string;
  /** Name of the palette the template opens in. */
  defaultPalette?: string;
  /** Second accent, for templates that compare two sides. */
  accent2?: string;
  /** Point of interest in the photo (0–1 across and down). The crop centres on it in every aspect. */
  focus?: { x: number; y: number };
  /** Size of the annotation circle, as a share of the photo's short side. */
  focusSize?: number;
  /** Extra zoom on the photo, 1 = just covers the frame. */
  photoZoom?: number;
};

/** What the editor's photo panel offers: a focus point, and for "circle" a circle size too. */
export type TemplateMedia = { label: string; hint: string; pick?: 'focus' | 'circle'; defaultImage?: string };

export type TemplateField = {
  label: string;
  /** "choice": pick one of `options` instead of typing. */
  kind?: 'text' | 'choice';
  options?: string[];
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  maxLength?: number;
};

export type TemplatePalette = { name: string; accent: string; accent2?: string; paper?: string; ink?: string };

const HIGHLIGHTERS: TemplatePalette[] = [
  { name: 'Yellow', accent: '#FFD21F' },
  { name: 'Pink', accent: '#FF8FBF' },
  { name: 'Mint', accent: '#7FE3A8' },
  { name: 'Sky', accent: '#8CCBFF' },
  { name: 'Orange', accent: '#FFA24C' },
];

/** Same pattern the Ranked Bars renderer uses to read "Label value". */
const BAR_ROW = /^(.*?)[\s:=]+(-?\d[\d,]*(?:\.\d+)?)\s*(%|[a-zA-Z]{1,3})?$/;

const PAPERS: TemplatePalette[] = [
  { name: 'Yellow', accent: '#FFD21F' },
  { name: 'Coral', accent: '#FF7A59' },
  { name: 'Mint', accent: '#7FE3A8' },
  { name: 'Sky', accent: '#8CCBFF' },
  { name: 'Night', accent: '#FFD21F', paper: '#161616', ink: '#F2EEE6' },
];

const DIAGRAM_STYLES: TemplatePalette[] = [
  { name: 'Yellow', accent: '#FFD21F' },
  { name: 'Coral', accent: '#FF7A59' },
  { name: 'Mint', accent: '#7FE3A8' },
  { name: 'Sky', accent: '#8CCBFF' },
  { name: 'Blueprint', accent: '#FFD21F', paper: '#1D3557', ink: '#EEF3FA' },
  { name: 'Chalkboard', accent: '#F4D35E', paper: '#24312B', ink: '#F1EFE6' },
];

const numbered = (count: number, label: string, placeholder: string, maxLength = 60): TemplateField[] =>
  Array.from({ length: count }, (_, i) => ({ label: `${label} ${i + 1}`, placeholder: i < 2 ? placeholder : 'Optional', maxLength }));

const barRows = (count: number): TemplateField[] =>
  Array.from({ length: count }, (_, i) => ({ label: `Bar ${i + 1}`, placeholder: i < 2 ? 'Label  value' : 'Optional', maxLength: 40 }));

export const templateGroups: TemplateGroup[] = ['Typography', 'Social', 'Data', 'Diagrams', 'Broadcast', 'Maps'];

const templateList: Template[] = [
  {
    id: 'match-cut-animation',
    name: 'Match Cut Typography',
    category: 'Editorial Match Cut',
    group: 'Typography',
    description: 'Continuous virtual camera drift with rotating editorial typography, animated yellow marker highlight wipes, and seamless optical match cuts across scenes.',
    duration: '3.0s · 92f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Editorial kinetic',
    accent: '#FFE500',
    badge: 'Viral',
    tags: ['typography', 'yellow highlight', 'match cut', 'vox style', 'kinetic type'],
  },
  {
    id: 'map-reveal-animation',
    name: 'Map Reveal Animation',
    category: 'Map Reveal',
    group: 'Maps',
    description: 'Cinematic 2.5D map zoom with glowing neon state borders, drifting atmospheric weather clouds, and dynamic person cutout pop-out with two-tier gold badge.',
    duration: '5.0s · 150f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Cinematic Geo',
    accent: '#00E5FF',
    badge: 'Featured',
    tags: ['geo', 'person reveal', 'india map', 'satellite', 'neon glow'],
  },
  {
    id: 'kinetic-word-stack',
    hidden: true,
    name: 'Kinetic Word Stack',
    category: 'Kinetic Type',
    group: 'Typography',
    description: 'Words slam in one by one and lock into a full-bleed stack, alternating ink and highlight blocks while the camera pushes in.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Loud and punchy',
    accent: '#C6F432',
    badge: 'New',
    tags: ['typography', 'kinetic type', 'hook', 'reels'],
    sampleText: 'Stop scrolling. This changes everything.',
    textHint: 'Short sentence — each word becomes its own beat.',
  },
  {
    id: 'quote-card',
    hidden: true,
    name: 'Editorial Quote Card',
    category: 'Quote Card',
    group: 'Typography',
    description: 'Warm paper card with an oversized quotation mark, word-by-word reveal, and a signature attribution line.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Calm editorial',
    accent: '#FA4D3D',
    badge: 'New',
    tags: ['typography', 'quote', 'testimonial', 'podcast clip'],
    sampleText: 'Good motion leaves room for the idea. — MotionForge Studio',
    textHint: 'Use “Quote — Author” to add an attribution.',
  },
  {
    id: 'glitch-title',
    hidden: true,
    name: 'Glitch Title',
    category: 'Glitch Reveal',
    group: 'Typography',
    description: 'RGB-split slices and scanline jitter resolve into a crisp title, with micro-glitch aftershocks before the outro.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Cyber, tense',
    accent: '#FF2BD6',
    badge: 'New',
    tags: ['typography', 'glitch', 'gaming', 'tech intro'],
    sampleText: 'SYSTEM ONLINE',
    textHint: 'One to three words read best.',
  },
  {
    id: 'neon-sign',
    hidden: true,
    name: 'Neon Sign',
    category: 'Neon Glow',
    group: 'Typography',
    description: 'Glass tubes flicker to life on a dark brick wall, then hold a warm glow with a soft breathing pulse.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Nightlife glow',
    accent: '#FF3EA5',
    badge: 'New',
    tags: ['typography', 'neon', 'event', 'night'],
    sampleText: 'Open late | Friday sessions',
    textHint: 'Use “Main | Subline” for a second tube line.',
  },
  {
    id: 'countdown-launch',
    hidden: true,
    name: 'Countdown Launch',
    category: 'Countdown',
    group: 'Social',
    description: 'Three-two-one with a sweeping progress ring and punch-in numerals, landing on your launch headline.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Anticipation',
    accent: '#FF5A36',
    badge: 'New',
    tags: ['countdown', 'launch', 'product', 'event', 'social'],
    sampleText: 'Drop 04 is live',
    textHint: 'The headline that lands after “1”.',
  },
  {
    id: 'stat-counter',
    hidden: true,
    name: 'Social Stats Counter',
    category: 'Stat Counter',
    group: 'Data',
    description: 'A big number counts up inside a progress ring with a rising sparkline — perfect for milestones and growth posts.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Celebratory data',
    accent: '#2BD47D',
    badge: 'New',
    tags: ['data', 'counter', 'milestone', 'followers', 'growth', 'social'],
    sampleText: '125K followers this year',
    textHint: 'Start with a number, e.g. “2.4M views”, “87% faster”.',
  },
  {
    id: 'audiogram',
    hidden: true,
    name: 'Audiogram Waveform',
    category: 'Audiogram',
    group: 'Social',
    description: 'Podcast-style card with a living waveform, karaoke captions, and a progress scrubber. Add a reference image for the cover.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Conversational',
    accent: '#8B7CFF',
    badge: 'New',
    tags: ['audio', 'podcast', 'captions', 'waveform', 'social'],
    sampleText: 'The best ideas start as a messy first draft',
    textHint: 'The caption line that gets highlighted word by word.',
  },
  {
    id: 'lower-third',
    hidden: true,
    name: 'Clean Lower Third',
    category: 'Lower Third',
    group: 'Broadcast',
    description: 'A two-tier name plate wipes in over your footage, holds, and exits cleanly. Drop in a reference video as the background.',
    duration: '7.0s · 210f',
    aspect: '16:9',
    aspects: ['9:16', '16:9'],
    mood: 'Broadcast clean',
    accent: '#3E7BFA',
    badge: 'New',
    tags: ['broadcast', 'lower third', 'interview', 'name tag'],
    sampleText: 'Priya Sharma | Founder, Northwind Studio',
    textHint: 'Use “Name | Role”.',
  },
  {
    id: 'news-ticker',
    hidden: true,
    name: 'Breaking News Ticker',
    category: 'News Ticker',
    group: 'Broadcast',
    description: 'Breaking banner, headline plate, live clock, and a looping ticker crawl — newsroom energy for announcements.',
    duration: '7.0s · 210f',
    aspect: '16:9',
    aspects: ['9:16', '16:9'],
    mood: 'Urgent',
    accent: '#E5203A',
    badge: 'New',
    tags: ['broadcast', 'news', 'ticker', 'announcement'],
    sampleText: 'MotionForge ships 10 new templates',
    textHint: 'Your headline — it also feeds the ticker crawl.',
  },
  {
    id: 'before-after',
    hidden: true,
    name: 'Before / After Split',
    category: 'Split Compare',
    group: 'Data',
    description: 'A sweeping divider compares a muted “before” against a vivid “after”. Upload one image and we grade both sides.',
    duration: '7.0s · 210f',
    aspect: '16:9',
    aspects: ['9:16', '16:9'],
    mood: 'Transformation',
    accent: '#FF9F1C',
    badge: 'New',
    tags: ['data', 'compare', 'before after', 'product', 'transformation'],
    sampleText: 'Same shot. New grade.',
    textHint: 'A short title above the comparison.',
  },
  {
    id: 'news-clipping',
    name: 'Newspaper Clipping',
    category: 'Explainer Kit',
    group: 'Broadcast',
    description: 'A torn newspaper clipping drops onto a dark desk, gets taped down, and a yellow marker sweeps the headline while the camera pushes in. The Vox documentary look.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Documentary',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['explainer', 'newspaper', 'vox style', 'highlight', 'documentary', 'history'],
    sampleText: 'The city that ran out of water | How a growing metro drained its lakes in just twenty years | The Daily Chronicle',
    textHint: 'Headline | sub-headline. Upload a photo to print it in the clipping.',
    fields: [
      { label: 'Headline', placeholder: 'The city that ran out of water', maxLength: 70 },
      { label: 'Sub-headline', placeholder: 'One line under the headline', multiline: true, maxLength: 110 },
      { label: 'Newspaper name', placeholder: 'The Daily Chronicle', maxLength: 32 },
    ],
    palettes: HIGHLIGHTERS,
    media: { label: 'Photo in the clipping', hint: 'Prints in black and white with a halftone. Tap the photo to choose what stays in frame.', pick: 'focus' },
  },
  {
    id: 'photo-annotate',
    name: 'Photo Annotation',
    category: 'Explainer Kit',
    group: 'Broadcast',
    description: 'A photo print lands on paper, a red pen circles the detail, an arrow and a marker label call it out, and a typewriter caption types underneath.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Investigative',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['explainer', 'annotation', 'red circle', 'evidence', 'vox style', 'photo'],
    sampleText: 'This is where it started | Satellite view, recorded this morning',
    textHint: 'Label | caption. Upload a photo or screenshot to annotate.',
    fields: [
      { label: 'Callout label', placeholder: 'This is where it started', maxLength: 40 },
      { label: 'Caption', placeholder: 'Typed under the photo', multiline: true, maxLength: 90 },
    ],
    palettes: HIGHLIGHTERS,
    media: { label: 'Photo or screenshot', hint: 'Tap the photo where the red circle should go. It stays on that spot in 16:9 and 9:16.', pick: 'circle', defaultImage: '/asset/satellite-relief.jpg' },
  },
  {
    id: 'year-odometer',
    name: 'Year Odometer',
    category: 'Timeline',
    group: 'Data',
    description: 'Mechanical digit tiles roll from one year to another with motion blur, a timeline ruler scrolls under a red playhead, and a highlighted caption lands.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Time travel',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['timeline', 'history', 'years', 'odometer', 'explainer', 'then vs now'],
    sampleText: '1947 → 2026 | Seventy-nine years of change',
    textHint: 'Start year → end year | caption.',
    fields: [
      { label: 'From year', placeholder: '1947', maxLength: 6 },
      { label: 'To year', placeholder: '2026', maxLength: 6 },
      { label: 'Caption', placeholder: 'Seventy-nine years of change', multiline: true, maxLength: 80 },
    ],
    parseFields: (text) => {
      const nums = text.match(/\d+/g) ?? [];
      const caption = text.split('|').slice(1).join(' | ').trim();
      return [nums[0] ?? '', nums[1] ?? '', caption];
    },
    composeFields: ([from, to, caption]) => `${from || '1990'} → ${to || '2026'} | ${caption}`,
    palettes: HIGHLIGHTERS,
    media: false,
  },
  {
    id: 'search-typing',
    name: 'Search Query',
    category: 'Hook Opener',
    group: 'Social',
    description: 'A clean search bar types your question with a human rhythm, suggestions drop down, a cursor clicks, and the question lands as a big highlighted headline.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Curious hook',
    accent: '#2F6BFF',
    badge: 'New',
    tags: ['hook', 'search', 'question', 'typing', 'reels', 'explainer opener'],
    sampleText: 'why do cats knock things off tables',
    textHint: 'The question your video answers.',
    fields: [{ label: 'Search question', placeholder: 'why do cats knock things off tables', multiline: true, maxLength: 70 }],
    parseFields: (text) => [text],
    composeFields: ([query]) => query,
    palettes: [
      { name: 'Blue', accent: '#2F6BFF' },
      { name: 'Red', accent: '#E8382B' },
      { name: 'Green', accent: '#1E9E5A' },
      { name: 'Violet', accent: '#7B4DFF' },
      { name: 'Ink', accent: '#16181D' },
    ],
    media: false,
  },
  {
    id: 'ranked-bars',
    name: 'Ranked Bars',
    category: 'Bar Chart',
    group: 'Data',
    description: 'An editorial bar chart on paper: bars grow in rank order with counting values, the leader in highlight yellow, then a red pen circles the winner.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Data story',
    accent: '#FFC21A',
    badge: 'New',
    tags: ['data', 'bar chart', 'ranking', 'comparison', 'vox style', 'infographic'],
    sampleText: 'India 1441 | China 1425 | USA 341 | Indonesia 279 | Pakistan 245 | Most populous countries (millions)',
    textHint: 'Label value | Label value | … | Title. Up to 7 bars.',
    fields: [{ label: 'Chart title', placeholder: 'Most populous countries (millions)', maxLength: 60 }, ...barRows(6)],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim()).filter(Boolean);
      const rows = parts.filter((part) => BAR_ROW.test(part));
      const title = parts.find((part) => !BAR_ROW.test(part)) ?? '';
      return [title.replace(/\u200b/g, ''), ...Array.from({ length: 6 }, (_, i) => rows[i] ?? '')];
    },
    // A zero-width space stops a title such as "Sales 2024" from being read as a bar.
    composeFields: ([title, ...rows]) => [...rows.filter((row) => row.trim()), BAR_ROW.test(title) ? `${title}\u200b` : title].join(' | '),
    palettes: [
      { name: 'Yellow', accent: '#FFC21A' },
      { name: 'Coral', accent: '#FF6B4A' },
      { name: 'Teal', accent: '#2BB5A0' },
      { name: 'Blue', accent: '#4C7DFF' },
      { name: 'Night', accent: '#FFC21A', paper: '#17181B', ink: '#F3EFE6' },
    ],
    media: false,
  },
  {
    id: 'poster-cutout',
    name: 'Editorial Poster',
    category: 'Text Behind Subject',
    group: 'Social',
    description: 'A giant condensed word rises behind a cut-out portrait on a printed poster with a colour disc and a caption tag. Upload a transparent PNG.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Bold editorial',
    accent: '#E5402F',
    badge: 'New',
    tags: ['poster', 'text behind', 'cutout', 'portrait', 'editorial', 'thumbnail'],
    sampleText: 'Focus | Do the work nobody sees',
    textHint: 'BIG WORD | caption. A transparent PNG person works best.',
    fields: [
      { label: 'Back text', hint: 'The giant word behind the person.', placeholder: 'FOCUS', maxLength: 16 },
      { label: 'Front caption', hint: 'The tag in front, at the bottom.', placeholder: 'Do the work nobody sees', multiline: true, maxLength: 60 },
    ],
    palettes: [
      { name: 'Tomato', accent: '#E5402F', paper: '#E9E1D0', ink: '#141311' },
      { name: 'Cobalt', accent: '#2F5BEA', paper: '#ECE7DC', ink: '#11131A' },
      { name: 'Forest', accent: '#2E7D55', paper: '#E6E2D3', ink: '#121512' },
      { name: 'Mustard', accent: '#E9AE17', paper: '#F1EADB', ink: '#16130C' },
      { name: 'Blush', accent: '#F09AA9', paper: '#F5EDE6', ink: '#1A1214' },
      { name: 'Noir', accent: '#B8322A', paper: '#151413', ink: '#F2EDE3' },
    ],
    media: { label: 'Portrait', hint: 'A transparent PNG of a person sits in front of the word. A normal photo becomes a full-bleed duotone; tap it to choose what stays in frame.', pick: 'focus' },
  },
  {
    id: 'document-reveal',
    name: 'Document Evidence',
    category: 'Explainer Kit',
    group: 'Broadcast',
    description: 'A typed document slides onto the desk, lines are blacked out, the key sentence gets highlighted and bracketed in red pen, and a rubber stamp lands. For citing reports, leaks and court papers.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Investigative',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['document', 'evidence', 'highlight', 'redacted', 'report', 'investigation', 'vox style'],
    sampleText: 'Internal review of supply contracts | Two accounts could not be traced to any signed approval. | Confidential',
    textHint: 'Document title | the sentence to highlight | stamp word.',
    fields: [
      { label: 'Document title', placeholder: 'Internal review of supply contracts', maxLength: 70 },
      { label: 'Key sentence', hint: 'Highlighted and bracketed in red pen.', placeholder: 'The sentence your video is about', multiline: true, maxLength: 140 },
      { label: 'Stamp', hint: 'Leave empty for no stamp.', placeholder: 'Confidential', maxLength: 16 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
    },
    palettes: HIGHLIGHTERS,
    media: false,
  },
  {
    id: 'pull-quote',
    name: 'Pull Quote',
    category: 'Quote',
    group: 'Typography',
    description: 'A large serif quote builds line by line, the words that matter get a marker sweep, and the speaker slides in with a round portrait, name and role.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Editorial',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['quote', 'interview', 'testimonial', 'serif', 'highlight', 'podcast clip'],
    sampleText: 'We did not set out to change the city. We set out to fix one street, and then the next. | fix one street | Asha Menon | Urban planner',
    textHint: 'Quote | words to highlight | name | role.',
    fields: [
      { label: 'Quote', placeholder: 'What they said', multiline: true, maxLength: 180 },
      { label: 'Highlight words', hint: 'Must appear in the quote exactly. Leave empty for none.', placeholder: 'fix one street', maxLength: 50 },
      { label: 'Name', placeholder: 'Asha Menon', maxLength: 40 },
      { label: 'Role', placeholder: 'Urban planner', maxLength: 50 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? '', parts[3] ?? ''];
    },
    palettes: [
      { name: 'Cream', accent: '#FFD21F' },
      { name: 'Sage', accent: '#B9D8A8', paper: '#E9ECE2', ink: '#18201A' },
      { name: 'Rose', accent: '#F7B2BD', paper: '#F5ECE8', ink: '#221618' },
      { name: 'Night', accent: '#FFD21F', paper: '#151515', ink: '#F2EEE6' },
    ],
    media: { label: 'Speaker photo', hint: 'Shown in the round badge. A transparent PNG or a normal photo both work.', pick: 'focus' },
  },
  {
    id: 'big-number',
    name: 'Big Number',
    category: 'Stat',
    group: 'Data',
    description: 'One figure counts up in tall condensed type, gets a red-pen underline, and the line underneath is highlighted. Optional context and source lines follow.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Data story',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['statistic', 'number', 'counter', 'data', 'fact', 'explainer'],
    sampleText: '2.1 billion | people still cook over an open fire | That is about one in four people on Earth | Source: WHO, 2024',
    textHint: 'Number | what it means | context | source.',
    fields: [
      { label: 'Number', hint: 'Symbols and units are kept: $4.2B, 73%, 1,200 km.', placeholder: '2.1 billion', maxLength: 20 },
      { label: 'What it means', placeholder: 'people still cook over an open fire', multiline: true, maxLength: 80 },
      { label: 'Context', hint: 'Optional comparison line.', placeholder: 'That is about one in four people on Earth', multiline: true, maxLength: 100 },
      { label: 'Source', hint: 'Optional.', placeholder: 'Source: WHO, 2024', maxLength: 60 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? '', parts[3] ?? ''];
    },
    palettes: PAPERS,
    media: false,
  },
  {
    id: 'timeline',
    name: 'Timeline',
    category: 'Timeline',
    group: 'Data',
    description: 'A line draws through up to five dates, each one popping in as the camera travels along it. Runs across in 16:9 and down in 9:16.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'History',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['timeline', 'history', 'dates', 'chronology', 'milestones', 'explainer'],
    sampleText: 'How the internet grew up | 1969 First message sent | 1991 The web goes public | 2007 Phones get the internet | 2026 Most people are online',
    textHint: 'Title | date event | date event | …',
    fields: [{ label: 'Title', placeholder: 'How the internet grew up', maxLength: 60 }, ...numbered(5, 'Event', '1969 First message sent')],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', ...Array.from({ length: 5 }, (_, i) => parts[i + 1] ?? '')];
    },
    composeFields: ([title, ...events]) => [title, ...events.filter((event) => event.trim())].join(' | '),
    palettes: PAPERS,
    media: false,
  },
  {
    id: 'message-thread',
    name: 'Message Thread',
    category: 'Social Proof',
    group: 'Social',
    description: 'A chat thread plays out with typing dots and popping bubbles, then the camera leans in and a red pen circles the message that matters.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Story hook',
    accent: '#2F6BFF',
    badge: 'New',
    tags: ['chat', 'messages', 'conversation', 'story', 'hook', 'reels'],
    sampleText: 'Maya | Did you see the water bill this month? | No, why? | It tripled. Same usage as last year. | | | | tripled',
    textHint: 'Name | their message | your reply | … | words to circle.',
    fields: [
      { label: 'Contact name', placeholder: 'Maya', maxLength: 30 },
      { label: 'Them', placeholder: 'Did you see the water bill this month?', multiline: true, maxLength: 120 },
      { label: 'You', placeholder: 'No, why?', multiline: true, maxLength: 120 },
      { label: 'Them ', placeholder: 'Optional', multiline: true, maxLength: 120 },
      { label: 'You ', placeholder: 'Optional', multiline: true, maxLength: 120 },
      { label: 'Them  ', placeholder: 'Optional', multiline: true, maxLength: 120 },
      { label: 'You  ', placeholder: 'Optional', multiline: true, maxLength: 120 },
      { label: 'Circle the message with', hint: 'A word from the message to circle. Empty circles the last one.', placeholder: 'tripled', maxLength: 40 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 8 }, (_, i) => parts[i] ?? '');
    },
    palettes: [
      { name: 'Blue', accent: '#2F6BFF' },
      { name: 'Green', accent: '#1E9E5A' },
      { name: 'Violet', accent: '#7B4DFF' },
      { name: 'Graphite', accent: '#2B2B2E' },
    ],
    media: false,
  },
  {
    id: 'versus',
    name: 'Versus',
    category: 'Comparison',
    group: 'Data',
    description: 'Two names face off at the top; rows of stats grow outward as bars from a centre line, and the biggest gap gets circled in red pen.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Head to head',
    accent: '#FF5A36',
    badge: 'New',
    tags: ['versus', 'comparison', 'vs', 'head to head', 'data', 'bars'],
    sampleText: 'Trains | Planes | Hours door to door: 5.5 vs 4 | CO₂ per seat (kg): 14 vs 120 | Ticket price ($): 60 vs 95',
    textHint: 'Left name | right name | Label: 10 vs 20 | …',
    fields: [
      { label: 'Left side', placeholder: 'Trains', maxLength: 24 },
      { label: 'Right side', placeholder: 'Planes', maxLength: 24 },
      ...numbered(5, 'Row', 'Ticket price ($): 60 vs 95'),
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 7 }, (_, i) => parts[i] ?? '');
    },
    composeFields: ([a, b, ...rows]) => [a, b, ...rows.filter((row) => row.trim())].join(' | '),
    palettes: [
      { name: 'Coral / Blue', accent: '#FF5A36', accent2: '#2F6BFF' },
      { name: 'Gold / Ink', accent: '#E9AE17', accent2: '#2B2B2E' },
      { name: 'Green / Purple', accent: '#1E9E5A', accent2: '#7B4DFF' },
      { name: 'Night', accent: '#FFC21A', accent2: '#8CCBFF', paper: '#151515', ink: '#F2EEE6' },
    ],
    media: false,
  },
  {
    id: 'process-flow',
    name: 'Process Flow',
    category: 'Diagram',
    group: 'Diagrams',
    description: 'Numbered steps connect one by one: the pen draws each arrow, the next card pops in and lights up, and the camera glides along before pulling back to the whole flow.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'How it works',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['flowchart', 'process', 'steps', 'diagram', 'how it works', 'explainer'],
    sampleText: 'What happens when you pay by card | You tap “buy” | The store asks your bank | The bank checks your balance | Money is held for the store | The order ships',
    textHint: 'Title | step | step | … (2 to 6 steps)',
    fields: [{ label: 'Title', hint: 'Leave empty for no title.', placeholder: 'What happens when you pay by card', maxLength: 60 }, ...numbered(6, 'Step', 'The store asks your bank', 60)],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 7 }, (_, i) => parts[i] ?? '');
    },
    composeFields: ([title, ...steps]) => [title, ...steps.filter((step) => step.trim())].join(' | '),
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'decision-tree',
    name: 'Yes / No Decision',
    category: 'Diagram',
    group: 'Diagrams',
    description: 'A question splits into two labelled branches, each ending in an outcome. Then one answer is chosen: it lights up and gets circled in red pen while the other fades back.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Choice',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['decision', 'flowchart', 'yes no', 'branch', 'diagram', 'choice'],
    sampleText: 'Is the repair under half the price of a new one? | Yes | Repair it and keep it running | No | Trade it in and recycle the old one | Yes',
    textHint: 'Question | branch | outcome | branch | outcome | answer to highlight',
    fields: [
      { label: 'Question', placeholder: 'Is the repair under half the price of a new one?', multiline: true, maxLength: 90 },
      { label: 'Left branch', placeholder: 'Yes', maxLength: 16 },
      { label: 'Left outcome', placeholder: 'Repair it and keep it running', multiline: true, maxLength: 70 },
      { label: 'Right branch', placeholder: 'No', maxLength: 16 },
      { label: 'Right outcome', placeholder: 'Trade it in and recycle the old one', multiline: true, maxLength: 70 },
      { label: 'Highlight answer', hint: 'Type a branch name to light it up, or leave empty to show both equally.', placeholder: 'Yes', maxLength: 16 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 6 }, (_, i) => parts[i] ?? '');
    },
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'mind-map',
    name: 'Mind Map',
    category: 'Diagram',
    group: 'Diagrams',
    description: 'One idea in the middle, up to six causes or parts around it. Lines reach out one at a time, each card lights up as it lands, then the camera pulls back to the full map.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Big picture',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['mind map', 'hub', 'causes', 'reasons', 'diagram', 'explainer'],
    sampleText: 'Why rents keep rising | Too few new homes | Low interest years | Short-term lets | Wages moved to cities | Zoning rules',
    textHint: 'Centre idea | idea | idea | … (2 to 6 ideas)',
    fields: [{ label: 'Centre idea', placeholder: 'Why rents keep rising', maxLength: 50 }, ...numbered(6, 'Idea', 'Too few new homes', 50)],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 7 }, (_, i) => parts[i] ?? '');
    },
    composeFields: ([centre, ...ideas]) => [centre, ...ideas.filter((idea) => idea.trim())].join(' | '),
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'feedback-loop',
    name: 'Feedback Loop',
    category: 'Diagram',
    group: 'Diagrams',
    description: 'Three to five stages join into a circle. When the loop closes its name is highlighted in the middle, and a dot starts running round it, faster each lap.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Vicious cycle',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['loop', 'cycle', 'feedback', 'vicious cycle', 'diagram', 'systems'],
    sampleText: 'The traffic loop | A new road is built | Driving gets quicker | More people drive | Traffic is back',
    textHint: 'Loop name | stage | stage | … (3 to 5 stages)',
    fields: [{ label: 'Loop name', placeholder: 'The traffic loop', maxLength: 36 }, ...numbered(5, 'Stage', 'More people drive', 50)],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 6 }, (_, i) => parts[i] ?? '');
    },
    composeFields: ([name, ...stages]) => [name, ...stages.filter((stage) => stage.trim())].join(' | '),
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'chapter-card',
    name: 'Chapter Card',
    category: 'Chapter',
    group: 'Typography',
    description: 'A giant chapter number slides in off the frame edge with a print-style outline, a rule draws out and the title rises line by line. Light or dark backdrop, or your own picture.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Documentary',
    accent: '#E0703A',
    badge: 'New',
    tags: ['chapter', 'title card', 'section', 'part', 'documentary', 'youtube'],
    sampleText: '02 | The year everything moved online | How a stopgap became the normal way to work | Light',
    textHint: 'Number | title | subtitle | Light or Dark.',
    fields: [
      { label: 'Chapter number', hint: 'Short works best: 02, II, 3.', placeholder: '02', maxLength: 8 },
      { label: 'Title', placeholder: 'The year everything moved online', multiline: true, maxLength: 70 },
      { label: 'Subtitle', hint: 'Optional.', placeholder: 'How a stopgap became the normal way to work', maxLength: 80 },
      { label: 'Background', kind: 'choice', options: ['Light', 'Dark'], hint: 'Upload a picture under Media to use your own instead.' },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? '', /^dark/i.test(parts[3] ?? '') ? 'Dark' : 'Light'];
    },
    palettes: [
      { name: 'Ember', accent: '#E0703A' },
      { name: 'Gold', accent: '#D9A441' },
      { name: 'Coral', accent: '#FF7A59' },
      { name: 'Sage', accent: '#8FB996' },
      { name: 'Sky', accent: '#8CCBFF' },
    ],
    media: { label: 'Background picture', hint: 'Optional. Fills the frame behind the type and is softened so the text stays readable. Remove it to go back to Light or Dark.' },
  },
  {
    id: 'correction',
    name: 'Correction',
    category: 'Myth vs fact',
    group: 'Typography',
    description: 'A common claim is set in serif, then a red pen strikes it out line by line, an arrow points down and the real figure is written in with a highlighter.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Fact check',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['myth', 'fact check', 'correction', 'strikethrough', 'before after', 'explainer'],
    sampleText: 'Most of the plastic we recycle gets recycled | Fewer than one in ten plastic items ever is | Source: OECD Global Plastics Outlook',
    textHint: 'Claim | what is actually true | source.',
    fields: [
      { label: 'Claim', hint: 'What people believe. This gets struck out.', placeholder: 'Most of the plastic we recycle gets recycled', multiline: true, maxLength: 110 },
      { label: 'What is true', placeholder: 'Fewer than one in ten plastic items ever is', multiline: true, maxLength: 120 },
      { label: 'Source', hint: 'Optional.', placeholder: 'Source: OECD Global Plastics Outlook', maxLength: 60 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
    },
    palettes: PAPERS,
    media: false,
  },
  {
    id: 'checklist',
    name: 'Checklist',
    category: 'List',
    group: 'Diagrams',
    description: 'A ruled notepad page. Items fall in one after another, each gets a pen tick in turn, and any item starting with "x" is crossed out in red instead.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Practical',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['checklist', 'list', 'tips', 'steps', 'todo', 'notepad'],
    sampleText: 'Before you sign the lease | Test the water pressure | Ask who pays for repairs | x Pay the deposit in cash | Read the break clause',
    textHint: 'Title | item | item | … Start an item with "x " to cross it out.',
    fields: [
      { label: 'Title', placeholder: 'Before you sign the lease', maxLength: 50 },
      ...numbered(5, 'Item', 'Read the break clause', 44).map((field, i) => (i === 0 ? { ...field, hint: 'Start an item with "x " to cross it out in red.' } : field)),
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 6 }, (_, i) => parts[i] ?? '');
    },
    composeFields: ([title, ...items]) => [title, ...items.filter((item) => item.trim())].join(' | '),
    palettes: PAPERS,
    media: false,
  },
  {
    id: 'line-chart',
    name: 'Line Chart',
    category: 'Chart',
    group: 'Data',
    description: 'A clean line chart draws itself with the camera riding the pen, then pulls back. Pick growing or falling: the line goes green or red to match.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Trend',
    accent: '#1E9A4E',
    badge: 'New',
    tags: ['line chart', 'graph', 'trend', 'growth', 'decline', 'data'],
    sampleText: 'Homes sold each month | Growing',
    textHint: 'Title | Growing or Falling.',
    fields: [
      { label: 'Title', placeholder: 'Homes sold each month', maxLength: 60 },
      { label: 'Direction', kind: 'choice', options: ['Growing', 'Falling'] },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return [parts[0] ?? '', /^fall/i.test(parts[1] ?? '') ? 'Falling' : 'Growing'];
    },
    palettes: [
      { name: 'Paper', accent: '#1E9A4E' },
      { name: 'Night', accent: '#4ADE80', paper: '#151515', ink: '#F2EEE6' },
    ],
    media: false,
  },
  {
    id: 'spectrum',
    name: 'Spectrum Scale',
    category: 'Scale',
    group: 'Data',
    description: 'A graded bar draws in and its ruler ticks fall into place. A knob drops onto the scale, then slides from where things were to where they are now.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Where it stands',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['scale', 'spectrum', 'slider', 'rating', 'shift', 'comparison'],
    sampleText: 'How strict are the new building rules? | Relaxed | Strict | This year | 22 | 81',
    textHint: 'Question | left end | right end | marker label | start % | end %.',
    fields: [
      { label: 'Question', placeholder: 'How strict are the new building rules?', multiline: true, maxLength: 70 },
      { label: 'Left end', placeholder: 'Relaxed', maxLength: 18 },
      { label: 'Right end', placeholder: 'Strict', maxLength: 18 },
      { label: 'Marker label', hint: 'Optional.', placeholder: 'This year', maxLength: 22 },
      { label: 'Starts at', hint: '0 is the left end, 100 the right.', placeholder: '22', maxLength: 3 },
      { label: 'Ends at', placeholder: '81', maxLength: 3 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 6 }, (_, i) => parts[i] ?? '');
    },
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'receipt',
    name: 'Cost Receipt',
    category: 'Breakdown',
    group: 'Data',
    description: 'A till receipt prints up out of the slot one line at a time. The total adds itself up, gets a highlighter sweep and a red pen arrow.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'What it really costs',
    accent: '#FFD21F',
    badge: 'New',
    tags: ['receipt', 'cost', 'breakdown', 'price', 'budget', 'money'],
    sampleText: 'What a car really costs each month | $ | Loan payment: 410 | Insurance: 160 | Fuel: 140 | Parking: 90 | Repairs: 75',
    textHint: 'Heading | currency sign | up to five "item: amount" lines.',
    fields: [
      { label: 'Heading', placeholder: 'What a car really costs each month', multiline: true, maxLength: 60 },
      { label: 'Currency sign', hint: 'Optional: $, €, £, ₹.', placeholder: '$', maxLength: 3 },
      ...numbered(5, 'Line', 'Fuel: 140', 34),
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 7 }, (_, i) => parts[i] ?? '');
    },
    composeFields: (values) => {
      const [head = '', cur = '', ...lines] = values.map((value) => value.trim());
      return [head, cur, ...lines.filter(Boolean)].join(' | ');
    },
    palettes: PAPERS,
    media: false,
  },
  {
    id: 'share-donut',
    name: 'Share Donut',
    category: 'Chart',
    group: 'Data',
    description: 'A ring draws itself round, the share sweeps in while the number in the middle counts up, then the slice steps out of the ring and the key writes in.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Part of a whole',
    accent: '#7FE3A8',
    badge: 'New',
    tags: ['donut', 'pie chart', 'share', 'percent', 'part of whole', 'data'],
    sampleText: 'Where the town gets its power | 37 | Wind and solar | Everything else',
    textHint: 'Title | percent | share label | rest label.',
    fields: [
      { label: 'Title', placeholder: 'Where the town gets its power', multiline: true, maxLength: 60 },
      { label: 'Percent', placeholder: '37', maxLength: 3 },
      { label: 'Share label', placeholder: 'Wind and solar', maxLength: 28 },
      { label: 'Rest label', hint: 'Optional.', placeholder: 'Everything else', maxLength: 28 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 4 }, (_, i) => parts[i] ?? '');
    },
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'size-compare',
    name: 'Size Compare',
    category: 'Scale',
    group: 'Data',
    description: 'The camera starts close on a small circle so it looks big, then pulls all the way back to reveal how huge the other one is. Circles are sized by area, so the gap is honest.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Sense of scale',
    accent: '#8CCBFF',
    badge: 'New',
    tags: ['scale', 'size', 'comparison', 'circles', 'how big', 'zoom out'],
    sampleText: 'Water it takes to make | litres | A slice of bread | 40 | A beef burger | 2400',
    textHint: 'Title | unit | small item | its amount | big item | its amount.',
    fields: [
      { label: 'Title', placeholder: 'Water it takes to make', maxLength: 50 },
      { label: 'Unit', hint: 'Optional.', placeholder: 'litres', maxLength: 14 },
      { label: 'Small item', placeholder: 'A slice of bread', maxLength: 26 },
      { label: 'Small amount', placeholder: '40', maxLength: 12 },
      { label: 'Big item', placeholder: 'A beef burger', maxLength: 26 },
      { label: 'Big amount', placeholder: '2400', maxLength: 12 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 6 }, (_, i) => parts[i] ?? '');
    },
    palettes: DIAGRAM_STYLES,
    media: false,
  },
  {
    id: 'route-map',
    name: 'Route Map',
    category: 'Route',
    group: 'Maps',
    description: 'A drawn street map. A pin drops at the start, the camera rides the pen along the route, the end pin drops, then it pulls back and the trip length pops on.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'Getting there',
    accent: '#FF7A59',
    badge: 'New',
    tags: ['map', 'route', 'journey', 'commute', 'directions', 'distance'],
    sampleText: 'Home | Office | 14 km · 40 min by bus',
    textHint: 'Start | end | distance or time.',
    fields: [
      { label: 'Start', placeholder: 'Home', maxLength: 24 },
      { label: 'End', placeholder: 'Office', maxLength: 24 },
      { label: 'Distance or time', hint: 'Optional.', placeholder: '14 km · 40 min by bus', maxLength: 32 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 3 }, (_, i) => parts[i] ?? '');
    },
    palettes: PAPERS,
    media: false,
  },
  {
    id: 'calendar-date',
    name: 'Calendar Date',
    category: 'Date',
    group: 'Typography',
    description: 'A desk calendar drops in and its pages tear off one by one until the day you picked. A red pen rings the date and the caption writes in underneath.',
    duration: '7.0s · 210f',
    aspect: '9:16',
    aspects: ['9:16', '16:9'],
    mood: 'The day it happened',
    accent: '#FF7A59',
    badge: 'New',
    tags: ['calendar', 'date', 'day', 'anniversary', 'history', 'timeline'],
    sampleText: 'March | 11 | 2020 | The day offices across the country went quiet',
    textHint: 'Month | day | year | caption.',
    fields: [
      { label: 'Month', placeholder: 'March', maxLength: 12 },
      { label: 'Day', placeholder: '11', maxLength: 2 },
      { label: 'Year', hint: 'Optional. Adds the weekday.', placeholder: '2020', maxLength: 4 },
      { label: 'Caption', hint: 'Optional.', placeholder: 'The day offices across the country went quiet', multiline: true, maxLength: 80 },
    ],
    parseFields: (text) => {
      const parts = text.split('|').map((part) => part.trim());
      return Array.from({ length: 4 }, (_, i) => parts[i] ?? '');
    },
    palettes: PAPERS,
    media: false,
  },
];

/**
 * The colour style each template opens in. Spread across the range so the gallery shows
 * what the colour options can do before anyone opens the editor.
 */
const DEFAULT_STYLE: Record<string, string> = {
  receipt: 'Sky',
  'share-donut': 'Chalkboard',
  'size-compare': 'Sky',
  'route-map': 'Coral',
  'calendar-date': 'Coral',
  'news-clipping': 'Yellow',
  'photo-annotate': 'Orange',
  'year-odometer': 'Pink',
  'search-typing': 'Violet',
  'ranked-bars': 'Night',
  'poster-cutout': 'Cobalt',
  'document-reveal': 'Pink',
  'pull-quote': 'Sage',
  'big-number': 'Coral',
  timeline: 'Sky',
  'message-thread': 'Green',
  versus: 'Gold / Ink',
  'process-flow': 'Blueprint',
  'decision-tree': 'Coral',
  'mind-map': 'Mint',
  'feedback-loop': 'Chalkboard',
  'chapter-card': 'Ember',
  correction: 'Sky',
  checklist: 'Yellow',
  'line-chart': 'Paper',
  spectrum: 'Blueprint',
};

function withDefaultStyle(template: Template): Template {
  const name = DEFAULT_STYLE[template.id];
  const palette = name ? template.palettes?.find((item) => item.name === name) : undefined;
  if (!palette) return template;
  return {
    ...template,
    defaultPalette: palette.name,
    accent: palette.accent,
    accent2: palette.accent2 ?? template.accent2,
    paper: palette.paper ?? template.paper,
    ink: palette.ink ?? template.ink,
  };
}

export const allTemplates: Template[] = templateList.map(withDefaultStyle);

/** Templates listed in the gallery and on the home page. */
export const motionTemplates: Template[] = allTemplates.filter((template) => !template.hidden);

/** Looks up any template, including hidden ones kept for saved projects. */
export function findTemplate(id: string | undefined) {
  return allTemplates.find((template) => template.id === id);
}
