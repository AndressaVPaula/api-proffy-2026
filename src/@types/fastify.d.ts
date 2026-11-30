import "fastify"

declare module "fastify" {
    export interface FastifyRequest {
        // Opcional: rotas públicas não passam pelo hook checkRequestJWT
        user?: {
            sub: string
            role: "student" | "teacher"
        }
    }
}
