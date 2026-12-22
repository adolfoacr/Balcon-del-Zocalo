// Aviso inmediato mientras se escribe. La regla que manda es la del servidor (forbidden_word en plataforma.sql).
const WORDS = ['puto', 'puta', 'putito', 'putita', 'putazo', 'hijo de puta', 'hdp', 'pendejo', 'pendeja', 'pendejada', 'cabron', 'cabrona', 'chingar', 'chingada', 'chingado', 'chingon', 'chingona', 'chinga', 'verga', 'vergazo', 'mamada', 'mamona', 'culero', 'culera', 'culo', 'ojete', 'joto', 'maricon', 'marica', 'mierda', 'coño', 'gilipollas', 'zorra', 'imbecil', 'idiota', 'estupido', 'estupida', 'malparido', 'gonorrea', 'perra', 'porno', 'fuck', 'fucking', 'shit', 'bitch', 'asshole', 'cunt', 'nigger', 'faggot', 'whore', 'slut'];
const DIGITS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
const plain = (text) => text.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ').replace(/[013457@$]/g, (char) => DIGITS[char]);

// «p u t a» y «p.u.t.a» se leen como una sola palabra.
const joinLoneLetters = (text) => {
  let previousWasLone = false;
  return text.split(/[^a-zñ]+/).reduce((out, part) => {
    const isLone = part.length === 1;
    const next = out + (isLone && previousWasLone ? part : ` ${part}`);
    previousWasLone = isLone;
    return next;
  }, '');
};

export const forbiddenWord = (text, extraWords = []) => {
  const whole = plain(String(text ?? ''));
  const joined = joinLoneLetters(whole);
  return [...WORDS, ...extraWords].find((word) => {
    const pattern = new RegExp(`(^|[^a-zñ])${plain(word).replace(/[a-zñ]/g, '$&+').replace(/ /g, '[^a-zñ]+')}(s|es)?([^a-zñ]|$)`);
    return pattern.test(whole) || pattern.test(joined);
  }) ?? null;
};
