// Localidades de México: qué contenido va primero para cada persona, según su municipio y su estado.
// Una localidad es { id, name }. `id` es la clave de INEGI: dos cifras el estado («02») y cinco el municipio («02001»).

export const STATES = {
  '01': 'Aguascalientes', '02': 'Baja California', '03': 'Baja California Sur', '04': 'Campeche', '05': 'Coahuila', '06': 'Colima', '07': 'Chiapas', '08': 'Chihuahua',
  '09': 'Ciudad de México', 10: 'Durango', 11: 'Guanajuato', 12: 'Guerrero', 13: 'Hidalgo', 14: 'Jalisco', 15: 'Estado de México', 16: 'Michoacán',
  17: 'Morelos', 18: 'Nayarit', 19: 'Nuevo León', 20: 'Oaxaca', 21: 'Puebla', 22: 'Querétaro', 23: 'Quintana Roo', 24: 'San Luis Potosí',
  25: 'Sinaloa', 26: 'Sonora', 27: 'Tabasco', 28: 'Tamaulipas', 29: 'Tlaxcala', 30: 'Veracruz', 31: 'Yucatán', 32: 'Zacatecas',
};
export const OUTSIDE = 'fuera'; // vive fuera de México: nada se reordena y no se vuelve a preguntar
export const CAPITAL = '09'; // donde están los restaurantes de la casa
export const plain = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const stateOf = (place) => String(place?.id ?? '').slice(0, 2);
export const isPlace = (place) => Boolean(place && /^\d{2}(\d{3})?$/.test(place.id) && STATES[stateOf(place)] && place.name);
// «de Ensenada», «del Estado de México», «de la Ciudad de México».
export const from = (name) => (name === STATES[15] ? `del ${name}` : name === STATES['09'] ? `de la ${name}` : `de ${name}`);
export const placeLabel = (place) => (place.id.length === 2 || place.name === STATES[stateOf(place)] ? place.name : `${place.name}, ${STATES[stateOf(place)]}`);

// ───── Ingredientes que se dan en cada estado ─────
// Principales productores según SIAP y Conapesca (Panorama Agroalimentario 2021 y cierres 2019 a 2025). `words` se busca en el nombre de la receta
// y en sus dos primeros ingredientes: lo que apenas la condimenta no la vuelve de ningún lado. Van de lo más propio de una región a lo más común;
// en ese orden se muestran, y lo marcado `common` nunca le gana a los demás.
const ORIGINS = [
  { words: /\batun(es)?\b/, name: 'atún', states: ['02', '03', '25', '26'] },
  { words: /\bvainillas?\b/, name: 'vainilla', states: ['20', '21', '24', '30'] },
  { words: /\bcafes?\b/, name: 'café', states: ['06', '07', '12', '13', '14', '15', '17', '18', '20', '21', '22', '24', '27', '28', '30'] },
  { words: /\bpinas?\b/, name: 'piña', states: ['18', '20', '23', '27', '30'] },
  { words: /\bplatanos?\b/, name: 'plátano', states: ['06', '07', '14', '27', '30'] },
  { words: /\bjamaica\b/, name: 'jamaica', states: ['12', '16', '18', '20', '21'] },
  { words: /\bnaranjas?\b/, name: 'naranja', states: ['19', '21', '24', '28', '30'] },
  { words: /\blimon(es)?\b/, name: 'limón', states: ['06', '16', '20', '28', '30'] },
  { words: /\bsandias?\b/, name: 'sandía', states: ['08', '12', '14', '26', '30'] },
  { words: /\bfresas?\b/, name: 'fresa', states: ['01', '02', '11', '15', '16'] },
  { words: /\bdurazno?s?\b/, name: 'durazno', states: ['08', '15', '16', '21', '32'] },
  { words: /\bmiel(es)?\b/, name: 'miel', states: ['04', '07', '14', '30', '31'] },
  { words: /\bajos?\b/, name: 'ajo', states: ['02', '11', '21', '26', '32'] },
  { words: /\bcebollas?\b/, name: 'cebolla', states: ['02', '08', '11', '16', '32'] },
  { words: /\bjitomates?\b/, name: 'jitomate', states: ['03', '14', '16', '17', '22', '24', '25'] },
  { words: /\bchiles?\b/, name: 'chile', states: ['08', '14', '24', '25', '26', '32'] },
  { words: /\b(cerdo|puerco)s?\b/, name: 'cerdo', states: ['11', '14', '16', '21', '26', '30', '31'] },
  { words: /\bleche\b/, name: 'leche', common: true, states: ['01', '05', '08', '10', '11', '14'] },
  { words: /\b(pan|trigo)\b/, name: 'trigo', common: true, states: ['02', '03', '08', '11', '14', '16', '19', '25', '26', '29'] },
  { words: /\bsoya\b/, name: 'soya', common: true, states: ['04', '07', '23', '24', '25', '26', '28', '30', '31'] },
];
const originOf = (recipe, state) => {
  const inName = plain(recipe.name); const inMain = plain((recipe.ingredients ?? []).slice(0, 2).join(' ')); let best = null;
  ORIGINS.forEach(({ words, name, states, common }, index) => {
    if (!states.includes(state)) return;
    const score = (words.test(inName) && !common ? 2 : words.test(inName) || words.test(inMain) ? 1 : 0) - index / 100;
    if (score > 0 && score > (best?.score ?? 0)) best = { score, name };
  });
  return best;
};

