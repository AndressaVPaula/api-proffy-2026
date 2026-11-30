// Converte "HH:mm" (ex.: "08:30") para minutos desde 00:00 (ex.: 510)
export function convertHoursToMinutes(time: string) {
    const [hours, minutes] = time.split(":").map(Number)

    return hours * 60 + minutes
}
