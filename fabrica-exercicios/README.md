# Fábrica de vídeos de exercícios

Gera vídeos de exercícios de academia com um manequim 3D animado por código. Não usa Blender nem IA de vídeo: movimento, equipamentos, câmera, músculos e textos vêm dos arquivos em `src/`.

Há dois manequins, homem e mulher. Por baixo da pele existe uma camada com 27 músculos (fibras, tendões e fáscia), que aparece sobre a região trabalhada no exercício.

## Começar

Precisa de Node 20+ e ffmpeg.

```bash
cd fabrica-exercicios
npm install
npx playwright install chromium   # dispensável se você já tem Chrome ou Edge
npm run preview                   # abre o estúdio em http://127.0.0.1:5173
```

No preview você troca de exercício, manequim, formato e repetições, e copia o comando para gerar o vídeo.

## Gerar vídeos

```bash
node render.mjs --exercicio supino-reto            # um exercício, com o homem
node render.mjs -e supino-reto --manequim mulher   # com a mulher (ou `ambos`)
node render.mjs --grupo peito --compilar           # o grupo todo, mais um vídeo único
node render.mjs --tudo --formato horizontal        # catálogo inteiro para YouTube
node render.mjs --grupo costas --rascunho          # rápido, para conferir
node render.mjs --tudo --folha                     # imagens de conferência
node render.mjs --ajuda                            # todas as opções
```

Os arquivos saem em `saida/<grupo>/<exercicio>-<manequim>-<formato>.mp4`. Formatos: `vertical` (1080x1920), `quadrado` (1080x1080) e `horizontal` (1920x1080).

Cada vídeo tem três tomadas: geral, segundo ângulo e close no músculo. A câmera calcula o enquadramento sozinha em qualquer formato.

### Músculos internos

| `--musculos` | O que mostra |
|---|---|
| `auto` (padrão) | A pele se abre só sobre os músculos trabalhados; no close, a musculatura toda aparece |
| `corpo` | Musculatura toda, do começo ao fim |
| `pele` | Nunca mostra por dentro |

A roupa continua opaca, exceto sobre o músculo trabalhado.

## Catálogo

| Grupo | Exercícios |
|---|---|
| `peito` | Supino reto, crucifixo com halteres, flexão de braço |
| `costas` | Puxada frontal, remada curvada, barra fixa |
| `ombros` | Desenvolvimento com halteres, elevação lateral, elevação frontal |
| `biceps` | Rosca direta, rosca martelo |
| `triceps` | Tríceps na polia, tríceps testa |
| `quadriceps` | Agachamento livre, leg press 45°, cadeira extensora |
| `gluteos` | Stiff, elevação pélvica, afundo com halteres |
| `panturrilha` | Panturrilha em pé |
| `abdomen` | Abdominal supra, elevação de pernas |

Vermelho marca os músculos principais; laranja, os auxiliares.

## Criar um exercício

Acrescente um objeto no arquivo do grupo, em `src/exercicios/`. Exemplo:

```js
{
  id: 'rosca-inversa', nome: 'Rosca inversa', equipamento: 'Barra',
  primarios: ['antebraco'], secundarios: ['biceps'],          // ids em src/musculos.js
  tempo: { ida: 1.1, pausaFim: 0.3, volta: 1.5, pausaInicio: 0.2 }, // segundos
  fases: ['Sobe', 'Desce'], forca: 'ida',                     // em qual fase o músculo faz força
  dicas: ['Uma por tomada', 'Curtas', 'Diretas'],
  vistas: [[36, 8], [90, 5]], foco: [40, 10],                 // [giro, altura] da câmera, em graus
  montar: () => ({ barra: eq.barra({ comp: 1.35, curta: true, anilhas: [0.1] }) }),
  pose: (c) => ({                                             // c: 0 = início, 1 = fim do movimento
    quadril: { pos: [0, 0.955, -0.01], rot: [2, 0, 0] },
    pes: { E: { bola: [0.14, 0, 0.115], yaw: 10 } },
    maos: { E: { alvo: [0.215, ...arco([0, 1.165, 0], RAIO_PEGADA, mix(17, 125, c)).slice(1)], polegar: [-1, 0, 0], polo: [0.12, -0.7, -1] } },
  }),
  animar: (c, pecas, r) => eq.prenderNasDuas(pecas.barra, r.pegadas),
}
```

- **Eixos:** metros, Y para cima, manequim olhando para +Z. Giro 0° é de frente, 90° é o lado esquerdo dele, 180° são as costas.
- **Lados:** descreva só o lado `E`; o `D` é espelhado. Para movimentos assimétricos, informe os dois (veja o afundo).
- **Mãos e pés:** `maos` e `pes` recebem o ponto de contato, e o corpo se ajusta (cinemática inversa). `bracos` e `pernas` recebem ângulos.
- **`polo`:** direção para onde o cotovelo ou o joelho aponta.

Depois rode:

```bash
npm run verificar                                  # alcance, ângulos articulares, piso e saltos
node render.mjs --folha -e rosca-inversa           # confira a imagem antes do vídeo
```

O verificador aponta erros mecânicos, mas não substitui a revisão da técnica por um profissional de educação física.

## Onde mexer

| Arquivo | O que controla |
|---|---|
| `src/musculos.js` | Mapa anatômico: nome e trajeto de cada músculo, da origem à inserção |
| `src/corpo.js` | Porte e proporções dos dois manequins |
| `src/manequim.js` | Cores da pele, do cabelo, da roupa e do destaque muscular |
| `src/pele.js`, `src/cabelo.js` | Aparência da pele, dos músculos, da roupa e do cabelo |
| `src/esqueleto.js` | Articulações e cinemática inversa |
| `src/equipamentos.js` | Barras, halteres, bancos e máquinas |
| `src/exercicios/index.js` | Grupos musculares e cor de cada um |
| `src/estudio.js` | Cenário, luz, câmera e linha do tempo |
| `src/legenda.js` | Textos, formatos e posições na tela |

## Mudar o corpo ou os músculos

O corpo parte da malha humana aberta do projeto [MakeHuman](https://github.com/makehumancommunity/makehuman). A malha e as formas são CC0 (domínio público), então os vídeos podem ter uso comercial. O resultado já está pronto em `modelos/`; só rode a ferramenta de novo se mudar `formas` em `src/corpo.js` ou o mapa em `src/musculos.js`:

```bash
git clone --depth 1 https://github.com/makehumancommunity/makehuman ../../makehuman
node ferramentas/gerar-corpos.mjs ../../makehuman
```

## Velocidade

A primeira linha do render mostra se ele está usando a placa de vídeo ou o processador. No processador, os quadros são divididos entre até quatro navegadores e cada vídeo em 1080p leva alguns minutos. Use `--rascunho` enquanto ajusta e `--paralelo N` para mudar a divisão.
