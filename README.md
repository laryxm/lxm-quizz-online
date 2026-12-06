# Quizz 🍒

Projeto pessoal de Larissa: um quiz para celebrar a Amanda, com participantes jogando pelo celular e placar individual.

![Tela inicial do Quizz](docs/screenshots/tela-inicial.png)

## Jogar localmente

Instale o [Node.js 24 ou superior](https://nodejs.org/), baixe este repositório em **Code → Download ZIP**, extraia e abra um terminal na pasta. Execute:

```sh
npm start
```

Não é necessário instalar dependências. Abra o endereço `http://localhost:9191` para criar a sala. Deixe o terminal aberto durante a brincadeira.

O terminal também mostra o endereço para celulares na mesma rede Wi-Fi. Compartilhe esse endereço ou use **Copiar link para jogar** na sala. Cada pessoa entra com nome e código. A rede precisa permitir comunicação entre os dispositivos; redes de convidados podem bloquear isso. Se o computador pedir acesso à rede local, permita na rede de confiança usada no evento.

Este repositório público compartilha o código. Ele não publica uma partida na internet: Amanda pode baixar e executar no próprio computador. GitHub Pages não executa o servidor necessário às salas.

## Durante a partida

- A apresentadora clica em **Começar** uma vez. Cada pergunta seguinte já abre com cronômetro em andamento, sem botão “Valendo”.
- Quando todos os participantes cadastrados na sala respondem, o gabarito aparece automaticamente. O fim do tempo também revela a resposta.
- A apresentadora pode pausar, retomar, revelar antes, navegar pelos blocos e voltar ao início.
- Alternativas recebem pontos automaticamente pela rapidez. Respostas abertas são validadas pela apresentadora depois da revelação.
- **Perguntas e respostas** permite revisar e ajustar o banco da sala. **Resetar pontos** pede confirmação.
- Até 50 participantes por sala; salas expiram após 72 horas. Quem entrar e deixar de jogar ainda conta para “todos responderam”; nesse caso, o tempo encerra a rodada.
- A versão original com duas equipes continua em `/equipes.html`.

O banco inclui nostalgia, moda por década e músicas de Sandy & Junior, Dua Lipa, Bad Bunny e outros artistas. Revise as perguntas pessoais e os itens pendentes antes da brincadeira. Vídeos do YouTube precisam de internet e podem depender da disponibilidade do vídeo. As salas funcionam na rede local.

## Dados e configuração

As partidas ficam em `.dev-data/rooms.sqlite`, somente no computador que executa o servidor. Essa pasta não é enviada ao GitHub. O navegador guarda a entrada de cada participante e da apresentadora; preserve a aba da apresentadora para manter o acesso à sala.

Configurações opcionais estão em `.env.example`; são variáveis de ambiente do terminal (o aplicativo não carrega `.env` automaticamente). Exemplos:

```sh
QUIZZ_DEV_PORT=9192 npm start
QUIZZ_PUBLIC_URL=http://192.168.1.20:9191 npm start
```

`QUIZZ_PUBLIC_URL` substitui o endereço compartilhado. `QUIZZ_BIND_HOST` controla a interface de rede; o padrão é `0.0.0.0` para permitir celulares no Wi-Fi. Use em rede local de confiança.

## Verificar

```sh
npm test
npm run build
```

Os testes cobrem regras, isolamento entre salas, permissões, pontuação, respostas simultâneas, início e revelação automáticos, pausa e tempo esgotado.

## Estrutura e mídias

`public/` contém a interface e o banco inicial, `worker/` a API, `scripts/` o servidor local e a montagem, `drizzle/` o esquema de dados e `tests/` as verificações.

Créditos e fontes das imagens e do áudio: [public/FONTES.md](public/FONTES.md). As mídias mantêm suas licenças e direitos originais; a publicação deste repositório não transfere direitos sobre imagens ou músicas de terceiros.
