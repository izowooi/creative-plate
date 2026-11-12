// 이미지 작업 목록(image-jobs.json)을 만든다: node scripts/make-jobs.mjs
import { writeFileSync } from 'node:fs';

const style =
  'Art style: premium Korean action-fantasy webtoon (manhwa) key illustration. Very dark moody background, strong cold rim lighting on the figure, glowing blue-violet and crimson energy aura with sword-qi streaks and drifting sparks, high-contrast cel shading with painterly highlights, sharp confident ink linework, intense glowing eyes, dramatic cinematic composition. Original character design. Adult character. No text, no letters, no logos, no watermark.';

// 사람이 없어야 하는 장면 컷에 붙이는 문구 (인물용 문구를 붙이면 인물이 그려진다)
const sceneStyle =
  'Art style: premium Korean action-fantasy webtoon (manhwa) background art. Very dark and moody, blue-violet night palette with crimson accents, high contrast, painterly highlights, sharp ink linework, cinematic lighting. Absolutely no people, no characters, no figures. No text, no letters, no logos, no watermark.';

const CHARS = {
  harin: {
    base: 'Bust-up portrait, three-quarter view, of an adult Korean woman in her mid twenties, a swordswoman of a mountain sword sect in a murim (wuxia) world. Long black hair in a high ponytail tied with a crimson ribbon, a small plum-blossom hairpin, white and dark-navy martial robe with crimson plum-blossom embroidery on the collar, a sheathed slender sword held up near her shoulder. Confident bright fearless smile, sharp eyes glowing faint pink-red. Pink-crimson plum petals swirl around her on a glowing aura. Background: dark night inn interior, blurred lanterns.',
    smug: 'a triumphant playful wink and a wide grin, chin up, thumb pushing the sword guard an inch out of the scabbard so the blade glints',
    panic: 'startled and flustered, eyes wide, mouth open in an "eh?!" expression, a cold sweat drop, gripping the scabbard tight with both hands',
  },
  hwi: {
    base: 'Bust-up portrait, three-quarter view, of an adult Korean man in his late twenties, the arrogant young heir of a prestigious sword clan in a murim (wuxia) world. Long straight black hair half tied up with a silver dragon crown hairpiece, sharp handsome face, narrow haughty eyes glowing azure blue, immaculate white and sky-blue silk robe with silver cloud embroidery and fur-trimmed collar, arms crossed, a jeweled sword hilt visible at his waist. Cold arrogant smirk looking down at the viewer. Crackling azure lightning aura coils around him. Background: dark night inn interior, blurred lanterns.',
    smug: 'head tilted back in loud arrogant laughter, one hand raised with a spark of azure lightning dancing on his fingertips',
    panic: 'composure shattered, eyes wide in disbelief, teeth clenched, one eyebrow twitching, a bead of sweat on his temple, a strand of hair fallen loose',
  },
  chaeryeon: {
    base: 'Bust-up portrait, three-quarter view, of an adult Korean woman in her mid twenties, a sly poison-and-hidden-weapon expert of a secretive clan in a murim (wuxia) world. Glossy dark hair in an elegant low side bun with long jade hairpins, a beauty mark under her left eye, half-lidded emerald green glowing eyes, dark green and black high-collared silk robe with gold thread, fully covered. She hides her lower face behind a black folding fan, three thin silver needles held between the fingers of her other hand. Mysterious teasing smile in her eyes. Toxic violet-green mist aura and tiny glowing butterflies around her. Background: dark night inn interior, blurred lanterns.',
    smug: 'the fan lowered to reveal a wicked knowing smile, eyes narrowed with amusement, the needles fanned out and glinting',
    panic: 'the fan snapped shut, eyes wide in genuine surprise, lips parted, a needle slipping from her fingers, a sweat drop',
  },
  dupal: {
    base: 'Bust-up portrait, three-quarter view, of an adult Korean man in his forties, a cheerful drunken beggar-sect master in a murim (wuxia) world. Messy tied-back hair with loose strands, scruffy stubble beard, ruddy cheeks, a big toothy laughing grin, sharp clever eyes glowing amber under bushy brows, patched brown and grey ragged robe with a rope belt, a wine gourd raised in one hand, a green bamboo staff resting on his shoulder. Warm amber-gold drunken aura like rising heat haze, embers drifting. Background: dark night inn interior, blurred lanterns.',
    smug: 'a sly one-eyed squint and a crooked grin, wiping his mouth with the back of his hand, pointing the gourd at the viewer as if he knows your secret',
    panic: 'spitting out a spray of wine in shock, eyes bulging comically wide, eyebrows shot up',
  },
  jian: {
    base: 'Bust-up portrait, three-quarter view, of an adult Korean woman in her late twenties, an ice-cold sword master from a northern ice palace in a murim (wuxia) world. Long straight silver-white hair with a thin silver circlet, pale skin, calm expressionless beautiful face, piercing pale-blue glowing eyes, white and pale-blue layered robe with a high fur collar, fully covered, holding a translucent ice-blue sword upright in front of her. Freezing blue-white frost aura, snow crystals floating. Background: dark night inn interior, blurred lanterns.',
    smug: 'the faintest cold victorious smile, eyes half closed, one finger resting on the flat of the ice blade, frost blooming brighter',
    panic: 'her composure visibly broken: eyes wide open in shock, pupils small, mouth slightly open in a gasp, eyebrows raised, a faint blush and a clear sweat drop on her cheek, the ice sword tilted and slipping in her grip, snow crystals around her cracking',
  },
  manseok: {
    base: 'Bust-up portrait, three-quarter view, of an adult Korean man in his early thirties, a giant escort-agency guard captain in a murim (wuxia) world who looks terrifying but is secretly timid. Huge muscular build, short black hair with a headband, thick eyebrows, a scar across his nose, small gentle nervous eyes glowing earthy gold, dark iron shoulder armor over a brown leather and red cloth uniform, an enormous broad saber strapped on his back. He tries to look tough with a tight-lipped stiff face. Heavy golden-brown earth aura with floating pebbles. Background: dark night inn interior, blurred lanterns.',
    smug: 'an awkward proud grin, puffing out his chest and flexing one arm, a relieved sparkle in his eyes',
    panic: 'terrified, tears welling in his eyes, mouth wide open screaming, both huge hands raised to his cheeks, sweat flying',
  },
};

