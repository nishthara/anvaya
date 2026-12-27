/** For a kept picture, whatever a test tells about it. GitHub refuses many signs, and would lose the log beside it. */
export const pictureName = (told: string) => `${told.replaceAll(/[^A-Za-z0-9]+/g, '-').replaceAll(/^-|-$/g, '')}.png`
