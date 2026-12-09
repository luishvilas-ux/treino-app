import type { MUSCLE_GROUPS } from "@/lib/utils";

/**
 * Banco de exercícios pronto. O treinador escolhe quais importar para a
 * própria biblioteca (onde pode editar, arquivar e adicionar vídeo).
 * Os vídeos (quando há) são animações curtas, sem áudio, só com a execução;
 * o treinador pode trocar por outro a qualquer momento.
 */
export type CatalogExercise = {
  name: string;
  muscle_group: (typeof MUSCLE_GROUPS)[number];
  tips: string;
  /** Vídeo curto, sem áudio, só com a execução (YouTube). */
  video?: string;
};

export const EXERCISE_CATALOG: CatalogExercise[] = [
  // Peito
  { name: "Supino reto com barra", muscle_group: "Peito", tips: "Escápulas retraídas e pés firmes no chão. Desça a barra até a linha do peito, cotovelos a cerca de 45° do tronco." },
  { name: "Supino reto com halteres", muscle_group: "Peito", tips: "Desça os halteres de forma controlada até a altura do peito e suba aproximando-os, sem bater um no outro." },
  { name: "Supino inclinado com barra", muscle_group: "Peito", tips: "Banco entre 30° e 45°. Desça a barra na parte alta do peito, sem tirar o quadril do banco." },
  { name: "Supino inclinado com halteres", muscle_group: "Peito", tips: "Banco entre 30° e 45°. Mantenha os punhos alinhados aos cotovelos durante todo o movimento." },
  { name: "Supino declinado com barra", muscle_group: "Peito", tips: "Prenda bem as pernas no apoio. Desça a barra na parte baixa do peito com controle." },
  { name: "Supino na máquina", muscle_group: "Peito", tips: "Ajuste o banco para as pegadas ficarem na linha do peito. Não estenda totalmente os cotovelos com tranco." },
  { name: "Crucifixo reto com halteres", muscle_group: "Peito", tips: "Cotovelos levemente flexionados e fixos. Abra até sentir alongar o peito, sem descer além da linha dos ombros." },
  { name: "Crucifixo inclinado com halteres", muscle_group: "Peito", tips: "Banco a cerca de 30°. Movimento em arco, como se abraçasse uma árvore." },
  { name: "Crucifixo na máquina (peck deck)", muscle_group: "Peito", tips: "Ombros encaixados para trás. Feche os braços contraindo o peito e volte devagar." },
  { name: "Crossover na polia alta", muscle_group: "Peito", tips: "Tronco levemente inclinado à frente. Traga as mãos para baixo e para o centro, contraindo o peito." },
  { name: "Crossover na polia baixa", muscle_group: "Peito", tips: "Puxe de baixo para cima até a altura do peito, cotovelos levemente flexionados." },
  { name: "Flexão de braços", muscle_group: "Peito", tips: "Corpo alinhado da cabeça aos pés, abdômen firme. Desça até o peito quase tocar o chão. Iniciantes: apoie os joelhos." },
  { name: "Mergulho nas paralelas (peito)", muscle_group: "Peito", tips: "Incline o tronco à frente e desça até os ombros ficarem na altura dos cotovelos. Evite se tiver dor no ombro." },
  { name: "Pullover com halter", muscle_group: "Peito", tips: "Braços quase estendidos. Leve o halter atrás da cabeça só até onde o ombro permitir, sem arquear a lombar." },

  // Costas
  { name: "Puxada frontal na polia", muscle_group: "Costas", tips: "Peito aberto e leve inclinação para trás. Puxe a barra até a parte alta do peito levando os cotovelos para baixo." },
  { name: "Puxada com pegada fechada (triângulo)", muscle_group: "Costas", tips: "Puxe o triângulo até o peito mantendo o tronco estável, sem balançar." },
  { name: "Puxada com pegada supinada", muscle_group: "Costas", tips: "Palmas voltadas para você, pegada na largura dos ombros. Puxe até o queixo passar a barra." },
  { name: "Barra fixa", muscle_group: "Costas", tips: "Comece com braços estendidos e suba até o queixo passar a barra, sem impulso. Use elástico ou máquina para auxiliar, se preciso." },
  { name: "Remada curvada com barra", muscle_group: "Costas", tips: "Tronco inclinado a cerca de 45°, coluna neutra. Puxe a barra até o abdômen, apertando as escápulas." },
  { name: "Remada unilateral com halter (serrote)", muscle_group: "Costas", tips: "Apoie joelho e mão no banco. Puxe o halter em direção ao quadril, sem girar o tronco." },
  { name: "Remada baixa na polia (triângulo)", muscle_group: "Costas", tips: "Coluna ereta, sem jogar o corpo para trás. Puxe até o abdômen e volte alongando as costas com controle." },
  { name: "Remada cavalinho (T-bar)", muscle_group: "Costas", tips: "Peito apoiado ou tronco firme. Puxe aproximando os cotovelos do corpo." },
  { name: "Remada na máquina", muscle_group: "Costas", tips: "Peito encostado no apoio. Puxe levando os cotovelos para trás e contraia as escápulas no final." },
  { name: "Pulldown com corda (braços estendidos)", muscle_group: "Costas", tips: "Braços quase estendidos, leve inclinação do tronco. Traga a corda até as coxas contraindo as costas." },
  { name: "Levantamento terra", muscle_group: "Costas", tips: "Barra próxima às canelas, coluna neutra. Empurre o chão com os pés e estenda quadril e joelhos juntos. Técnica antes de carga." },

  // Ombros
  { name: "Desenvolvimento com halteres", muscle_group: "Ombros", tips: "Sentado com encosto. Suba os halteres acima da cabeça sem bater um no outro e desça até a altura das orelhas." },
  { name: "Desenvolvimento com barra (militar)", muscle_group: "Ombros", tips: "Abdômen e glúteos contraídos. Empurre a barra para cima passando próximo ao rosto, sem arquear a lombar." },
  { name: "Desenvolvimento na máquina", muscle_group: "Ombros", tips: "Ajuste o banco para as pegadas ficarem na altura dos ombros. Suba sem travar os cotovelos com tranco." },
  { name: "Desenvolvimento Arnold", muscle_group: "Ombros", tips: "Comece com as palmas para você e gire os punhos enquanto sobe os halteres." },
  { name: "Elevação lateral com halteres", muscle_group: "Ombros", tips: "Cotovelos levemente flexionados. Eleve até a altura dos ombros, sem balançar o tronco." },
  { name: "Elevação lateral na polia", muscle_group: "Ombros", tips: "Cabo passando pela frente do corpo. Eleve até a linha do ombro com controle." },
  { name: "Elevação frontal com halteres", muscle_group: "Ombros", tips: "Eleve à frente até a altura dos ombros, alternando ou simultâneo, sem impulso." },
  { name: "Crucifixo inverso com halteres", muscle_group: "Ombros", tips: "Tronco inclinado à frente, coluna neutra. Abra os braços contraindo a parte de trás dos ombros." },
  { name: "Crucifixo inverso na máquina", muscle_group: "Ombros", tips: "Peito no apoio. Abra os braços em arco, mantendo os cotovelos na altura dos ombros." },
  { name: "Face pull na polia", muscle_group: "Ombros", tips: "Corda na altura do rosto. Puxe abrindo as mãos para os lados da cabeça, cotovelos altos." },
  { name: "Remada alta", muscle_group: "Ombros", tips: "Pegada mais aberta que os ombros. Suba até a linha do peito; evite se tiver dor no ombro." },
  { name: "Encolhimento com halteres", muscle_group: "Ombros", tips: "Braços estendidos. Suba os ombros em direção às orelhas, sem girar, e desça devagar." },

  // Bíceps
  { name: "Rosca direta com barra", muscle_group: "Bíceps", tips: "Cotovelos colados ao corpo. Suba sem jogar o tronco para trás e desça devagar." },
  { name: "Rosca direta com barra W", muscle_group: "Bíceps", tips: "A barra W alivia os punhos. Cotovelos fixos ao lado do corpo." },
  { name: "Rosca alternada com halteres", muscle_group: "Bíceps", tips: "Gire o punho (palma para cima) enquanto sobe. Um braço de cada vez, sem balançar." },
  { name: "Rosca martelo", muscle_group: "Bíceps", tips: "Palmas voltadas uma para a outra durante todo o movimento. Cotovelos fixos." },
  { name: "Rosca concentrada", muscle_group: "Bíceps", tips: "Sentado, cotovelo apoiado na parte interna da coxa. Suba contraindo o bíceps no topo." },
  { name: "Rosca Scott", muscle_group: "Bíceps", tips: "Braços bem apoiados no banco. Não estenda totalmente o cotovelo com tranco na descida." },
  { name: "Rosca na polia baixa", muscle_group: "Bíceps", tips: "Cotovelos fixos ao lado do corpo. Tensão constante: desça sem deixar o peso encostar." },
  { name: "Rosca inclinada com halteres", muscle_group: "Bíceps", tips: "Banco a cerca de 45°, braços estendidos para baixo. Suba sem tirar os ombros do encosto." },

  // Tríceps
  { name: "Tríceps na polia com barra", muscle_group: "Tríceps", tips: "Cotovelos colados ao corpo. Estenda totalmente os braços e volte só até 90°." },
  { name: "Tríceps na polia com corda", muscle_group: "Tríceps", tips: "Cotovelos fixos. No final, afaste as pontas da corda para os lados." },
  { name: "Tríceps testa com barra W", muscle_group: "Tríceps", tips: "Cotovelos apontando para o teto. Desça a barra em direção à testa com controle." },
  { name: "Tríceps francês com halter", muscle_group: "Tríceps", tips: "Halter atrás da cabeça, cotovelos apontando para cima e próximos à cabeça." },
  { name: "Tríceps coice com halter", muscle_group: "Tríceps", tips: "Tronco inclinado, braço paralelo ao corpo. Estenda o cotovelo sem mexer o ombro." },
  { name: "Mergulho no banco", muscle_group: "Tríceps", tips: "Mãos no banco atrás do corpo, quadril próximo ao banco. Desça até 90° nos cotovelos." },
  { name: "Supino fechado", muscle_group: "Tríceps", tips: "Pegada na largura dos ombros, cotovelos próximos ao corpo na descida." },
  { name: "Tríceps unilateral na polia", muscle_group: "Tríceps", tips: "Um braço de cada vez, cotovelo fixo. Estenda totalmente e volte devagar." },

  // Antebraço
  { name: "Rosca de punho com barra", muscle_group: "Antebraço", tips: "Antebraços apoiados nas coxas, palmas para cima. Movimente só os punhos." },
  { name: "Rosca de punho inversa", muscle_group: "Antebraço", tips: "Antebraços apoiados, palmas para baixo. Suba o dorso das mãos com carga leve." },
  { name: "Rosca inversa com barra", muscle_group: "Antebraço", tips: "Pegada pronada (palmas para baixo). Cotovelos fixos ao lado do corpo." },
  { name: "Caminhada do fazendeiro", muscle_group: "Antebraço", tips: "Halteres pesados nas mãos, tronco ereto e ombros para trás. Caminhe com passos curtos." },

  // Abdômen
  { name: "Abdominal supra (crunch)", muscle_group: "Abdômen", tips: "Tire só as escápulas do chão, sem puxar o pescoço. Expire ao subir." },
  { name: "Abdominal infra (elevação de pernas)", muscle_group: "Abdômen", tips: "Lombar colada no chão. Desça as pernas só até onde conseguir manter a lombar apoiada." },
  { name: "Prancha frontal", muscle_group: "Abdômen", tips: "Cotovelos abaixo dos ombros, corpo em linha reta. Não deixe o quadril cair nem subir." },
  { name: "Prancha lateral", muscle_group: "Abdômen", tips: "Cotovelo abaixo do ombro, quadril elevado e alinhado com o corpo." },
  { name: "Abdominal bicicleta", muscle_group: "Abdômen", tips: "Leve o cotovelo em direção ao joelho oposto, girando o tronco, sem puxar o pescoço." },
  { name: "Abdominal na polia (ajoelhado)", muscle_group: "Abdômen", tips: "Ajoelhado, corda atrás da cabeça. Flexione o tronco enrolando a coluna, sem sentar nos calcanhares." },
  { name: "Elevação de pernas na barra", muscle_group: "Abdômen", tips: "Pendurado, suba as pernas (dobradas ou estendidas) sem balançar o corpo." },
  { name: "Abdominal remador", muscle_group: "Abdômen", tips: "Sentado, traga joelhos e tronco juntos ao centro e volte estendendo com controle." },
  { name: "Roda abdominal", muscle_group: "Abdômen", tips: "Comece de joelhos. Avance só até onde conseguir manter a lombar neutra." },
  { name: "Dead bug", muscle_group: "Abdômen", tips: "Deitado, lombar no chão. Estenda braço e perna opostos devagar, sem arquear as costas." },
  { name: "Pallof press", muscle_group: "Abdômen", tips: "De lado para a polia, empurre o cabo à frente do peito sem deixar o tronco girar." },

  // Lombar
  { name: "Hiperextensão lombar (banco romano)", muscle_group: "Lombar", tips: "Suba até o corpo ficar alinhado, sem hiperestender a coluna. Movimento controlado." },
  { name: "Bom dia com barra", muscle_group: "Lombar", tips: "Barra nas costas, joelhos levemente flexionados. Incline o tronco à frente com coluna neutra. Carga leve." },
  { name: "Superman", muscle_group: "Lombar", tips: "Deitado de bruços, eleve braços e pernas juntos e segure 1 a 2 segundos." },
  { name: "Perdigueiro (bird dog)", muscle_group: "Lombar", tips: "Em quatro apoios, estenda braço e perna opostos mantendo o quadril estável." },

  // Quadríceps
  { name: "Agachamento livre com barra", muscle_group: "Quadríceps", tips: "Pés na largura dos ombros, joelhos na direção das pontas dos pés. Desça mantendo o peito aberto e a coluna neutra." },
  { name: "Agachamento goblet", muscle_group: "Quadríceps", tips: "Halter ou kettlebell junto ao peito. Desça entre as pernas mantendo o tronco ereto." },
  { name: "Agachamento no Smith", muscle_group: "Quadríceps", tips: "Pés levemente à frente da barra. Desça controlando e suba empurrando com o pé inteiro." },
  { name: "Agachamento frontal", muscle_group: "Quadríceps", tips: "Barra apoiada na frente dos ombros, cotovelos altos. Tronco bem ereto durante a descida." },
  { name: "Agachamento hack", muscle_group: "Quadríceps", tips: "Costas bem apoiadas. Desça até onde mantiver o quadril encostado no apoio." },
  { name: "Leg press 45°", muscle_group: "Quadríceps", tips: "Lombar e quadril sempre encostados. Não estenda os joelhos com tranco no final." },
  { name: "Leg press horizontal", muscle_group: "Quadríceps", tips: "Costas apoiadas, pés na largura do quadril. Desça até 90° nos joelhos." },
  { name: "Cadeira extensora", muscle_group: "Quadríceps", tips: "Joelho alinhado ao eixo da máquina. Estenda e segure 1 segundo no alto, desça devagar." },
  { name: "Afundo com halteres", muscle_group: "Quadríceps", tips: "Passo à frente e desça o joelho de trás em direção ao chão. Tronco ereto." },
  { name: "Passada (avanço caminhando)", muscle_group: "Quadríceps", tips: "Dê passos largos alternando as pernas, joelho da frente sem passar muito da ponta do pé." },
  { name: "Agachamento búlgaro", muscle_group: "Quadríceps", tips: "Pé de trás apoiado no banco. Desça na vertical, a maior parte do peso na perna da frente." },
  { name: "Subida no banco (step-up)", muscle_group: "Quadríceps", tips: "Pé inteiro apoiado no banco. Suba empurrando com a perna de cima, sem impulsionar com a de baixo." },
  { name: "Agachamento sumô", muscle_group: "Quadríceps", tips: "Pés afastados e pontas para fora. Desça com os joelhos acompanhando os pés." },
  { name: "Agachamento na parede (isométrico)", muscle_group: "Quadríceps", tips: "Costas na parede, joelhos a 90°. Mantenha a posição pelo tempo indicado." },

  // Posteriores de coxa
  { name: "Mesa flexora", muscle_group: "Posteriores de coxa", tips: "Quadril colado no banco. Flexione os joelhos sem tirar o quadril e desça devagar." },
  { name: "Cadeira flexora", muscle_group: "Posteriores de coxa", tips: "Ajuste o apoio acima dos joelhos. Flexione até o máximo e volte com controle." },
  { name: "Flexora em pé (unilateral)", muscle_group: "Posteriores de coxa", tips: "Tronco firme no apoio. Flexione um joelho de cada vez, sem girar o quadril." },
  { name: "Stiff com barra", muscle_group: "Posteriores de coxa", tips: "Joelhos levemente flexionados e fixos. Leve o quadril para trás com a barra próxima às pernas, coluna neutra." },
  { name: "Stiff com halteres", muscle_group: "Posteriores de coxa", tips: "Halteres próximos às coxas. Desça até sentir alongar a parte de trás da coxa, sem arredondar as costas." },
  { name: "Levantamento terra romeno", muscle_group: "Posteriores de coxa", tips: "Comece em pé, leve o quadril para trás descendo a barra até abaixo dos joelhos e volte contraindo os glúteos." },
  { name: "Flexão nórdica", muscle_group: "Posteriores de coxa", tips: "Joelhos apoiados e tornozelos presos. Desça o corpo o mais devagar possível. Exercício avançado." },

  // Glúteos
  { name: "Elevação pélvica com barra (hip thrust)", muscle_group: "Glúteos", tips: "Costas apoiadas no banco, barra sobre o quadril (use proteção). Suba até o tronco ficar alinhado e contraia os glúteos." },
  { name: "Ponte de glúteos", muscle_group: "Glúteos", tips: "Deitado, pés próximos ao quadril. Eleve o quadril contraindo os glúteos, sem arquear a lombar." },
  { name: "Glúteo na polia (coice)", muscle_group: "Glúteos", tips: "Tornozeleira na polia baixa. Leve a perna para trás sem arquear a lombar." },
  { name: "Glúteo na máquina (coice)", muscle_group: "Glúteos", tips: "Tronco apoiado. Empurre a plataforma para trás contraindo o glúteo no final." },
  { name: "Glúteo 4 apoios com caneleira", muscle_group: "Glúteos", tips: "Em quatro apoios, eleve a perna dobrada até a linha do quadril, sem girar o tronco." },
  { name: "Abdução de quadril em pé na polia", muscle_group: "Glúteos", tips: "Leve a perna para o lado mantendo o tronco ereto e o pé apontando para frente." },
  { name: "Elevação pélvica unilateral", muscle_group: "Glúteos", tips: "Uma perna apoiada e a outra elevada. Suba o quadril sem deixá-lo cair para um lado." },

  // Adutores e abdutores
  { name: "Cadeira adutora", muscle_group: "Adutores", tips: "Feche as pernas com controle e volte devagar, sem deixar as placas baterem." },
  { name: "Adução na polia", muscle_group: "Adutores", tips: "Tornozeleira na polia, cruze a perna à frente da outra com o tronco ereto." },
  { name: "Cadeira abdutora", muscle_group: "Abdutores", tips: "Abra as pernas com controle. Pode inclinar levemente o tronco à frente para focar no glúteo médio." },
  { name: "Abdução lateral com elástico", muscle_group: "Abdutores", tips: "Elástico acima dos joelhos. Dê passos laterais mantendo leve agachamento." },

  // Panturrilha
  { name: "Panturrilha em pé na máquina", muscle_group: "Panturrilha", tips: "Desça o calcanhar até alongar bem e suba na ponta dos pés, segurando 1 segundo no alto." },
  { name: "Panturrilha sentado", muscle_group: "Panturrilha", tips: "Joelhos a 90°. Amplitude completa: alongue embaixo e contraia em cima." },
  { name: "Panturrilha no leg press", muscle_group: "Panturrilha", tips: "Só a ponta dos pés na plataforma, joelhos estendidos (sem travar). Movimente apenas os tornozelos." },
  { name: "Panturrilha unilateral no degrau", muscle_group: "Panturrilha", tips: "Uma perna no degrau, segure em um apoio. Desça e suba devagar." },

  // Corpo inteiro
  { name: "Burpee", muscle_group: "Corpo inteiro", tips: "Agache, leve os pés para trás em prancha, volte e salte. Ajuste o ritmo ao nível do aluno." },
  { name: "Kettlebell swing", muscle_group: "Corpo inteiro", tips: "O movimento vem do quadril, não dos braços. Projete o quadril à frente e contraia os glúteos." },
  { name: "Thruster com halteres", muscle_group: "Corpo inteiro", tips: "Agache com os halteres nos ombros e, ao subir, empurre-os acima da cabeça num só movimento." },
  { name: "Agachamento com desenvolvimento", muscle_group: "Corpo inteiro", tips: "Agachamento seguido de desenvolvimento de ombros. Tronco firme durante todo o movimento." },
  { name: "Levantamento terra com kettlebell", muscle_group: "Corpo inteiro", tips: "Kettlebell entre os pés, coluna neutra. Suba estendendo quadril e joelhos juntos." },
  { name: "Polichinelo", muscle_group: "Corpo inteiro", tips: "Abra e feche braços e pernas de forma coordenada. Ótimo para aquecimento." },
  { name: "Mountain climber", muscle_group: "Corpo inteiro", tips: "Em prancha alta, traga os joelhos ao peito alternadamente, sem subir o quadril." },

  // Cardio
  { name: "Esteira (caminhada)", muscle_group: "Cardio", tips: "Ritmo em que o aluno consiga conversar. Use inclinação para aumentar a intensidade." },
  { name: "Esteira (corrida)", muscle_group: "Cardio", tips: "Passadas curtas e cadência confortável. Aumente a velocidade de forma gradual." },
  { name: "Bicicleta ergométrica", muscle_group: "Cardio", tips: "Ajuste o banco para o joelho ficar levemente flexionado com o pedal embaixo." },
  { name: "Elíptico (transport)", muscle_group: "Cardio", tips: "Baixo impacto. Mantenha o tronco ereto e use os braços junto com as pernas." },
  { name: "Remo ergômetro", muscle_group: "Cardio", tips: "Ordem: pernas, tronco e braços na puxada; o inverso na volta. Coluna neutra." },
  { name: "Escada (simulador)", muscle_group: "Cardio", tips: "Apoie o pé inteiro no degrau e evite se pendurar no corrimão." },
  { name: "Pular corda", muscle_group: "Cardio", tips: "Saltos baixos na ponta dos pés, giro da corda vindo dos punhos." },

  // Mobilidade
  { name: "Mobilidade de quadril (90/90)", muscle_group: "Mobilidade", tips: "Sentado com as duas pernas a 90°, gire de um lado para o outro mantendo o tronco ereto." },
  { name: "Mobilidade de tornozelo na parede", muscle_group: "Mobilidade", tips: "Pé à frente da parede, leve o joelho em direção a ela sem tirar o calcanhar do chão." },
  { name: "Mobilidade torácica (rotação em 4 apoios)", muscle_group: "Mobilidade", tips: "Mão atrás da cabeça, gire o tronco abrindo o cotovelo para o teto." },
  { name: "Gato-camelo", muscle_group: "Mobilidade", tips: "Em quatro apoios, alterne arredondar e estender a coluna, devagar e com a respiração." },
  { name: "Alongamento de flexores do quadril", muscle_group: "Mobilidade", tips: "Afundo com o joelho de trás no chão, contraia o glúteo e leve o quadril à frente." },
  { name: "Rotação externa de ombro com elástico", muscle_group: "Mobilidade", tips: "Cotovelo colado ao corpo a 90°, gire o antebraço para fora. Carga leve, ótimo no aquecimento." },
];

/** Normaliza nomes para comparar ("Supino Reto" == "supino reto"). */
export function normalizeName(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Link de busca no YouTube, para achar um vídeo do exercício rapidamente. */
export function youtubeSearchUrl(name: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} execução correta`)}`;
}
