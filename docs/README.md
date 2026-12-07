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
  `/auth/login` e `/health`.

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
- **WOD é imutável depois de criado** (`POST .../wod` dá 409 se a aula já
  tiver um). Não existe endpoint de editar/substituir WOD ainda.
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
9. Cada aluno chama `POST /boxes/{boxId}/classes/{classId}/checkins`
   (autenticado como ele mesmo) → recebe o `checkin.id`.
10. Cada aluno lança seu resultado:
    `POST /checkins/{checkinId}/results` com `wodPartId` + o valor
    correto pro `scoreType` daquela parte (ver tabela abaixo).
11. `GET /boxes/{boxId}/classes/{classId}/ranking` → ranking daquela aula.
12. `GET /boxes/{boxId}/ranking?month=YYYY-MM` → ranking geral do mês.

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
