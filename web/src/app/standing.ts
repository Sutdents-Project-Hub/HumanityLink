/**
 * Why somebody's words may not stand for real, current help: it is over, it is somebody else's, or it is only an example.
 * The readers name the reason. The person settles it with one press, so nobody has to write the message again.
 */
export const standings = ['not-current', 'not-own', 'not-real'] as const
export type Standing = (typeof standings)[number]
export const standingOf = (code: string | undefined): Standing | undefined => standings.find(item => item === code)
