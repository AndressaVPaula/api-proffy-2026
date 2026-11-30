import type { FastifyReply, FastifyRequest } from "fastify"
import jwt from "jsonwebtoken"
import { env } from "../../utils/env.ts"

type JWTPayload = {
    sub: string
    role: "student" | "teacher"
}

export async function checkRequestJWT(request: FastifyRequest, reply: FastifyReply) {
    // Prioriza o cookie (web); se não existir, usa o header Authorization (mobile)
    const token = request.cookies.token ?? request.headers.authorization

    if (!token) {
        return reply.status(401).send()
    }

    try {
        // Aceita tanto "<token>" quanto "Bearer <token>" no header
        const rawToken = token.replace(/^Bearer\s+/i, "")
        const payload = jwt.verify(rawToken, env.JWT_TOKEN) as JWTPayload
        request.user = payload
    } catch {
        // Token inválido, expirado ou malformado: resposta genérica, sem corpo
        return reply.status(401).send()
    }

    // Sem reply.send(): o Fastify segue automaticamente para o handler
}
