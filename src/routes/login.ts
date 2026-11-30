import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod"
import z from "zod"
import { eq } from "drizzle-orm"
import { verify } from "argon2"
import jwt from "jsonwebtoken"
import { db } from "../database/client.ts"
import { users } from "../database/schema.ts"
import { env } from "../utils/env.ts"

export const loginRouter: FastifyPluginAsyncZod = async (server) => {
    server.post("/sessions", {
        schema: {
            tags: ["Auth"],
            summary: "Login",
            headers: z.object({
                "x-platform": z.enum(["web", "mobile"]).default("web")
            }),
            body: z.object({
                email: z.email("E-mail é obrigatório"),
                password: z.string("A senha é obrigatória")
            }),
            response: {
                200: z.object({ token: z.string() }),
                400: z.object({ message: z.string() })
            }
        }
    }, async (request, reply) => {
        const { email, password } = request.body
        const platform = request.headers["x-platform"]

        const result = await db.select().from(users).where(eq(users.email, email))
        const user = result[0]

        // Mensagem única para e-mail inexistente e senha incorreta
        if (!user) {
            return reply.status(400).send({ message: "Credenciais inválidas" })
        }

        const passwordMatch = await verify(user.password, password)

        if (!passwordMatch) {
            return reply.status(400).send({ message: "Credenciais inválidas" })
        }

        const token = jwt.sign(
            { sub: user.id, role: user.role ?? "student" },
            env.JWT_TOKEN,
            { expiresIn: "7d" }
        )

        if (platform === "web") {
            reply.setCookie("token", token, {
                path: "/",
                httpOnly: true,
                secure: env.NODE_ENV === "production",
                sameSite: "lax",
                maxAge: 60 * 60 * 24 * 7
            })
        }

        return reply.status(200).send({ token })
    })
}
