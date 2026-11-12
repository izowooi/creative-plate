// 이미지 작업 목록(image-jobs.json)을 만든다: node scripts/make-jobs.mjs
import { writeFileSync } from 'node:fs';

const style =
  'Style: candid documentary street photograph of a Seoul subway weekday morning rush hour, photorealistic, shot on a 35mm full-frame camera, bright cool daylight-balanced fluorescent light, crisp clean whites, cool gray and teal palette with small fresh green accents, natural skin texture, subtle film grain, shallow depth of field. All people are adults. Modest office clothing. No brand logos, no readable text or signage, no watermark, no captions.';

const jobs = [];
const bg = (id, prompt) => jobs.push({ id, size: '1536x1024', prompt });
bg('platform', 'Straight-on symmetrical view of a row of closed glass platform screen doors on a modern subway platform in the morning. Behind the glass is the dark tunnel. Clean bright platform floor with a yellow tactile strip, a thin green line stripe running along the top frame of the doors. A few office commuters seen from behind waiting at the far left and far right edges, slightly blurred, the center of the frame is empty.');
bg('car', 'Straight-on view across the inside of a modern subway car during morning rush hour: a long bench of seated office commuters looking down at their phones along the opposite wall, three wide windows above them showing only the dark tunnel, stainless steel poles, hanging grab handles across the top, a few standing commuters seen from behind framing the left and right edges. Bright cool interior light, green accent seats.');
bg('bag', 'Top-down flat lay photograph of a wide open, completely empty charcoal-gray canvas commuter backpack lying flat on a pale wooden entryway floor in soft cool morning window light. The roomy main compartment is unzipped and wide open showing the empty light-gray lining, filling most of the frame. A pair of office shoes at one corner. Nothing inside the bag.');
bg('office', 'Bright modern office building lobby in the morning: sleek glass security speed gates in the foreground, a large minimal round wall clock with no numerals on a white wall, warm sunlight streaming through tall windows, polished floor, two office workers seen from behind walking in, relieved fresh morning mood.');
bg('late', 'An almost empty subway platform, the red tail lights of a train disappearing into the dark tunnel behind closed platform screen doors, one lone office worker seen from behind with slumped shoulders and a briefcase hanging low, cold blue-gray light, missed-the-train mood.');

const CH = {
  kwon: ['Waist-up portrait of a 52-year-old Korean man, a department head at an office. Thinning short salt-and-pepper hair, thin gold-rimmed glasses, navy suit with no tie under a plain dark outdoor windbreaker vest, straps of a hiking backpack on his shoulders, a folded newspaper tucked under one arm. Hearty, slightly pompous confident smile at the camera. Background: a bright subway platform in the morning, blurred.',
    'a booming self-satisfied laugh, chin up, index finger raised as if giving a lecture', 'flustered and sweating, mouth open, clutching his glasses with one hand, newspaper slipping'],
  eunjae: ['Waist-up portrait of a 31-year-old Korean woman, an efficient assistant manager. Sleek chin-length black bob, minimal makeup, beige trench coat over a black turtleneck, holding a slim tablet against her chest. Cool, composed, analytical gaze straight at the camera with one eyebrow very slightly raised. Background: inside a bright subway car in the morning, blurred.',
    'a cool, quietly victorious half-smile, tapping the tablet with one finger', 'frozen in disbelief, eyes wide, lips parted, gripping the tablet with both hands'],
  chanwoo: ['Waist-up portrait of a 27-year-old Korean man, a confident new employee. Fluffy two-block haircut, light gray hoodie under a black blazer, white wireless earbuds in his ears, a blank ID lanyard around his neck, holding a clear plastic cup of iced americano. Bright fearless grin at the camera. Background: a bright subway platform in the morning, blurred.',
    'a cocky wide grin, raising the iced coffee like a toast, one eyebrow up', 'panicked, eyes huge, mouth open in a yell, one hand grabbing his hair, coffee tilting'],
  kyunghee: ['Waist-up portrait of a 46-year-old Korean woman, a veteran deputy general manager and working mom. Shoulder-length softly permed dark brown hair, elegant camel wool coat with a patterned silk scarf, a leather tote bag on her shoulder. Warm, gentle smile but with sharp knowing eyes looking at the camera. Background: a bright subway platform in the morning, blurred.',
    'a sly knowing smile, covering her mouth slightly with her fingertips as if hiding a laugh, eyes narrowed with amusement', 'startled, one hand on her chest, eyes wide, mouth a small o, scarf slipping'],
  sungmo: ['Waist-up portrait of a 38-year-old Korean man, an anxious mid-level manager. Slightly messy side-parted black hair, rimless glasses, a slightly wrinkled gray suit with a loosened dark tie, clutching a worn leather briefcase to his chest with both hands. Gentle tired face with worried eyebrows, looking at the camera. Background: inside a bright crowded subway car in the morning, blurred.',
    'a shy, relieved small smile, tentative thumbs up, shoulders finally relaxed', 'pale and trembling, hugging the briefcase tightly, eyes squeezed half shut, a bead of sweat on his temple'],
  boram: ['Waist-up portrait of a 29-year-old Korean woman, the cheerful office mood-maker. Wavy brown hair in a high ponytail with a bright yellow hair clip, mint green cardigan over a white blouse, holding a smartphone with a cute beaded phone strap. Bright mischievous grin with one eyebrow raised at the camera. Background: a bright subway platform in the morning, blurred.',
    'a playful wink with a V sign next to her eye, big teasing smile', 'shrieking in comic panic, both hands on her cheeks, ponytail flying, phone dangling from its strap'],
};
for (const [id, [base]] of Object.entries(CH)) jobs.push({ id, prompt: base });
for (const [id, [, smug, panic]] of Object.entries(CH)) {
  const same = 'The exact same person, same face, same hairstyle, same outfit, same framing, background and lighting as the reference image. Change only the expression and pose: ';
  jobs.push({ id: `${id}-smug`, refs: [id], prompt: same + smug + '.' });
  jobs.push({ id: `${id}-panic`, refs: [id], prompt: same + panic + '.' });
}

