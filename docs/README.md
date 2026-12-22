# Documentação da API — Dashboard Cross

Guia para o time de frontend integrar com a API. A referência completa e
formal de cada endpoint está em [`openapi.yaml`](./openapi.yaml) (OpenAPI
3.0) — dá pra importar no Postman/Insomnia, abrir no
[Swagger Editor](https://editor.swagger.io/) (cole o conteúdo do arquivo),
ou gerar types TypeScript automaticamente (veja [Gerando types](#gerando-types-typescript-a-partir-da-spec)).

Este README explica o que a spec sozinha não mostra bem: fluxos, modelo de
domínio e decisões de negócio por trás de cada regra.

## Ambiente

- **Local:** `http://localhost:3000` (`npm run dev` na raiz do projeto)
- Toda rota exige `Authorization: Bearer <token>`, exceto `/auth/register`,
  `/auth/login`, `/auth/forgot-password`, `/auth/reset-password` e `/health`.

## Modelo de domínio

```
User            → identidade única (login/senha), independe do papel
Box             → o box/academia. Um User pode ser owner de vários.
BoxMembership   → User x Box x Role (COACH ou STUDENT)
                  Um usuário pode ter as duas linhas no mesmo box (ex:
                  coach que também treina). Tanto COACH quanto STUDENT
                  podem estar em VÁRIOS boxes de donos diferentes (comum
                  pra profissional que atende mais de um box, ou aluno
                  TotalPass/Gympass).
Movement        → catálogo global (seedado) + customizados por box
ClassOccurrence → uma aula específica (data/hora + coach)
Wod             → o treino daquela aula (1 aula = 0 ou 1 WOD)
WodPart         → uma parte do WOD (ex: "Parte A"), com scoreType e scheme
WodPartMovement → os movimentos que compõem uma parte
Checkin         → presença confirmada do aluno numa aula
Result          → resultado do aluno numa parte do WOD (categoria Rx/Scaled)
```

Pontos que não são óbvios só lendo a spec:

- **Posse de box não é um "papel"**: é só `Box.ownerId`. Um dono que treina
  precisa de uma linha `BoxMembership` com `role: STUDENT` separada —
  criada chamando `POST /boxes/{boxId}/members` com o próprio e-mail dele.
- **`myRole` em `GET /boxes`** retorna `OWNER`, `COACH` ou `STUDENT` — mas
  isso é calculado por box; o mesmo usuário pode ver papéis diferentes em
  boxes diferentes (ou não aparecer em um box que não é dele).
- **WOD**: `POST .../wod` cria (409 se a aula já tiver um). `PUT .../wod`
  edita o WOD existente (404 se não tiver nenhum) — partes são casadas pelo
  `order`: as que já existiam são atualizadas no lugar (preserva `id`, então
  resultados já lançados continuam válidos), as novas são criadas, e uma
  parte só pode ser removida (ausente no corpo) se ainda não tiver resultado
  registrado (senão 409).
- **Blocos (warmup/skill/advanced)**: mesmo esquema de `POST`/`PUT` do WOD,
  mas sem a trava de remoção — como não têm resultado associado, o `PUT`
  substitui tudo de uma vez.
- **Edição propaga pra aulas vinculadas**: quando o WOD/bloco de uma aula
  veio de um `apply` que aplicou o mesmo draft a várias aulas de uma vez
  (`POST .../wod-import/apply` com vários `classOccurrenceIds`, ou um
  `WodPlan` casado em mais de uma aula da data), todas elas compartilham
  `importBatchId` por baixo. Editar uma via `PUT .../wod` ou
  `PUT .../blocks/{kind}` propaga pra todas as outras do mesmo lote (e
  pro `draft` do `WodPlan` de origem, se ainda existir, pra aulas futuras
  também nascerem já com a edição). A resposta do `PUT` inclui
  `alsoUpdatedClassOccurrenceIds` com o id das outras aulas afetadas.
  Conteúdo criado avulso (`POST` direto numa única aula, sem passar por
  `apply`) não tem lote — edita só aquela aula, como sempre.
- **`timeCapSeconds`** é só informativo. Não há regra especial pra quem não
  termina um "for time" dentro do cap — o valor lançado é o que o aluno (ou
  coach) decidir registrar.
- **Ranking por categoria**: hoje só Rx/Scaled. Não tem split por gênero ou
  faixa etária (ainda).

## Fluxo típico (do zero até ver um ranking)

1. `POST /auth/register` → criar o usuário que vai ser o dono do box.
2. `POST /auth/login` → guardar o `token` retornado; usar em
   `Authorization: Bearer <token>` em tudo daqui pra frente.
3. `POST /boxes` → cria o box (quem chama vira owner).
4. Registrar os outros usuários (coach, alunos) via `POST /auth/register`.
5. `POST /boxes/{boxId}/members` (como owner) para cada um, informando
   `email` + `role` (`COACH` ou `STUDENT`). Repita pro próprio owner se ele
   também for treinar (`role: STUDENT`).
6. `GET /boxes/{boxId}/movements` para listar os movimentos disponíveis
   (ou `POST` nessa mesma rota pra cadastrar um customizado do box).
   `PUT /boxes/{boxId}/movements/{movementId}` edita um customizado do
   próprio box (404 pra movimento do catálogo global ou de outro box).
7. `POST /boxes/{boxId}/classes` (como owner/coach) → cria a aula,
   informando `coachMembershipId` (o id do `BoxMembership` do coach).
8. `POST /boxes/{boxId}/classes/{classId}/wod` → define o treino do dia
   para aquela aula (partes, movimentos, tipo de pontuação, timecap).

   Exemplo de corpo da requisição:
   ```json
   {
     "title": "21-15-9",
     "parts": [
       {
         "order": 1,
         "scoreType": "FOR_TIME",
         "scheme": "21-15-9 reps",
         "timeCapSeconds": 900,
         "movements": [
           { "movementId": "<id de Deadlift>", "order": 1, "note": "60kg" },
           { "movementId": "<id de Pull-up>", "order": 2 }
         ]
       }
     ]
   }
   ```
   Os `movementId` vêm do `GET /boxes/{boxId}/movements` (passo 6). Uma
   aula pode ter várias `parts` (ex: Parte A de força, Parte B metcon) —
   cada uma com seu próprio `scoreType`/`scheme`/`movements`.
8.1. Aquecimento e skill são opcionais e independentes do WOD — sem
   pontuação, sem ranking, só título/notas + lista de movimentos:
   `POST /boxes/{boxId}/classes/{classId}/blocks/warmup` e
   `POST /boxes/{boxId}/classes/{classId}/blocks/skill`, cada um uma vez
   só por aula (409 se já existe). `PUT` no mesmo path edita (404 se ainda
   não existir) — como bloco não tem resultado associado, a substituição é
   sempre completa, sem restrição nenhuma de remoção. Corpo igual ao do
   WOD, mas sem `scoreType`/`scheme`:
   ```json
   {
     "title": "Skill: Power Clean",
     "notes": "Subir carga a cada 2 reps, técnica > carga",
     "movements": [
       { "movementId": "...", "order": 1, "reps": "5", "note": "EMOM 10min" },
       { "movementId": "...", "order": 2, "reps": "200m" }
     ]
   }
   ```
9. Cada aluno chama `POST /boxes/{boxId}/classes/{classId}/checkins`
   (autenticado como ele mesmo) → recebe o `checkin.id`.
10. Cada aluno lança seu resultado:
    `POST /checkins/{checkinId}/results` com `wodPartId` + o valor
    correto pro `scoreType` daquela parte (ver tabela abaixo).
11. `GET /boxes/{boxId}/classes/{classId}/ranking` → ranking daquela aula.
12. `GET /boxes/{boxId}/ranking?month=YYYY-MM` → ranking geral do mês.
13. `GET /boxes/{boxId}/dashboard/daily?date=YYYY-MM-DD` → diário do box:
    todas as aulas do dia com aquecimento (`warmup`), skill (`skill`) e
    WOD, mais os tempos/resultados já lançados por aluno no WOD, sem
    ranking/ordenação (feito pra alimentar a tela de dashboard direto).
    Sem `date`, usa o dia atual no horário de Brasília.
14. Modo TV (estado compartilhado por box, um coach controla / a TV só
    consulta via polling a cada 2-3s):
    - `GET /boxes/{boxId}/dashboard/live` → aula + bloco selecionado
      (`activeBlockKind`: `warmup`/`skill`/`wod`/`checkins`) + cronômetro
      (`status`/`startedAt`/`accumulatedSeconds`/`direction`/
      `durationSeconds`). `direction`/`durationSeconds` só vêm de
      `timeCapSeconds` quando `activeBlockKind` é `wod`; em
      warmup/skill/checkins o cronômetro é livre (`up`, sem duração) —
      pra `checkins` fica irrelevante na prática, já que trocar seleção
      sempre reseta pra `idle`.
    - `PUT /boxes/{boxId}/dashboard/live/selection` com
      `{ classOccurrenceId, blockKind: "warmup" | "skill" | "wod" | "checkins", wodPartId }`
      → troca o que a TV exibe e reseta o cronômetro para `idle`.
      `wodPartId` só importa quando `blockKind` é `wod` (`null` = aula
      sem parte fixada); selecionar `warmup`/`skill` exige que a aula já
      tenha esse bloco cadastrado (400 se não tiver). `checkins` nunca dá
      400 — a lista de check-ins (`GET .../classes/{classId}/checkins`,
      usando o `classOccurrenceId` daqui) existe mesmo vazia, sem
      cadastro prévio.
    - `POST /boxes/{boxId}/dashboard/live/timer` com
      `{ action: "start" | "pause" | "reset" }` → controla o cronômetro
      do bloco/parte selecionado.

## Campo obrigatório por tipo de pontuação

Ao chamar `POST /checkins/{checkinId}/results`, qual campo numérico é
obrigatório depende do `scoreType` da parte do WOD:

| scoreType     | campo obrigatório | ordenação no ranking      |
|---------------|--------------------|----------------------------|
| `FOR_TIME`    | `valueSeconds`     | menor tempo primeiro       |
| `AMRAP`       | `valueReps`        | mais reps primeiro         |
| `ROUNDS_REPS` | `valueReps`        | mais reps primeiro         |
| `EMOM`        | `valueReps`        | mais reps primeiro         |
| `MAX_LOAD`    | `valueLoad`        | maior carga primeiro       |

`valueRaw` (texto livre, ex: `"5:30"`, `"120 reps"`, `"100kg"`) é sempre
obrigatório — é o que deve ser exibido na tela; os campos numéricos acima
são só para ordenação correta do ranking.

## Fórmula de pontos do ranking

Em cada parte do WOD, dentro de cada categoria (Rx ou Scaled):
`pontos = (nº de participantes daquela categoria) − posição + 1`.
O último lugar fica com 1 ponto, o primeiro com N pontos. O ranking mensal
é a soma desses pontos em todas as partes de todas as aulas do box naquele
mês, por categoria.

## Erros

Toda resposta de erro tem o formato:

```json
{ "message": "descrição legível" }
```

Erros de validação de payload (400, gerados pelo Zod) adicionam `issues`:

```json
{ "message": "Dados inválidos", "issues": [ { "path": ["email"], "message": "..." } ] }
```

Códigos usados: `400` (validação/payload), `401` (sem token ou token
inválido), `403` (autenticado mas sem papel suficiente), `404` (recurso
não existe ou não pertence ao box informado), `409` (conflito — duplicado,
já existe, já em outro box).

## Gerando types TypeScript a partir da spec

Sem precisar de nada instalado globalmente:

```bash
npx openapi-typescript docs/openapi.yaml -o src/types/api.ts
```

## Mantendo a spec atualizada

`docs/openapi.yaml` é a fonte de verdade. Ao adicionar/alterar um endpoint
no backend, atualize a spec no mesmo PR. Para validar antes de commitar:

```bash
npx -y @redocly/cli lint docs/openapi.yaml
```
