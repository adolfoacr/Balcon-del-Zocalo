// Correcciones de ortografía y estilo a lo que se publicó con el panel anterior, que ya no se puede editar ahí.
// Cada una se aplica solo si el texto sigue idéntico al original. Al publicar desde el panel nuevo, lo corregido
// queda guardado en el sitio y desde entonces manda lo que escriba el equipo.
const CORRECTIONS = new Map([
  ['SALON CENTRAL', 'Salón Central'],
  ['TACO TASTING ROOM', 'Taco Tasting Room'],
  ['RESERVA', 'Reservar'],
  // Receta «Gnocchis de pan». Un texto vacío quita el renglón: «Emplatado» quedó dentro del paso siguiente.
  ['Gnocchis de Pan', 'Gnocchis de pan'],
  ['1- Empezamos hidratando la harina de pan con la leche. Ya que no tenga grumos agregamos el huevo, incorporamos y agregamos el parmesano rallado muy fino y terminamos añadiendo la harina.', 'Empezamos hidratando la harina de pan con la leche. Cuando ya no tenga grumos, agregamos el huevo, incorporamos, agregamos el parmesano rallado muy fino y terminamos añadiendo la harina.'],
  ['Se trabaja hasta que la masa se despegue sola, formamos una bola y  dejamos reposar media hora. Después del tiempo indicado, ya podemos empezar a formar los gnocchis amasando en forma de salchicha de 1 cm de grosor y cortamos en secciones de 2 cm, los enharinamos para que no se peguen y repartimos en porciones de 6 gnocchis.', 'Trabajamos la masa hasta que se despegue sola, formamos una bola y dejamos reposar media hora. Después del tiempo indicado, ya podemos empezar a formar los gnocchis, amasando en forma de salchicha de 1 cm de grosor. Cortamos en secciones de 2 cm, los enharinamos para que no se peguen y repartimos en porciones de 6 gnocchis.'],
  ['2- Para la salsa lavamos perfectamente la verdura y cortamos a la mitad para después darle un poco de color ya sea a la brasa o en placha. Ya fríos juntamos con el agua, sal y koji en una bolsa al vacío para llevar a termocirculador a 55 grados por 3 horas. Pasado este tiempo licuamos los tomates, los chiles y el arroz sin el agua de la cocción, colaremos muy bien para después llevar a ebullición y ligar con un poco de maizena. Terminamos añadiendo la crema temperada, incorporando bien hasta que dé un hervor más y retiramos del fuego.', 'Para la salsa, lavamos perfectamente la verdura y la cortamos a la mitad para después darle un poco de color, ya sea a la brasa o en plancha. Ya fría, la juntamos con el agua, la sal y el koji en una bolsa al vacío para llevar a termocirculador a 55 °C por 3 horas. Pasado este tiempo, licuamos los tomates, los chiles y el arroz sin el agua de la cocción, y colamos muy bien para después llevar a ebullición y ligar con un poco de maicena. Terminamos añadiendo la crema temperada, incorporando bien hasta que dé un hervor más, y retiramos del fuego.'],
  ['3- Para el bacalao, cortamos en cubos de 1 cm x 1 cm y en bolsas al vacio juntamos  6 pedazos con aceite, ajo, laurel, tomillo, romero y chile de árbol para llevar a confitar a 65 grados celsius por 20 min.', 'Para el bacalao, cortamos en cubos de 1 cm × 1 cm y, en bolsas al vacío, juntamos 6 pedazos con aceite, ajo, laurel, tomillo, romero y chile de árbol para llevar a confitar a 65 °C por 20 min.'],
  ['4- Cortamos la cebolla y el cuaresmeño en brunoise para saltearlos con mantequilla y reservar.', 'Cortamos la cebolla y el cuaresmeño en brunoise para saltearlos con mantequilla y reservar.'],
  ['Clarificamos mantequilla', 'Clarificamos la mantequilla.'],
  ['5- Blanqueamos los gnocchis hasta que floten y salteamos hasta que doren en mantequilla clarificada. En otro sartén con el sofrito de cebolla y cuaresmeño salteamos los escamoles y las almejas, deglazamos con la reducción de vino blanco y terminamos con sal y unas gotas de limón para después agregar la salsa suiza y llevar a hervor.', 'Blanqueamos los gnocchis hasta que floten y los salteamos en mantequilla clarificada hasta que doren. En otro sartén, con el sofrito de cebolla y cuaresmeño, salteamos los escamoles y las almejas, desglasamos con la reducción de vino blanco y terminamos con sal y unas gotas de limón para después agregar la salsa suiza y llevar a hervor.'],
  ['6- Para la manzana negra lavamos bien la manzana la partimos a la mitad y metemos a bolsa al vacío sin que se toquen la mitades, y mantendremos a 80 grados durante 5 semanas en cámara deshidratadora.', 'Para la manzana negra, lavamos bien la manzana, la partimos a la mitad y la metemos en una bolsa al vacío sin que se toquen las mitades. La mantenemos a 80 °C durante 5 semanas en cámara deshidratadora.'],
  ['7- Emplatado:', ''],
  ['En el plato colocamos primero los gnocchis y encima de estos la salsa suiza con los escamoles, almejas y para terminar abrimos la bolsa de bacalao y colocamos los cubos encima de todo.', 'Para emplatar, colocamos primero los gnocchis en el plato y, encima de estos, la salsa suiza con los escamoles y las almejas. Para terminar, abrimos la bolsa de bacalao y colocamos los cubos encima de todo.'],
  ['Se raya manzana negra por encima de todo.', 'Rallamos manzana negra por encima de todo.'],
  ['harina de merma de pan\t\t0.200\tkg', 'Harina de merma de pan: 0.200 kg'],
  ['leche\t\t0.100\tlt', 'Leche: 0.100 l'],
  ['huevo\t\t0.050\tkg', 'Huevo: 0.050 kg'],
  ['queso parmesano\t\t0.050\tkg', 'Queso parmesano: 0.050 kg'],
  ['harina de trigo\t\t0.050\tkg', 'Harina de trigo: 0.050 kg'],
  ['salsa suiza', 'Salsa suiza:'],
  ['crema para batir \t\t0.150\tlt', 'Crema para batir: 0.150 l'],
  ['chile wero\t\t0.150\tkg', 'Chile güero: 0.150 kg'],
  ['tomate verde\t\t0.800\tkg', 'Tomate verde: 0.800 kg'],
  ['koji\t\t\tkg', 'Koji'],
  ['sal\t\t0.082\tkg', 'Sal: 0.082 kg'],
  ['maizena \t\t0.020', 'Maicena: 0.020'],
  ['sofrito', 'Sofrito:'],
  ['mantequilla\t\t0.150\tkg', 'Mantequilla: 0.150 kg'],
  ['cuaresmeño\t\t0.100\tkg', 'Cuaresmeño: 0.100 kg'],
  ['cebolla blanco\t\t0.100\tkg', 'Cebolla blanca: 0.100 kg'],
  ['vino blanco\t\t0.500\tkg', 'Vino blanco: 0.500 kg'],
  ['jugo de limon\t\t0.001\tlt', 'Jugo de limón: 0.001 l'],
  ['proteinas', 'Proteínas:'],
  ['escamoles\t\t0.300\tkg', 'Escamoles: 0.300 kg'],
  ['almejas\t\t0.200\tkg', 'Almejas: 0.200 kg'],
  ['bacalao negro\t\t0.150\tkg', 'Bacalao negro: 0.150 kg'],
  ['aceite\t\t0.250\tlt', 'Aceite: 0.250 l'],
  ['ajo\t\t0.001\tkg', 'Ajo: 0.001 kg'],
  ['laurel\t\t0.001\tkg', 'Laurel: 0.001 kg'],
  ['tomillo\t\t0.001\tkg', 'Tomillo: 0.001 kg'],
  ['romero\t\t0.001\tkg', 'Romero: 0.001 kg'],
  ['chile de arbol\t0.001\tkg', 'Chile de árbol: 0.001 kg'],
  ['manzana negra', 'Manzana negra:'],
  ['manzana negra\t\t1.000\tpza', 'Manzana negra: 1.000 pza'],
  ['manzana gala\t\t0.120', 'Manzana gala: 0.120'],
]);

export const correctTexts = (value) => {
  if (typeof value === 'string') return CORRECTIONS.get(value) ?? value;
  if (Array.isArray(value)) return value.filter((item) => CORRECTIONS.get(item) !== '').map(correctTexts);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, correctTexts(item)]));
  return value;
};