const jobs = [];
const SAME = 'The exact same character as the reference image: same face, hair, outfit, accessories, art style, framing, background and lighting. Change only the expression and pose:';
for (const [id, c] of Object.entries(CHARS)) {
  jobs.push({ id, group: 'char', prompt: c.base });
  jobs.push({ id: `${id}-smug`, group: 'char', refs: [id], prompt: `${SAME} ${c.smug}.` });
  jobs.push({ id: `${id}-panic`, group: 'char', refs: [id], prompt: `${SAME} ${c.panic}.` });
}

const FOE_FRAME = 'Dynamic action illustration, knee-up, the figure lunging toward the left side of the frame, seen from a low angle. Background: nearly black with faint silhouettes of a demonic fortress and smoke.';
const FOES = {
  ronin: 'A hired outlaw swordsman of the underworld: adult man, straw hat casting a shadow over one eye, tattered dark cloak, chipped saber held in a reverse grip, a mean grin. Dull red aura.',
  guard: 'A gate guard of a demonic cult: adult man in black lacquered lamellar armor with crimson cloth, a horned iron half-mask, thrusting a long spear whose tip trails red light.',
  cultist: 'A cultist of a five-venoms sect: adult woman in dark purple hooded high-collared robes that fully cover her body, embroidered with scorpion and centipede motifs, a live glowing green centipede coiled on her arm, toxic green-purple mist pouring from her sleeves, eerie grin.',
  assassin: 'A masked assassin: adult, lean, fully wrapped in black with only pale glowing eyes visible, leaping out of the shadows mid-air, flinging a fan of gleaming throwing daggers that leave thin blue light trails.',
  tangmun: 'A deadly hidden-weapon master of a poison clan: adult man with a long black braid, elegant dark teal high-collared robe, black gloves, sweeping his arm to scatter a storm of poison-coated needles glowing sickly green, a cruel calm smile.',
  elder: 'An elder of a blood cult: gaunt old man with long white hair and beard, crimson and black robes, hollow glowing red eyes, thrusting a palm strike that erupts into a huge blood-red energy hand.',
  villain: 'An infamous villain of the martial world: a towering scarred adult man with wild mane-like hair, iron chains wrapped around his forearms, bare muscular arms, a savage laugh, swinging a massive spiked iron club, burning orange-red aura.',
  guardian: 'A demonic cult high protector: adult warrior in ornate black and gold armor with a fanged demon face-plate, long black cape, wielding a huge crescent glaive wreathed in violet flames, overwhelming violet aura.',
  bloodsword: 'A cursed blood sword possessing its wielder: a pale adult swordsman with empty white eyes and red vein-like markings crawling up his arm from a jagged crimson blade that drips glowing red energy, the sword seems to move him like a puppet, storm of crimson sword-qi.',
  cheonma: 'The Heavenly Demon, absolute ruler of the demonic cult, the final boss: a majestic terrifying adult man with very long flowing black hair, a black crown of horns, pale face half in shadow with burning crimson eyes, layered black and blood-red imperial robes, seated on a colossal throne of jagged obsidian, one hand lazily raised gathering a black sun of dark-violet and crimson energy. A gigantic spectral demon silhouette looms behind him filling the sky. Overwhelming scale and menace, the viewer looks up from far below.',
  hermit: 'A reclusive old master: a kindly ancient man with a long white beard and bamboo hat, plain grey robes, sitting calmly on a rock holding a gourd, two fingers raised glowing with warm golden light as if giving guidance. Gentle golden aura, fireflies. Calm, not hostile.',
  trap: 'A deadly mechanical trap corridor in an ancient fortress: walls opening to fire volleys of crossbow bolts and spinning saw blades, floor tiles collapsing over spikes, glowing red mechanisms, sparks flying. Empty corridor.',
  beacon: 'A great signal beacon fire blazing on top of a dark fortress watchtower at night, a column of crimson flame and smoke shooting into the sky, red signal lanterns lighting up along the walls one after another. Seen from far away.',
};
for (const [id, text] of Object.entries(FOES)) {
  const still = id === 'hermit' || id === 'trap' || id === 'beacon' || id === 'cheonma';
  jobs.push({
    id: `foe-${id}`,
    group: 'foe',
    size: id === 'cheonma' ? '1024x1536' : '1024x1024',
    quality: id === 'cheonma' ? 'high' : 'medium',
    ...(id === 'trap' || id === 'beacon' ? { plainStyle: true, prompt: `${text}\n\n${sceneStyle}` } : { prompt: still ? text : `${text} ${FOE_FRAME}` }),
  });
}

