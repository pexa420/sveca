// Days are 'YYYY-MM-DD' strings. Arithmetic goes through whole UTC days, so clock changes never matter.
const num = k => Date.parse(k) / 864e5;
const day = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const today = () => { const t = new Date(); return day(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5); };
export const add = (k, n) => day(num(k) + n);
export const left = (k, from) => num(k) - num(from);
export const monday = k => add(k, -((num(k) + 3) % 7));
export const DAYS3 = ['pon', 'uto', 'sre', 'čet', 'pet', 'sub', 'ned'];
const OF = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'avgusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
export const date = k => `${+k.slice(8)}. ${OF[k.slice(5, 7) - 1]}`;
export const dan = n => (n % 10 === 1 && n % 100 !== 11 ? 'dan' : 'dana');
export const when = n => (n === 0 ? 'danas' : n === 1 ? 'sutra' : `za ${n} ${dan(n)}`);
export const fold = s => s.toLowerCase().replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'd');