// ───── Lugares nombrados en un texto ─────
// Además del nombre del estado, ciudades y zonas que solo pueden ser de ahí. Faltan a propósito las que se confunden con España (Mérida, Valladolid)
// o con otra palabra. Los estados con nombre de persona o de salsa se reconocen solo si van tras una coma o con «estado de».
const KNOWN = {
  '01': ['Aguascalientes'], '02': ['Baja California(?! Sur)', 'Ensenada', 'Tijuana', 'Mexicali', 'Tecate', 'Valle de Guadalupe', 'Playas de Rosarito', 'San Quintín'], '03': ['Baja California Sur', 'Los Cabos', 'Cabo San Lucas', 'San José del Cabo', 'Todos Santos'], '04': ['Campeche', 'Calakmul'],
  '05': ['Coahuila', 'Saltillo', 'Torreón', 'Parras de la Fuente'], '06': ['Colima', 'Manzanillo'], '07': ['Chiapas', 'Tuxtla Gutiérrez', 'Comitán', 'Tapachula'], '08': ['Chihuahua', 'Ciudad Juárez', 'Delicias'],
  '09': ['Ciudad de México', 'CDMX', 'Xochimilco', 'Milpa Alta', 'Coyoacán'], 10: ['Gómez Palacio'], 11: ['Guanajuato', 'San Miguel de Allende', 'Dolores Hidalgo', 'Irapuato', 'Celaya'], 12: ['Acapulco', 'Zihuatanejo', 'Taxco', 'Chilpancingo'],
  13: ['Pachuca', 'Huasca de Ocampo', 'Actopan', 'Ixmiquilpan'], 14: ['Jalisco', 'Puerto Vallarta', 'Guadalajara', 'Tlaquepaque', 'Zapopan'], 15: ['Estado de México', 'Edomex', 'Toluca', 'Valle de Bravo', 'Metepec'], 16: ['Michoacán', 'Morelia', 'Pátzcuaro', 'Uruapan'],
  17: ['Cuernavaca', 'Tepoztlán', 'Cuautla'], 18: ['Nayarit', 'Sayulita', 'Tepic', 'Riviera Nayarit'], 19: ['Nuevo León', 'Monterrey', 'San Pedro Garza García'], 20: ['Oaxaca', 'Huatulco', 'Puerto Escondido', 'Juchitán'],
  21: ['Puebla', 'Cholula', 'Atlixco', 'Tehuacán'], 22: ['Querétaro', 'Tequisquiapan', 'Ezequiel Montes'], 23: ['Quintana Roo', 'Cancún', 'Tulum', 'Playa del Carmen', 'Cozumel', 'Holbox', 'Riviera Maya'], 24: ['San Luis Potosí', 'Huasteca potosina', 'Real de Catorce'],
  25: ['Sinaloa', 'Culiacán', 'Mazatlán', 'Los Mochis'], 26: ['Sonora', 'Hermosillo', 'Ciudad Obregón', 'Guaymas'], 27: ['Villahermosa', 'Comalcalco'], 28: ['Tamaulipas', 'Tampico', 'Matamoros', 'Reynosa'],
  29: ['Tlaxcala', 'Huamantla'], 30: ['Veracruz', 'Xalapa', 'Papantla', 'Coatepec', 'Boca del Río'], 31: ['Yucatán', 'Izamal'], 32: ['Zacatecas', 'Fresnillo', 'Jerez de García Salinas'],
};
const AMBIGUOUS = ['10', '12', '13', '17', '27'];
// Sin mirar hacia atrás con `(?<!`: Safari no lo entiende antes de iOS 16.4 y la app acepta desde 16.0.
const wholeWord = (pattern, before = '(?:^|[^\\p{L}\\d])') => new RegExp(`${before}(?:${pattern})(?![\\p{L}\\d])`, 'u');
const escaped = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = {};
const stateIn = (text, state) => { patterns[state] ??= [wholeWord(KNOWN[state].join('|')), ...(AMBIGUOUS.includes(state) ? [wholeWord(STATES[state], '(?:, |[Ee]stado de )')] : [])]; return patterns[state].some((pattern) => pattern.test(text)); };
// Hay municipios que se llaman igual en varios estados: el nombre solo cuenta si el texto también habla del estado.
const mentioned = (text, home) => (!stateIn(text, stateOf(home)) ? 0 : home.id.length === 5 && wholeWord(escaped(home.name)).test(text) ? MUNICIPALITY : STATE);

