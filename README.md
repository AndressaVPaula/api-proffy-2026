# Proffy API

API do **Proffy**, uma plataforma para conectar alunos e professores. O projeto fornece a base do backend, incluindo cadastro de usuários, persistência em PostgreSQL e documentação interativa da API.

## Tecnologias

- Node.js e TypeScript
- Fastify
- PostgreSQL
- Drizzle ORM e Drizzle Kit
- Zod
- Docker Compose

## Pré-requisitos

- [Node.js](https://nodejs.org/) (versão LTS recomendada)
- npm
- [Docker](https://www.docker.com/) e Docker Compose

## Como executar localmente

1. Clone o repositório e entre na pasta do backend.

   ```bash
   git clone <url-do-repositorio>
   cd api-proffy-2026
   ```

2. Instale as dependências.

   ```bash
   npm install
   ```

3. Crie seu arquivo de variáveis de ambiente a partir do exemplo.

   **PowerShell:**

   ```powershell
   Copy-Item .env.example .env
   ```

   **macOS/Linux:**

   ```bash
   cp .env.example .env
   ```

4. Inicie o PostgreSQL com Docker.

   ```bash
   docker compose up -d
   ```

5. Aplique as migrações no banco de dados.

   ```bash
   npm run db:migrate
   ```

6. Inicie a API em modo de desenvolvimento.

   ```bash
   npm run dev
   ```

A aplicação ficará disponível em `http://localhost:3333` e reiniciará automaticamente quando os arquivos TypeScript forem alterados.

## Variáveis de ambiente

Configure o arquivo `.env` com os valores necessários:

```env
COOKIE_SECRET="uma-chave-secreta-para-cookies"
DATABASE_URL="postgres://postgres:postgres@localhost:5432/proffy_database"
NODE_ENV="development"
JWT_TOKEN="uma-chave-secreta-para-tokens"
```

O `DATABASE_URL` acima corresponde ao banco criado pelo `docker-compose.yml`. Em ambientes compartilhados ou de produção, use segredos fortes e não versione o arquivo `.env`.

## Documentação da API

Com o servidor em execução, a documentação interativa OpenAPI pode ser acessada em:

```text
http://localhost:3333/docs
```

## Rotas implementadas

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| POST | `/users` | Pública | Cria um usuário |
| POST | `/sessions` | Pública | Login; devolve o token JWT |
| POST | `/classes` | **Protegida** (`preHandler: [checkRequestJWT]`) | Cria uma aula associada ao usuário do token |

### Criar usuário (pública)

`POST /users`

Exemplo de corpo da requisição:

```json
{
  "name": "Maria Silva",
  "email": "maria@example.com",
  "password": "Silva20",
  "whatsapp": "31999999999"
}
```

Resposta de sucesso (`201 Created`):

```json
{
  "userId": "uuid-do-usuario"
}
```

As senhas são armazenadas com hash usando Argon2.

### Login (pública)

`POST /sessions`

Header opcional `x-platform: web | mobile` (padrão `web`). Com `web`, o token também é gravado em um cookie `httpOnly`. O token sempre é devolvido no corpo JSON.

```json
{ "email": "maria@example.com", "password": "Silva20" }
```

Resposta (`200 OK`):

```json
{ "token": "eyJhbGciOiJIUzI1NiIs..." }
```

Credenciais incorretas retornam `400` com uma mensagem genérica.

### Criar aula (protegida)

`POST /classes`

O token é lido do cookie `token` (web) ou, se não houver cookie, do header `Authorization` (mobile). O header aceita o token puro ou `Bearer <token>`. Os horários usam o formato `HH:mm` e são salvos em minutos.

```json
{
  "subject": "Matemática",
  "cost": 80,
  "schedules": [
    { "weekDay": 1, "from": "08:00", "to": "12:00" }
  ]
}
```

Resposta (`201 Created`):

```json
{ "classId": "uuid-da-aula" }
```

## Autenticação (hook `checkRequestJWT`)

Camadas, em ordem: validação do schema (Zod) → hook `checkRequestJWT` → `getAuthenticateUserFromRequest` → handler.

- `src/routes/hooks/check-request-jwt.ts`: extrai o token com `request.cookies.token ?? request.headers.authorization`, valida com `jwt.verify` e preenche `request.user`. Falhas respondem `401` com corpo vazio. Não há `next()`: sem `reply.send()`, o Fastify segue para o handler.
- `src/@types/fastify.d.ts`: adiciona `user?: { sub; role }` a `FastifyRequest`.
- `src/utils/get-authenticated-user-from-request.ts`: devolve `{ sub, role }` sem `undefined` ou lança erro.

Observação: o Fastify valida o schema antes do `preHandler`; por isso, para ver o `401` sem token, envie um corpo válido.

## Testes dos cenários (em `http://localhost:3333/docs`)

Crie um usuário antes (`POST /users`).

1. **Login válido** → `POST /sessions` com e-mail e senha corretos → `200` e `{ "token": "..." }`.
2. **Com token válido** → `POST /classes` com o header `Authorization: <token>` → `201` e `{ "classId": "..." }`; a aula fica associada ao `sub` do token.
3. **Sem token** → `POST /classes` sem cookie e sem `Authorization` → `401`, corpo vazio, handler não executado.
4. **Token inválido ou expirado** → `POST /classes` com `Authorization: abc.def.ghi` → `401`.

Exemplos com curl:

```bash
# 1) Login
curl -X POST http://localhost:3333/sessions \
  -H "Content-Type: application/json" -H "x-platform: mobile" \
  -d '{"email":"maria@example.com","password":"senha-segura"}'

# 2) Com token
curl -i -X POST http://localhost:3333/classes \
  -H "Content-Type: application/json" -H "Authorization: <TOKEN>" \
  -d '{"subject":"Matemática","cost":80,"schedules":[{"weekDay":1,"from":"08:00","to":"12:00"}]}'

# 3) Sem token (401, corpo vazio)
curl -i -X POST http://localhost:3333/classes \
  -H "Content-Type: application/json" \
  -d '{"subject":"Matemática","cost":80,"schedules":[{"weekDay":1,"from":"08:00","to":"12:00"}]}'

# 4) Token inválido (401)
curl -i -X POST http://localhost:3333/classes \
  -H "Content-Type: application/json" -H "Authorization: abc.def.ghi" \
  -d '{"subject":"Matemática","cost":80,"schedules":[{"weekDay":1,"from":"08:00","to":"12:00"}]}'
```

### Prints dos cenários

Testes feitos em `http://localhost:3333/docs` (Scalar), com o usuário criado antes em `POST /users`.

**1) Login válido: `POST /sessions` → 200 e token retornado** (header `x-platform: mobile`)

![Cenário 1: login válido, 200 OK com token](prints/01-login-200.png)

**2) `POST /classes` com token válido → 201, aula criada e associada ao usuário do token**

![Cenário 2: POST /classes com token válido, 201 Created com classId](prints/02-classes-201.jpeg)

**3) `POST /classes` sem token → 401, corpo vazio, handler não executado**

![Cenário 3: POST /classes sem token, 401 Unauthorized com corpo vazio](prints/03-sem-token-401.jpeg)

**4) `POST /classes` com token inválido (`abc.def.ghi`) → 401**

![Cenário 4: POST /classes com token inválido, 401 Unauthorized](prints/04-token-invalido-401.jpeg)

## Scripts úteis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia a API em desenvolvimento, com recarregamento automático. |
| `npm run db:generate` | Gera migrações Drizzle a partir do schema. |
| `npm run db:migrate` | Executa as migrações pendentes no banco. |
| `npm run db:studio` | Abre o Drizzle Studio para inspecionar o banco. |

## Banco de dados

O schema atual contempla usuários, aulas, horários de aulas e conexões entre usuários. As definições estão em `src/database/schema.ts`, e as migrações geradas ficam na pasta `drizzle/`.