const t = (id, prompt) => jobs.push({ id: `t-${id}`, prompt });
t('manspread', 'Close-up on a subway bench seat from the chest down, no faces: a man in suit trousers sitting with his legs spread extremely wide, squeezing the knees of the two passengers on either side who are pressed into the edges of their seats, a tote bag crushed between them.');
t('backpack', 'First-person view inside a packed subway car: the back of a commuter wearing a huge overstuffed black backpack pressed right up against the camera, filling most of the frame, straps and zippers in sharp focus, other squeezed commuters at the edges.');
t('stairs', 'A subway transfer staircase completely packed shoulder to shoulder with office commuters climbing, seen from behind and below, a dense wall of coats and bags, slight motion blur, harsh bright light at the top of the stairs.');
t('sindorim', 'Overwhelming wide shot of an enormous rush-hour crowd on a subway transfer platform surging toward the open doors of a train, hundreds of commuters seen from behind packed to the edge, a human tidal wave, dramatic high-contrast light, low angle, epic and menacing scale.');
t('gate', 'Close-up of a row of subway fare gates: one gate flashing a red cross light and staying shut, a hand holding a plain green transit card over the reader, a queue of impatient commuters building up behind, slightly blurred.');
t('delay', 'An empty subway track seen from the platform through platform screen doors, a hanging LED information board glowing with abstract unreadable orange dots, in the foreground the wrist of a commuter checking a wristwatch, other commuters waiting and sighing, blurred.');
t('door', 'Close-up of a subway train door stuck half open with the strap of a bag caught in it, an orange warning lamp glowing above the door, a station staff member in a plain reflective vest seen from behind inspecting it, commuters waiting.');
t('skip', 'A subway train rushing past a platform without stopping, its lit windows streaked into long horizontal motion blur, commuters on the platform seen from behind watching it pass with hair and coats blown by the wind.');
t('express', 'The front of a sleek modern subway train bursting out of a dark tunnel with brilliant white headlights and long light streaks along the tunnel walls, fast, hopeful and heroic, lens flare.');
t('seat', 'Inside a crowded subway car, one single empty green seat between seated passengers, a soft beam of golden morning light falling exactly on the empty seat like a small miracle, standing commuters all turning toward it, faces not visible.');
t('works', 'A subway transfer corridor blocked by plain orange and white construction barriers and traffic cones, bright work lights, dust in the air, a stream of commuters seen from behind forced into a long narrow detour along the wall.');

const g = (id, what) =>
  jobs.push({
    id: `g-${id}`,
    background: 'transparent',
    plainStyle: true,
    prompt: `Studio product photograph of a single object, seen from directly above, no people, no hands, no table, transparent background: ${what}, isolated object with soft shadow, no background. Photorealistic, soft cool studio light, clean crisp color. No brand logos, no text.`,
  });
g('coffee', 'a clear plastic takeaway cup of iced americano full of ice cubes with a black straw and a plain kraft paper sleeve, beads of condensation on the cup, lying slightly tilted');
g('earphone', 'a pair of matte white wireless noise-cancelling earbuds resting in their open rounded charging case, a tiny green status light glowing');
g('card', 'a plain mint-green plastic transit card with a simple white contactless wave symbol and rounded corners, attached to a short gray wrist strap');
g('frontpack', 'a slim charcoal-gray commuter backpack with its shoulder straps spread open to the sides as if ready to be worn on the chest, a small green zipper pull');
g('app', 'a modern smartphone lying flat, its bright screen showing a minimal app with a green circular line diagram, a small train icon on the circle and a round countdown ring, no words');
g('taxi', 'a plain white cash envelope with the edges of several folded banknotes peeking out, next to a small glowing yellow taxi roof light with no lettering');

writeFileSync(new URL('./image-jobs.json', import.meta.url), JSON.stringify({ style, jobs }, null, 1));
console.log(jobs.length);