// ───── Cercanía ─────
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const MUNICIPALITY = 4; const STATE = 3;
// Qué tan de casa es algo: su municipio, su estado, un ingrediente de su tierra o nada. `note` es la frase que se muestra.
// `places` es lo que marcó el equipo en el panel; `text`, lo que se lee cuando nadie lo ha marcado.
export const closeness = (home, { places = [], text = '', recipe = null } = {}) => {
  if (!isPlace(home)) return { score: 0, note: '' };
  const state = stateOf(home); const near = places.filter((place) => stateOf(place) === state);
  const same = home.id.length === 5 && near.find((place) => place.id === home.id); if (same) return { score: MUNICIPALITY, note: capital(from(same.name)) };
  if (near.length) return { score: STATE, note: capital(from(near[0].name)) };
  const found = mentioned(text, home); if (found) return { score: found, note: capital(from(found === MUNICIPALITY ? home.name : STATES[state])) };
  const origin = recipe && originOf(recipe, state);
  return origin ? { score: origin.score, note: `Con ${origin.name}, producto ${from(STATES[state])}` } : { score: 0, note: '' };
};
export const recipeCloseness = (home, recipe) => closeness(home, { places: recipe.places, text: `${recipe.name}. ${recipe.description ?? ''}`, recipe });
export const noteCloseness = (home, note) => closeness(home, { places: note.places, text: `${note.title}. ${note.excerpt ?? ''}` });
export const workCloseness = (home, work) => closeness(home, { text: `${work.title}. ${work.summary ?? ''}` });
// Lo de casa primero; entre iguales se respeta el orden que ya tenían.
export const localFirst = (list, measure) => list.map((item) => ({ item, score: measure(item).score })).sort((a, b) => b.score - a.score).map(({ item }) => item);

// ───── Buscar un municipio ─────
// `rows` viene de data/municipios.json: [clave, nombre, miles de habitantes, puntos, otros nombres].
const SHORT_NAMES = { '09': 'CDMX', 15: 'Edomex' };
const asPlace = ([id, name]) => ({ id, name });
export const searchPlaces = (rows, query, limit = 8) => {
  const wanted = plain(query).trim(); if (wanted.length < 2) return [];
  const rank = (name) => { const text = plain(name); return text === wanted ? 3 : text.startsWith(wanted) ? 2 : text.includes(` ${wanted}`) ? 1 : 0; };
  const states = Object.entries(STATES).map(([id, name]) => ({ place: { id, name }, rank: Math.max(rank(name), rank(SHORT_NAMES[id] ?? '')), people: Infinity }));
  const towns = rows.flatMap((row) => [row[1], ...(row[4] ?? [])].map((name) => ({ place: { id: row[0], name }, rank: Math.max(rank(name), plain(placeLabel({ id: row[0], name })).startsWith(wanted) ? 2 : 0), people: row[2] })));
  return [...states, ...towns].filter((item) => item.rank).sort((a, b) => b.rank - a.rank || b.people - a.people).slice(0, limit).map((item) => item.place);
};
const FAR = 150; // kilómetros: más lejos que esto de cualquier municipio, la persona no está en México
const KM_PER_DEGREE = 111;
// Los municipios más cercanos a un punto. Se calcula aquí mismo para no mandar la posición a ningún servicio.
export const nearestPlaces = (rows, latitude, longitude, limit = 3) => {
  const shrink = Math.cos((latitude * Math.PI) / 180);
  const distance = (points) => { let best = Infinity; for (let index = 0; index < points.length; index += 2) best = Math.min(best, Math.hypot(points[index] - latitude, (points[index + 1] - longitude) * shrink) * KM_PER_DEGREE); return best; };
  return rows.map((row) => ({ place: asPlace(row), away: distance(row[3]) })).filter((item) => item.away <= FAR).sort((a, b) => a.away - b.away).slice(0, limit).map((item) => item.place);
};