const ART_FRAME = 'Game skill icon illustration, single centered subject, symmetrical, on a pure black background with a soft glow, no frame, no border.';
const ARTS = {
  vajra: 'A meditating warrior silhouette whose body shines like indestructible polished gold, a radiant golden vajra-diamond aura bursting outward.',
  aegis: 'A translucent sphere of swirling blue protective energy with hexagonal ripples deflecting sparks, a small calm figure silhouette inside.',
  antidote: 'A small white porcelain medicine bottle with a red cloth stopper and three glowing jade-green pills floating above it, green healing vapor, a crossed-out purple poison droplet dissolving.',
  staff: 'A green bamboo staff spinning in a blur, leaving a circular whirlwind of jade-green afterimages and impact shockwaves.',
  silk: 'A shimmering silver-white armored silk vest woven from heavenly silkworm thread, floating, with thin daggers and needles bouncing off it in sparks.',
  sword: 'A slender glowing sword flying on its own through the air, controlled by energy, trailing a long brilliant blue-white arc of light, plum blossom petals scattering.',
};
for (const [id, text] of Object.entries(ARTS)) jobs.push({ id: `art-${id}`, group: 'art', prompt: `${text} ${ART_FRAME}` });

const BG = {
  lobby:
    'Epic wide establishing shot at night: a colossal demonic cult headquarters fortress of black pagodas and jagged towers built into a cliff across a misty abyss, a huge pale moon behind it, crimson lanterns and banners without writing, a narrow chain bridge leading to its gate. In the lower left foreground, seen from behind, a lone small swordsman in dark robes stands on a rocky ledge under a blooming plum tree, sword at his side, cloak blowing. Blue-violet night palette with crimson accents, volumetric fog.',
  inn: 'Interior of an old murim roadside inn at night, slightly elevated view over a large round dark wooden table in the center, the tabletop mostly empty and dark. Around the edges: wine jars, teacups, a candle lantern with warm light, a sheathed sword leaning on a bench, paper lanterns hanging, wooden beams, an open lattice window showing a moonlit plum tree. No people. Warm amber candle light against deep blue shadows.',
  outer: 'Wide side-scrolling game background: the outer courtyard of a demonic cult fortress at night, long stone-paved yard with black gate towers, spiked walls, crimson lanterns, braziers, fog on the ground, moon behind clouds. No people. Empty ground in the lower third.',
  inner: 'Wide side-scrolling game background: the inner sanctum courtyard of a demonic cult fortress, grand black-lacquer halls with crimson pillars, demon statues, a long bridge over a pool that reflects violet fire, hanging blood-red silk drapes, ominous violet torchlight. No people. Empty ground in the lower third.',
  throne: 'Wide side-scrolling game background: the colossal throne hall of the Heavenly Demon, towering obsidian pillars, a long black stairway rising to an enormous empty jagged throne, a cracked ceiling open to a blood-red moon, crimson and violet energy drifting like smoke, braziers of black flame. No people. Empty ground in the lower third.',
  map: 'Top-down view of an aged parchment map of a mountain fortress drawn in black ink brush with crimson ink accents: an outer wall and courtyard, an inner compound, and a great hall at the top on a cliff, winding paths, ink splatters, burnt edges, lying on a dark wooden table. No writing, no characters, no labels.',
};
for (const [id, text] of Object.entries(BG)) {
  const scene = id !== 'lobby';
  jobs.push({ id: `bg-${id}`, group: 'bg', size: '1536x1024', quality: scene ? 'medium' : 'high', ...(scene ? { plainStyle: true, prompt: `${text}\n\n${sceneStyle}` } : { prompt: text }) });
}

