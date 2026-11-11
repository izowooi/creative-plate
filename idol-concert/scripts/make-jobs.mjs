import { writeFileSync } from 'node:fs';
const style = "Art style: bright cel-shaded Japanese idol anime illustration, large sparkling expressive eyes with glossy highlights, clean crisp line art, soft pastel lighting with sparkles, vibrant yet soft candy colors, high quality TV anime production art. No text, no letters, no logos, no watermark.";
const REF = 'public/img/bg/lineup.webp';
const M = {
  hanbyeol: ['Hanbyeol, the center leader (third from left in the reference)', 'coral red', 'warm auburn-red long hair in a high side ponytail with a big golden star hair clip, amber eyes'],
  seori: ['Seori (first from left in the reference)', 'ice blue', 'sleek silver-blue short bob, sharp blue eyes, cool composed face'],
  kongi: ['Kongi (second from left in the reference)', 'peach pink', 'fluffy pink twin tails with big bunny-ear ribbons, round pink eyes'],
  lulu: ['Lulu (fourth from left in the reference)', 'lemon yellow', 'honey-blonde short messy hair with one small side braid and a yellow cap worn backwards, green-gold eyes, small fang'],
  sion: ['Sion (fifth from left in the reference)', 'lavender', 'very long straight black hair with lavender inner-color streaks, sleepy half-lidded violet eyes, white headphones around her neck'],
  daon: ['Daon (sixth from left in the reference)', 'mint green', 'soft light-brown wavy hair in a loose low braid over one shoulder, thin round glasses, mint eyes'],
};
const EXPR = {
  hanbyeol: { calm: 'bright warm friendly smile', smug: 'fired-up confident grin with a thumbs up, sparkling eyes', panic: 'shocked wide eyes, mouth open in a panicked yell, sweat drops' },
  seori: { calm: 'cool neutral expression, faint smirk', smug: 'smug teasing smirk, one eyebrow raised, hair flip', panic: 'flustered blushing face, eyes darting aside, sweat drop, tsundere embarrassment' },
  kongi: { calm: 'sweet innocent smile with head tilt', smug: 'sly little devilish smile, finger on lips, one eye winking', panic: 'teary puppy eyes, trembling pout' },
  lulu: { calm: 'playful grin showing her fang', smug: 'cocky laughing grin, pointing at viewer, star sparkles', panic: 'comically panicked face, spiral-ish wide eyes, sweating, cap askew' },
  sion: { calm: 'calm sleepy faint smile', smug: 'mysterious knowing smile, eyes half open, subtle glow', panic: 'eyes suddenly wide open in quiet alarm, headphones slipping' },
  daon: { calm: 'gentle kind smile', smug: 'proud reassuring big-sister smile, adjusting her glasses with a glint', panic: 'very worried face, hands on cheeks, glasses askew, sweat drops' },
};
const jobs = [];
for (const [id, [who, color, look]] of Object.entries(M)) {
  for (const [e, expr] of Object.entries(EXPR[id])) {
    jobs.push({ out: `img/member/${id}-${e}.webp`, refs: [REF], aspect: '1:1', width: 640,
      prompt: `Use the attached group lineup image as the exact character design reference. Draw a bust-up portrait (head and shoulders, facing the viewer, centered, slightly from below) of only one member: ${who}: ${look}, wearing the same white idol stage outfit with ${color} ribbon accents. She is an adult woman in her twenties. Expression: ${expr}. Background: soft ${color} pastel gradient with sparkles and bokeh. Only her, no other characters.` });
  }
}
const item = (out, p) => jobs.push({ out, aspect: '1:1', width: 512, prompt: `Cute anime-style illustrated card art, single centered subject, soft pastel stage-light background with sparkles, glossy cel shading, no people's faces. Subject: ${p}` });
item('img/threat/extension.webp', 'a long pink hair extension clip flying loose in mid-air with motion lines and panic sparkles');
item('img/threat/howl.webp', 'a white in-ear monitor earpiece emitting jagged red screeching feedback sound waves');
item('img/threat/zipper.webp', 'the back of a pastel idol stage dress with a broken zipper, the pull tab snapped off, thread flying');
item('img/threat/lift.webp', 'a stage lift platform stuck halfway in the stage floor, flashing orange warning lights and a puff of smoke');
item('img/threat/throat.webp', 'a microphone with a cracked high music note above it and a cozy scarf wrapped around the mic stand, worried mood');
item('img/threat/blackout.webp', 'a giant LED concert screen gone completely black with electric sparks at the edges, dark dramatic mood');
item('img/threat/stamina.webp', 'an empty red battery icon floating above a sweaty towel and an empty water bottle on a stage floor under encore spotlights');
item('img/threat/crack.webp', 'a smartphone held up filming a fancam with a red recording dot, on its screen a broken off-key music note shattering, ominous purple dramatic lighting, boss-like menace');
item('img/threat/fanservice.webp', 'a hand making a finger heart gesture with many pink hearts and sparkles bursting out');
item('img/threat/guest.webp', 'a glamorous silhouette of a senior idol seen from behind, stepping into a golden spotlight holding a star-shaped microphone, surprise sparkles');
item('img/threat/reroute.webp', 'colorful stage floor tape markings and arrows tangled in confusing loops on a stage floor, question marks');
item('img/support/lightsea.webp', 'a vast sea of glowing multicolor penlights waving in a dark arena, dreamy');
item('img/support/ar.webp', 'a sleek audio mixing console with glowing faders and a backing-track waveform on a small screen, headphones on top');
item('img/support/rehearsal.webp', 'a bright rehearsal studio wall mirror with colorful floor tape marks, three gold check stamps and a water bottle');
item('img/support/director.webp', 'a veteran stage director kit: a headset with mic, a clipboard cue sheet, a stopwatch and a flashlight');
item('img/support/cover.webp', 'two gloved hands with ribbons doing a high-five, colorful ribbons and sparkles, teamwork');
item('img/support/coach.webp', 'a vocal care kit: a warm honey ginger tea mug with steam, a small humidifier and a sheet of vocal warm-up scales');
jobs.push({ out: 'img/bg/backstage.webp', aspect: '16:9', size: '2K', width: 1920, prompt: 'Empty idol concert backstage dressing room, a long vanity mirror framed with warm round light bulbs, pastel costumes on a rack, bouquets of flowers, a pinned cue sheet, cozy pastel pink and lavender tones, soft bokeh, no people.' });
jobs.push({ out: 'img/bg/stage.webp', aspect: '16:9', size: '2K', width: 1920, prompt: 'View from the center of a huge concert stage at night looking out over a dark arena crowd filled with a sea of glowing pastel multicolor penlights, colorful spotlights beams, haze, sparkles, empty stage floor in the foreground, no visible faces.' });
jobs.push({ out: 'img/bg/tour.webp', refs: [REF], aspect: '16:9', size: '2K', width: 1920, prompt: 'Use the attached group lineup as character reference. The same six idol members jumping joyfully in celebration on stage, golden confetti everywhere, a stylized world map and airplane trail glowing in the sky behind them, fireworks, triumphant world tour celebration mood. All adult women in their twenties, same outfits.' });
writeFileSync('scripts/jobs.json', JSON.stringify({ style, jobs }, null, 2));
console.log(jobs.length);
