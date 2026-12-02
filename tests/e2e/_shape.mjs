import { makeDetectiveRounds } from '../../games/detective.js';
import { makeSoundRounds } from '../../games/sound.js';
import { makeRound } from '../../games/memory.js';
import { levelsFor } from '../../games/robot.js';
console.log(JSON.stringify(makeDetectiveRounds('easy')[0]));
console.log(JSON.stringify(makeSoundRounds('easy')[0]));
const R = makeRound('easy'); console.log(Object.keys(R), JSON.stringify(R).slice(0, 200));
const l = levelsFor('easy')[0]; console.log(Object.keys(l), JSON.stringify(l.solution));
