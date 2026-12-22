# Visualizador 3D: armário para sótão em pinus

Aplicação estática em HTML, CSS e JavaScript (módulos ES6) com Three.js r187. Não tem backend nem etapa de build, e todas as bibliotecas estão em `vendor/`, então funciona sem internet.

## Executar

Módulos ES6 não carregam por `file://`; use um servidor HTTP simples na pasta do projeto:

```bash
python3 -m http.server 8080     # ou: npx serve
```

Abra http://localhost:8080.

## Testes

```bash
node --test tests/*.test.js     # Node 20 ou mais novo, sem dependências
```

Cobrem o perfil do teto, a folga, a base, o vão de 900 mm, o limite das portas (comparado à solução analítica), interferências entre peças em 150 configurações variadas e a consistência do plano de corte.

## Organização

| Arquivo | Conteúdo |
|---|---|
| `main.js` | Liga modelo, cena e painel; animações e desfazer |
| `js/config.js` | Medidas padrão, constantes construtivas e limites |
| `js/dimensions.js` | Perfil do teto e todas as cotas derivadas |
| `js/structure.js` | Base, quadro, laterais, divisórias, topo |
| `js/shelves.js` | Prateleiras, reforços, montantes, vãos |
| `js/doors.js` | Folhas, dobradiças, cinemática e limites de abertura |
| `js/fixings.js` | Mãos francesas, cantoneiras, parafusos |
| `js/cutlist.js`, `js/export.js` | Plano de corte, encaixe nas barras, CSV e PDF |
| `js/validate.js`, `js/geometry2d.js` | Checagem dimensional e colisões |
| `js/scene.js`, `lighting.js`, `materials.js`, `meshes.js`, `environment.js`, `annotations.js` | Three.js |
| `js/ui.js` | Painel lateral |

O modelo (`js/cabinet.js`) é composto só de dados. O 3D, o plano de corte e as validações leem as mesmas peças, portanto não podem divergir.

## Convenções

- Milímetros em tudo. X da esquerda para a direita, Y a partir do piso, Z a partir da parede.
- A folga ao teto é medida na vertical.
- O ponto B (X = 1.210) cai dentro do módulo 2. Ali o topo segue reto se o desvio for de até 3 mm e sempre para baixo; acima disso, a peça é emendada no ponto B.
- A profundidade de 480 mm é da estrutura. As portas de 25 mm ficam sobrepostas à frente dela.
- O eixo das dobradiças fica na aresta frontal externa da folha.

## Valores que não vieram do pedido

Altura livre do piso (250 mm), comprimento comercial de tábuas e sarrafos (3.000 mm), 5 mãos francesas, corte de serra de 4 mm, painel de porta de 6 mm com encaixe de 8 mm e tampo superior fechado. Todos são ajustáveis no painel, exceto o painel da porta, que fica em `js/config.js`.

## Limite de uso

As fixações são representação visual. Carga, buchas e resistência da alvenaria precisam de cálculo e verificação no local.
