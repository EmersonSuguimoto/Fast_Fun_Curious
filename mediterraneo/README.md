# A inundação do Mediterrâneo em 3D

Treze cenas em three.js sobre a Crise de Salinidade do Messiniano e a enchente que refez o Mediterrâneo. O relevo é real e a água de Gibraltar e da Sicília vem de uma simulação de águas rasas. Tudo vira MP4 quadro a quadro.

## Ver no navegador

```
node servidor.mjs        # abre em http://127.0.0.1:8080
```

Escolha a cena, arraste o tempo, ligue ou desligue os textos. Precisa da pasta `dados/` (veja abaixo).

## Gerar os vídeos

Precisa de Node, Playwright com Chromium e ffmpeg.

```
node renderizar.mjs                          # as 13 cenas, 1920x1080, 30 qps, em saida/
node renderizar.mjs C09                      # uma cena
node renderizar.mjs C09 --sem-texto          # sem textos, para editar por cima
node renderizar.mjs C09 --largura 3840       # 4K
node renderizar.mjs C01 --de 8 --ate 16 --sufixo _p1   # um trecho, para dividir em processos
node renderizar.mjs C01 --foto 3,12,20       # imagens paradas
```

Sem placa de vídeo cada quadro leva cerca de 1 segundo. Com placa, tente `--gl d3d11` (Windows), `--gl metal` (Mac) ou `--gl gl` (Linux).

## Recriar a pasta dados/

Ela tem uns 620 MB e não vai para o repositório. Precisa de Python com numpy, scipy, numba, pillow e pyshp.

```
python ferramentas/baixar_relevo.py cache/
python ferramentas/preparar_dados.py cache/ NE2_HR_LC.tif ne_50m_admin_0_countries.shp
python ferramentas/simular.py gib
python ferramentas/simular.py sic
```

Os dois arquivos do meio são do Natural Earth: *Natural Earth II, large size, land cover* e *Admin 0 – Countries, 1:50m*.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `src/cenas.js` | As 13 cenas: câmera, tempos e textos. É aqui que se muda quase tudo. |
| `src/motor.js` | Relevo, água, céu, sal, textos e setas |
| `ferramentas/preparar_dados.py` | Recorta o relevo, separa as bacias, calcula volumes e a curva da enchente |
| `ferramentas/simular.py` | Simulação de águas rasas (HLL, atrito de Manning) |

A duração de cada cena está em `dur`, no começo dela em `src/cenas.js`. Os tempos dos textos são em segundos desde o início da cena.

## Limites

- O relevo é o de hoje, não o de 5 milhões de anos atrás.
- Alturas exageradas: 24× no mapa geral, 6× em Gibraltar, 5× na Sicília.
- Gibraltar simulado: 71 milhões de m³/s, contra 68 a 100 milhões nos estudos.
- Sicília: o nível de chegada da água é ilustrativo.
- A contagem de dias da cena C13 vem de um modelo simplificado, ajustado para o pico de 100 milhões de m³/s.

## Créditos

Relevo: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (AWS Open Data; ETOPO1, SRTM, GMTED e outros). Cores e países: [Natural Earth](https://www.naturalearthdata.com/), domínio público. [three.js](https://threejs.org/) (MIT) e fonte [Barlow](https://github.com/jpt/barlow) (OFL), licenças em `vendor/`.
