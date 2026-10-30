import { data } from './data';
import { SaveSystem } from './systems/Save';
export const save = new SaveSystem(data.characters.map(c => c.id));
