import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod"
import { z } from "zod"
import { checkRequestJWT } from "./hooks/check-request-jwt.ts"
import { getAuthenticateUserFromRequest } from "../utils/get-authenticated-user-from-request.ts"
import { db } from "../database/client.ts"
import { classes, classSchedule } from "../database/schema.ts"
import { convertHoursToMinutes } from "../utils/convert-hours-to-minute.ts"

export const createClassesRouter: FastifyPluginAsyncZod = async (server) => {
    server.post("/classes", {
        // Rota protegida: o hook roda antes do handler
        preHandler: [checkRequestJWT],
        schema: {
            tags: ["Classes"],
            summary: "Create Class (protegida)",
            // Opcional no schema: a ausência do token deve resultar em 401 (hook), e não em 400
            headers: z.object({
                authorization: z.string().optional()
            }),
            body: z.object({
                subject: z.string("A matéria é obrigatória"),
                cost: z.number("O custo é obrigatório").nonnegative(),
                schedules: z.array(z.object({
                    weekDay: z.number().int().min(0).max(6),
                    from: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato HH:mm"),
                    to: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato HH:mm")
                })).min(1, "Informe ao menos um horário")
            }),
            response: {
                201: z.object({ classId: z.uuid() })
            }
        }
    }, async (request, reply) => {
        // Neste ponto, o hook já garantiu que o usuário está autenticado
        const user = getAuthenticateUserFromRequest(request)
        const { subject, cost, schedules } = request.body

        const classId = await db.transaction(async (tx) => {
            const [createdClass] = await tx.insert(classes).values({
                subject,
                cost: String(cost),
                userId: user.sub
            }).returning()

            await tx.insert(classSchedule).values(
                schedules.map((schedule) => ({
                    weekDay: schedule.weekDay,
                    from: convertHoursToMinutes(schedule.from),
                    to: convertHoursToMinutes(schedule.to),
                    classId: createdClass.id
                }))
            )

            return createdClass.id
        })

        return reply.status(201).send({ classId })
    })
}