jobs.push({
  id: 'hero',
  group: 'foe',
  prompt:
    'The infiltrator hero: a young adult swordsman in fitted black night-infiltration clothes with a dark blue scarf covering the lower half of his face, hair tied back, determined glowing blue eyes, dashing toward the right side of the frame in a low sprint, slender sword drawn back trailing blue-white sword light, a few pink plum petals in his wake. Dynamic action illustration, knee-up, low angle. Background: nearly black with faint silhouettes of fortress rooftops.',
});
jobs.push({
  id: 'cut-sword',
  group: 'bg',
  size: '1536x1024',
  prompt:
    'Ultra dynamic wide action panel: a glowing sword flying on its own like a comet from left to right, guided by a swordsman in black with outstretched two fingers in the far left foreground seen from behind, the sword carving one enormous brilliant blue-white crescent slash across the entire frame, speed lines, shattered stone and sparks, plum petals. Extreme motion, impact frame feeling.',
});
jobs.push({
  id: 'cut-plum',
  group: 'bg',
  size: '1536x1024',
  prompt:
    'Wide action panel: a swordsman in black night clothes with a blue scarf mid-spin, his sword drawing dozens of glowing pink-crimson plum blossoms of sword light that bloom in the air around him in a spiral, petals storming across the frame, healing warm pink glow against the dark.',
});

writeFileSync(new URL('./image-jobs.json', import.meta.url), JSON.stringify({ style, jobs }, null, 1));
console.log(jobs.length, 'jobs');
